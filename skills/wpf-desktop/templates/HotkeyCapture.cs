#nullable enable
using System;
using System.Collections.Generic;
using System.Linq;
using System.Windows.Input;

namespace DesktopInput;

internal enum CaptureMode { Global, AllowBare, Send, MainKey }
internal enum Decision { Pass, Wait, Cancel, Clear, Select, Reject }
internal readonly record struct HotkeyBinding(ModifierKeys Mods, Key Main, Key Prefix = Key.None)
{
    public int Vk => KeyInterop.VirtualKeyFromKey(Main);
    public override string ToString()
    {
        var parts = new List<string>();
        if (Prefix != Key.None) parts.Add(HotkeyCapture.Token(Prefix));
        if (Mods.HasFlag(ModifierKeys.Control)) parts.Add("Ctrl");
        if (Mods.HasFlag(ModifierKeys.Alt)) parts.Add("Alt");
        if (Mods.HasFlag(ModifierKeys.Shift)) parts.Add("Shift");
        if (Mods.HasFlag(ModifierKeys.Windows)) parts.Add("Win");
        parts.Add(HotkeyCapture.Token(Main));
        return string.Join("+", parts);
    }
}

internal static class HotkeyCapture
{
    public static Key Resolve(Key reported, Key system, Key ime, Key dead) => reported switch
    {
        Key.System => system, Key.ImeProcessed => ime, Key.DeadCharProcessed => dead, _ => reported
    };

    public static Decision Read(KeyEventArgs e, CaptureMode mode, out HotkeyBinding value)
    {
        var mods = Keyboard.Modifiers;
        if (Keyboard.IsKeyDown(Key.LWin) || Keyboard.IsKeyDown(Key.RWin)) mods |= ModifierKeys.Windows;
        var result = Decide(Resolve(e.Key, e.SystemKey, e.ImeProcessedKey, e.DeadCharProcessedKey),
                            mods, mode, out value);
        if (result != Decision.Pass) e.Handled = true;
        return result;
    }

    internal static string Token(Key key) => key switch
    {
        >= Key.D0 and <= Key.D9 => ((int)key - (int)Key.D0).ToString(),
        Key.Return => "Enter", Key.Capital => "CapsLock", Key.Snapshot => "PrintScreen",
        Key.Next => "PageDown", Key.Prior => "PageUp", _ => key.ToString()
    };

    public static bool CanHold(Key key) => key is Key.CapsLock or >= Key.F1 and <= Key.F24;

    private static bool IsMain(Key key) =>
        Enum.IsDefined(key) && key is not (Key.None or Key.System or Key.ImeProcessed or Key.DeadCharProcessed
            or Key.LeftCtrl or Key.RightCtrl or Key.LeftShift or Key.RightShift
            or Key.LeftAlt or Key.RightAlt or Key.LWin or Key.RWin)
        && KeyInterop.VirtualKeyFromKey(key) is > 0 and < 255
        && KeyInterop.KeyFromVirtualKey(KeyInterop.VirtualKeyFromKey(key)) == key;

    // Bind SelectedItem to Key. Filter by the application's parser and execution backend.
    public static IEnumerable<Key> Choices(Func<Key, bool> supported) =>
        Enumerable.Range('0', 10).Concat(Enumerable.Range('A', 26)).Concat(Enumerable.Range(1, 254))
            .Select(KeyInterop.KeyFromVirtualKey).Distinct().Where(IsMain).Where(supported);

    // Apply to the assembled picker value and imported bindings too. Prefix requires a separate backend.
    public static bool ValidGlobal(HotkeyBinding b, bool allowBare = false, bool allowPrefix = false)
    {
        if (!IsMain(b.Main) || !Enum.IsDefined(b.Prefix) || (uint)b.Mods > 15) return false;
        if (b.Prefix != Key.None && (!allowPrefix || !CanHold(b.Prefix) || b.Main == b.Prefix)) return false;
        if (b.Prefix == Key.None && b.Mods == ModifierKeys.None && !allowBare) return false;
        return (b.Mods, b.Main) switch
        {
            (ModifierKeys.Alt, Key.F4 or Key.Tab or Key.Escape or Key.Space) => false,
            (var mods, Key.Escape) when mods == ModifierKeys.Control || mods == (ModifierKeys.Control | ModifierKeys.Shift) => false,
            _ => true
        };
    }

    public static Decision Decide(Key key, ModifierKeys mods, CaptureMode mode, out HotkeyBinding value)
    {
        value = default;
        if (key == Key.Tab && (mode == CaptureMode.MainKey || (mods & ~ModifierKeys.Shift) == 0))
            return Decision.Pass;
        if (key == Key.Escape) return Decision.Cancel;
        if (!IsMain(key)) return Decision.Wait;
        var candidate = new HotkeyBinding(mode == CaptureMode.MainKey ? ModifierKeys.None : mods, key);
        if (mode is CaptureMode.Global or CaptureMode.AllowBare)
        {
            if (mods == ModifierKeys.None && key == Key.Enter) return Decision.Pass;
            if (mods == ModifierKeys.None && key is Key.Back or Key.Delete) return Decision.Clear;
            if (!ValidGlobal(candidate, mode == CaptureMode.AllowBare)) return Decision.Reject;
        }
        value = candidate;
        return Decision.Select;
    }
}
