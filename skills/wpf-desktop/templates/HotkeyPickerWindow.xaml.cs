#nullable enable
using System;
using System.Linq;
using System.Windows;
using System.Windows.Input;

namespace DesktopInput;

internal partial class HotkeyPickerWindow : Window
{
    private readonly bool allowPrefix, allowBare;
    private readonly Func<HotkeyBinding, string?>? validate;
    internal HotkeyBinding? Result { get; private set; }

    internal HotkeyPickerWindow(HotkeyBinding? current = null, bool allowPrefix = false,
        bool allowBare = false, Func<Key, bool>? supported = null,
        Func<HotkeyBinding, string?>? validate = null)
    {
        InitializeComponent();
        this.allowPrefix = allowPrefix;
        this.allowBare = allowBare;
        this.validate = validate;
        var keys = HotkeyCapture.Choices(supported ?? (_ => true)).ToArray();
        Main.ItemsSource = keys;
        PrefixRow.Visibility = allowPrefix ? Visibility.Visible : Visibility.Collapsed;
        Prefix.ItemsSource = keys.Where(HotkeyCapture.CanHold).Prepend(Key.None).ToArray();
        Prefix.SelectedItem = current?.Prefix ?? Key.None;
        Main.SelectedItem = current?.Main;
        var mods = current?.Mods ?? ModifierKeys.None;
        Ctrl.IsChecked = mods.HasFlag(ModifierKeys.Control);
        Alt.IsChecked = mods.HasFlag(ModifierKeys.Alt);
        Shift.IsChecked = mods.HasFlag(ModifierKeys.Shift);
        Win.IsChecked = mods.HasFlag(ModifierKeys.Windows);
        if (current != null && (Main.SelectedIndex < 0 || Prefix.SelectedIndex < 0 ||
            (!allowPrefix && current.Value.Prefix != Key.None)))
            throw new ArgumentException("Current binding cannot be represented by this picker.", nameof(current));
        RefreshKey();
    }

    private void RefreshKey() =>
        Capture.Text = Main.SelectedItem is Key key ? HotkeyCapture.Token(key) : "按下主键";
    private void BeginCapture(object sender, KeyboardFocusChangedEventArgs e) => Capture.Text = "按下主键";
    private void EndCapture(object sender, KeyboardFocusChangedEventArgs e) => RefreshKey();
    private void SelectionChangedMain(object sender, System.Windows.Controls.SelectionChangedEventArgs e)
    {
        RefreshKey();
        Error.Text = "";
    }

    private void Record(object sender, KeyEventArgs e)
    {
        if (e.IsRepeat) { e.Handled = true; return; }
        switch (HotkeyCapture.Read(e, CaptureMode.MainKey, out var binding))
        {
            case Decision.Select:
                if (!Main.Items.Contains(binding.Main)) { Error.Text = "此按键不可用。"; return; }
                Main.SelectedItem = binding.Main;
                Error.Text = "";
                goto case Decision.Cancel;
            case Decision.Cancel:
                RefreshKey();
                Main.Focus();
                break;
        }
    }

    internal HotkeyBinding? ReadDraft()
    {
        if (Main.SelectedItem is not Key key) { Error.Text = "请选择主键。"; return null; }
        var mods = (Ctrl.IsChecked == true ? ModifierKeys.Control : 0)
                 | (Alt.IsChecked == true ? ModifierKeys.Alt : 0)
                 | (Shift.IsChecked == true ? ModifierKeys.Shift : 0)
                 | (Win.IsChecked == true ? ModifierKeys.Windows : 0);
        var draft = new HotkeyBinding(mods, key, (Key)Prefix.SelectedItem);
        Error.Text = HotkeyCapture.ValidGlobal(draft, allowBare, allowPrefix)
            ? validate?.Invoke(draft) ?? ""
            : "请检查修饰键、前缀和系统保留组合。";
        return Error.Text.Length == 0 ? draft : null;
    }

    private void Accept(object sender, RoutedEventArgs e)
    {
        if (ReadDraft() is not { } draft) return;
        Result = draft;
        DialogResult = true;
    }
}
