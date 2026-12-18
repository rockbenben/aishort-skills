import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {sourcePath} from './source.mjs';

test('WPF hotkey capture and picker share key identity and policy', {
  skip: process.platform !== 'win32', timeout: 90000,
}, t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wpf-hotkeys-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  for (const file of ['HotkeyCapture.cs', 'HotkeyPickerWindow.xaml', 'HotkeyPickerWindow.xaml.cs'])
    fs.copyFileSync(sourcePath(file), path.join(root, file));
  fs.writeFileSync(path.join(root, 'Probe.csproj'), `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup>
    <OutputType>Exe</OutputType><TargetFramework>net10.0-windows</TargetFramework><UseWPF>true</UseWPF>
    <Nullable>enable</Nullable></PropertyGroup></Project>`);
  fs.writeFileSync(path.join(root, 'Program.cs'), `
    using System;
    using System.Linq;
    using System.Windows.Input;
    using DesktopInput;
    using static DesktopInput.HotkeyCapture;
    using static DesktopInput.CaptureMode;
    using static DesktopInput.Decision;
    using static System.Windows.Input.ModifierKeys;

    class Probe {
    [STAThread] static void Main() {
    void Check(bool ok, [System.Runtime.CompilerServices.CallerLineNumber] int line = 0) {
      if (!ok) throw new Exception($"Failed at line {line}");
    }
    Check(Resolve(Key.System, Key.F5, default, default) == Key.F5);
    Check(Resolve(Key.ImeProcessed, default, Key.Oem3, default) == Key.Oem3);
    Check(Resolve(Key.DeadCharProcessed, default, default, Key.Oem3) == Key.Oem3);
    Check(Decide(Key.LeftAlt, Alt, Global, out _) == Wait);
    Check(Decide(Key.Tab, Shift, Global, out _) == Pass);
    Check(Decide(Key.Escape, None, MainKey, out _) == Cancel);
    Check(Decide(Key.Delete, None, Global, out _) == Clear);
    Check(Decide(Key.Delete, Control, Global, out _) == Select);
    Check(Decide(Key.Enter, None, Global, out _) == Pass);
    Check(Decide(Key.Enter, None, Send, out _) == Select);
    Check(Decide(Key.F4, Alt, Global, out _) == Reject);
    Check(Decide(Key.F4, Alt, Send, out _) == Select);
    Check(Decide(Key.A, None, Global, out _) == Reject);
    Check(Decide(Key.A, None, AllowBare, out _) == Select);
    Check(Decide(Key.D1, Control | ModifierKeys.Windows, Global, out var b) == Select && b.ToString() == "Ctrl+Win+1");
    Check(Decide(Key.NumPad1, Control, MainKey, out var main) == Select && main.ToString() == "NumPad1");
    var keys = Choices(k => k != Key.A).ToArray();
    Check(keys[0] == Key.D0 && keys.Contains(Key.NumPad1) && keys.Contains(Key.Tab) && keys.Contains(Key.Escape));
    Check(!keys.Contains(Key.A) && !keys.Contains(Key.RWin) && keys.Distinct().Count() == keys.Length);
    Check(!ValidGlobal(new(Control | Shift, Key.Escape)));
    Check(!ValidGlobal(new(None, Key.F2, Key.F2), allowPrefix:true));
    Check(!ValidGlobal(new(None, Key.A, Key.F2)));
    Check(ValidGlobal(new(None, Key.A, Key.F2), allowPrefix:true));
    var picker = new HotkeyPickerWindow(b);
    Check(picker.ReadDraft() == b && picker.Capture.Text == "1" && picker.Result == null);
    picker.Main.SelectedItem = Key.NumPad1;
    Check(picker.Capture.Text == "NumPad1" && picker.ReadDraft()?.ToString() == "Ctrl+Win+NumPad1");
    picker.Ctrl.IsChecked = picker.Win.IsChecked = false;
    Check(picker.ReadDraft() == null && picker.Error.Text.Length > 0);
    var prefix = new HotkeyPickerWindow(new(None, Key.A, Key.F2), allowPrefix:true,
        supported:k => k != Key.B, validate:d => d.Main == Key.C ? "occupied" : null);
    Check(prefix.ReadDraft()?.ToString() == "F2+A" && !prefix.Main.Items.Contains(Key.B));
    prefix.Main.SelectedItem = Key.C;
    Check(prefix.ReadDraft() == null && prefix.Error.Text == "occupied");
    prefix.Main.SelectedItem = Key.F2;
    Check(prefix.ReadDraft() == null);
    picker.Close();
    prefix.Close();
    }}`);
  const result = spawnSync('dotnet', ['run', '-c', 'Release'], {cwd: root, encoding: 'utf8', timeout: 75000});
  assert.equal(result.status, 0, result.error?.message || result.stdout + result.stderr);
});
