using System.IO;
using DesktopInput;
using System.Runtime.InteropServices;
using System.Windows.Input;
using System.Windows.Threading;

// Test the real worker, dispatcher and callback, never the desktop hook.
internal static class PickerHookProbe
{
    private sealed class Fake : PickerHook.INative
    {
        internal nint Owner = 42;
        internal bool FailInstall, FailSeed, FailRemove, FailRead;
        internal int Installs, Removes, ThreadId;
        internal Key[] Initial = [];
        private PickerHook.Callback callback = null!;
        private Dispatcher dispatcher = null!;

        public nint Foreground() => FailRead ? throw new IOException("foreground") : Owner;

        public nint Install(PickerHook.Callback proc)
        {
            Installs++;
            if (FailInstall) throw new IOException("install");
            callback = proc;
            dispatcher = Dispatcher.CurrentDispatcher;
            ThreadId = Environment.CurrentManagedThreadId;
            return 91;
        }

        public void Remove(nint hook)
        {
            Check(hook == 91 && Environment.CurrentManagedThreadId == ThreadId);
            Removes++;
            if (FailRemove) throw new IOException("remove");
        }

        public IEnumerable<Key> Held() => FailSeed ? throw new IOException("seed") : Initial;
        public nint Next(int code, nint message, nint data) => 73;

        internal nint KeyEvent(int vk, int message = 0x100, int code = 0, int scan = 0, int flags = 0)
        {
            return dispatcher.Invoke(() =>
            {
                var data = Marshal.AllocHGlobal(24);
                try
                {
                    Marshal.WriteInt32(data, vk);
                    Marshal.WriteInt32(data, 4, scan);
                    Marshal.WriteInt32(data, 8, flags);
                    return callback(code, message, data);
                }
                finally { Marshal.FreeHGlobal(data); }
            });
        }
    }

    private static void Check(bool ok, [System.Runtime.CompilerServices.CallerLineNumber] int line = 0)
    {
        if (!ok) throw new Exception("Hook test failed at " + line);
    }

    private static void ExpectFailure(Action run, string message)
    {
        try { run(); }
        catch (Exception ex) when (ex.Message == message) { return; }
        throw new Exception("Missing failure: " + message);
    }

    private sealed class Pause : IDisposable
    {
        internal bool Resumed;
        public void Dispose() => Resumed = true;
    }

    internal static void Run()
    {
        var defaultPicker = new HotkeyPickerWindow();
        Check(!defaultPicker.UseSystemHook);
        defaultPicker.Close();
        var lease = new Pause();
        var inactive = new HotkeyPickerWindow(suspend: () => lease) { UseSystemHook = true };
        inactive.Capture.RaiseEvent(new KeyboardFocusChangedEventArgs(Keyboard.PrimaryDevice, 0, null, inactive.Capture)
            { RoutedEvent = Keyboard.GotKeyboardFocusEvent });
        Check(lease.Resumed && inactive.Error.Text.Length > 0);
        inactive.Ctrl.IsChecked = true;
        inactive.Main.SelectedItem = Key.A;
        Check(inactive.ReadDraft()?.ToString() == "Ctrl+A");
        inactive.Close();
        Check(PickerHook.Translate(16, 0x36, 0) == Key.RightShift);
        Check(PickerHook.Translate(17, 0, 1) == Key.RightCtrl);
        Check(PickerHook.Translate(18, 0, 0) == Key.LeftAlt);
        Check(PickerHook.Translate(18, 0, 1) == Key.RightAlt);
        using var completed = new ManualResetEventSlim();
        PickerHook.Update final = default;
        void Notify(PickerHook.Update update)
        {
            if (!update.Done && update.Error == null) return;
            final = update;
            completed.Set();
        }
        PickerHook.Update Wait()
        {
            Check(completed.Wait(3000));
            completed.Reset();
            return final;
        }
        HotkeySession Session() => new([], true, true, true, false, null);
        var native = new Fake { Owner = 43 };
        using (var session = Session())
        using (var hook = new PickerHook(42, session, native, Notify))
        {
            try { hook.Start(); throw new Exception("Expected foreground rejection"); }
            catch (InvalidOperationException) { Check(native.Installs == 0); }
        }
        native = new Fake();
        using (var session = Session())
        using (var hook = new PickerHook(42, session, native, Notify))
        {
            hook.Start();
            Check(native.ThreadId != Environment.CurrentManagedThreadId);
            Check(native.KeyEvent(65, code:-1) == 73 && native.KeyEvent(65, 0x200) == 73);
            Check(native.KeyEvent(0x14) == 1 && native.KeyEvent(0x14) == 1);
            Check(native.KeyEvent(17, 0x104, flags:1) == 1);
            Check(native.KeyEvent(65, flags:16) == 1);
            Check(native.KeyEvent(65, 0x101) == 1 && !completed.IsSet);
            Check(native.KeyEvent(17, 0x105, flags:1) == 1 && !completed.IsSet);
            Check(native.KeyEvent(0x14, 0x101) == 1);
            Check(Wait() is {Done:true, Error:null} && session.Result?.ToString() == "CapsLock+RCtrl+A");
        }
        Check(native.Removes == 1);
        native = new Fake { Initial = [Key.LeftCtrl] };
        using (var session = Session())
        using (var hook = new PickerHook(42, session, native, Notify))
        {
            hook.Start();
            Check(native.KeyEvent(17, 0x101) == 73);
            Check(native.KeyEvent(9) == 73 && native.KeyEvent(9, 0x101) == 73);
            Check(native.KeyEvent(16) == 1 && native.KeyEvent(9) == 1);
            Check(native.KeyEvent(16, 0x101) == 1 && !completed.IsSet);
            Check(native.KeyEvent(9, 0x101) == 1 && Wait().Back);
        }
        foreach (bool fail in new[] {false, true})
        {
            native = new Fake();
            using var session = Session();
            using var hook = new PickerHook(42, session, native, Notify);
            hook.Start();
            native.Owner = 43;
            native.FailRead = fail;
            Check(native.KeyEvent(65) == 73);
            Check(Wait().Error != null && session.Result == null && native.Removes == 1);
        }
        native = new Fake();
        using (var session = Session())
        using (var hook = new PickerHook(42, session, native, Notify))
        {
            hook.Start();
            Check(native.KeyEvent(27) == 1 && !completed.IsSet);
            Check(native.KeyEvent(27, 0x101) == 1 && Wait().Done && session.Result == null);
        }
        foreach (bool seed in new[] {false, true})
        {
            native = new Fake {FailInstall=!seed, FailSeed=seed};
            using var session = Session();
            using var hook = new PickerHook(42, session, native, Notify);
            ExpectFailure(hook.Start, seed ? "seed" : "install");
            Check(native.Removes == (seed ? 1 : 0));
        }
        foreach (bool fail in new[] {false, true})
        {
            native = new Fake {FailRemove=fail};
            using var session = Session();
            using var hook = new PickerHook(42, session, native, Notify);
            hook.Start();
            if (fail) ExpectFailure(hook.Dispose, "remove");
            else hook.Dispose();
            hook.Dispose();
            Check(native.Removes == 1 && !completed.IsSet);
        }
    }
}
