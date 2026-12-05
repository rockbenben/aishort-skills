import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

test('WPF guide measures the initial content and restores a minimized tool window to its prior state', {
  skip: process.platform !== 'win32', timeout: 90000,
}, t => {
  const guide = fs.readFileSync('skills/wpf-desktop/references/window-lifecycle.md', 'utf8');
  const blocks = [...guide.matchAll(/^```csharp\r?\n([\s\S]*?)^```/gm)].map(match => match[1]);
  const example = signature => {
    const code = blocks.find(block => block.startsWith(signature));
    assert.ok(code, signature);
    return code;
  };
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wpf-tool-window-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  fs.writeFileSync(path.join(root, 'Probe.csproj'), `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup>
    <OutputType>Exe</OutputType><TargetFramework>net10.0-windows</TargetFramework><UseWPF>true</UseWPF>
    </PropertyGroup></Project>`);
  fs.writeFileSync(path.join(root, 'Program.cs'), `
    using System;
    using System.Windows;
    using System.Windows.Controls;
    using System.Windows.Interop;
    using System.Windows.Threading;

    class MeasuredContent : Border {
      public int Measures, Arranges;
      protected override Size MeasureOverride(Size available) { Measures++; return base.MeasureOverride(available); }
      protected override Size ArrangeOverride(Size final) { Arranges++; return base.ArrangeOverride(final); }
    }
    class Probe {
      ${example('static void PrelayoutInitialContent(')}
      ${example('private static void ShowRequestedWindow(')}
      static void Pump(Window w) => w.Dispatcher.Invoke(() => {}, DispatcherPriority.ApplicationIdle);

      [STAThread] static void Main() {
        var content = new MeasuredContent();
        var w = new Window { Content=content, Width=240, Height=160, Opacity=0,
          ShowActivated=false, ShowInTaskbar=false, WindowStyle=WindowStyle.ToolWindow };
        try {
          PrelayoutInitialContent(w, new Size(double.PositiveInfinity, 100));
          if (content.Measures != 0) throw new Exception("Invalid viewport reached layout");
          PrelayoutInitialContent(w, new Size(200, 100));
          if (content.Measures == 0 || content.Arranges == 0 || w.IsVisible || new WindowInteropHelper(w).Handle != 0)
            throw new Exception("Expected content layout without opening the window");
          w.Show();
          Pump(w);
          var measuresAfterShow = content.Measures;
          PrelayoutInitialContent(w, new Size(20, 10));
          if (content.Measures != measuresAfterShow) throw new Exception("Late prelayout changed a visible window");
          foreach (var prior in new[] { WindowState.Normal, WindowState.Maximized }) {
            w.WindowState = prior;
            Pump(w);
            w.WindowState = WindowState.Minimized;
            Pump(w);
            if (w.WindowState != WindowState.Minimized || !w.IsVisible)
              throw new Exception("Fixture did not reach the visible, minimized state");
            ShowRequestedWindow(w);
            Pump(w);
            if (!w.IsVisible || w.WindowState != prior) throw new Exception("Prior window state was lost: " + prior);
          }
        } finally { w.Close(); }
      }
    }`);
  const result = spawnSync('dotnet', ['run', '-c', 'Release'], {cwd: root, encoding: 'utf8', timeout: 75000});
  assert.equal(result.status, 0, result.error?.message || result.stdout + result.stderr);
});

test('portable WPF startup template passes isolated transaction and UAC regressions', {
  skip: process.platform !== 'win32', timeout: 120000,
}, () => {
  const artifacts = fs.mkdtempSync(path.join(os.tmpdir(), 'wpf-startup-tests-'));
  try {
    const script = path.join(artifacts, 'Test-ElevatedStartup.ps1');
    fs.copyFileSync('skills/wpf-desktop/templates/test-startup.ps1.txt', script);
    const result = spawnSync('pwsh', ['-NoProfile', '-File', script, '-TemplateDirectory',
      path.resolve('skills/wpf-desktop/templates')], {encoding: 'utf8', timeout: 90000});
    assert.equal(result.status, 0, result.error?.message || result.stdout + result.stderr);
    assert.match(result.stdout, /isolated startup checks passed; no OS startup state accessed/);
  } finally {
    fs.rmSync(artifacts, {recursive: true, force: true});
  }
});

test('WPF startup examples isolate smoke and forward duplicate launches before normal initialization', {
  skip: process.platform !== 'win32', timeout: 90000,
}, () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wpf-instance-'));
  try {
    function snippet(file, firstLine) {
      const guide = fs.readFileSync(path.join('skills/wpf-desktop/references', file), 'utf8');
      const blocks = [...guide.matchAll(/^```csharp\r?\n([\s\S]*?)^```/gm)];
      return blocks.find(([, code]) => code.startsWith(firstLine))[1];
    }
    const startup = snippet('dev-switches.md', 'protected override void OnStartup');
    const mutex = snippet('window-lifecycle.md', 'private Mutex?').replace('Xxx.App', path.basename(root));
    fs.writeFileSync(path.join(root, 'Probe.csproj'), `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup>
      <OutputType>WinExe</OutputType><TargetFramework>net10.0-windows</TargetFramework><UseWPF>true</UseWPF>
      <ImplicitUsings>enable</ImplicitUsings><Nullable>enable</Nullable></PropertyGroup></Project>`);
    fs.writeFileSync(path.join(root, 'Probe.cs'), `
      using System.Diagnostics;
      using System.IO;
      using System.Windows;
      using System.Windows.Threading;
      class Probe : Application {
        bool InSmoke;
        static void Record(string value) => File.AppendAllText("events.txt", value + Environment.NewLine);
        void InitializeSmokeServices(string data, string backups) { if (!InSmoke) throw new InvalidOperationException(); }
        void RunSmoke() { Record("smoke"); Shutdown(0); }
        bool ForwardToRunningInstance(string[] args) { Record("forward " + args[0]); return args[0] == "--show"; }
        ${startup}
        ${mutex}
        static void RunChild(string arg, int expected) {
          using var child = Process.Start(new ProcessStartInfo(Environment.ProcessPath!, arg) { UseShellExecute = false })!;
          if (!child.WaitForExit(10000)) { child.Kill(); child.WaitForExit(); throw new TimeoutException(arg); }
          if (child.ExitCode != expected) throw new InvalidOperationException(arg + " exit " + child.ExitCode);
        }
        [STAThread] static int Main() {
          var app = new Probe();
          app.Startup += (_, e) => {
            Record("normal " + e.Args[0]);
            if (e.Args[0] == "--primary") {
              RunChild("--show", 0);
              RunChild("--reject", 1);
              RunChild("--smoke", 0);
            }
            app.Shutdown(0);
          };
          return app.Run();
        }
      }`);
    const run = (exe, args) => {
      const result = spawnSync(exe, args, {cwd: root, encoding: 'utf8', timeout: 60000,
        env: {...process.env, TEMP: root, TMP: root}});
      assert.equal(result.status, 0, result.error?.message || result.stdout + result.stderr);
    };
    run('dotnet', ['build', '-c', 'Release', '-o', 'out', '--nologo']);
    const exe = path.join(root, 'out/Probe.exe');
    run(exe, ['--primary']);
    run(exe, ['--show']);
    assert.deepEqual(fs.readFileSync(path.join(root, 'events.txt'), 'utf8').trim().split(/\r?\n/),
      ['normal --primary', 'forward --show', 'forward --reject', 'smoke', 'normal --show']);
  } finally { fs.rmSync(root, {recursive: true, force: true}); }
});

test('content-sized WPF dialogs restore design limits and keep actions visible with long text', {
  skip: process.platform !== 'win32', timeout: 90000,
}, () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wpf-dialog-'));
  try {
    const skill = 'skills/wpf-desktop';
    const guide = fs.readFileSync(path.join(skill, 'references/window-layout.md'), 'utf8');
    const dialog = guide.match(/^```xml\r?\n(<Grid xmlns=[\s\S]*?<\/Grid>)\r?\n```/m);
    assert.ok(dialog, 'dialog layout example is missing');
    fs.writeFileSync(path.join(root, 'dialog.xaml.txt'), dialog[1]);
    fs.copyFileSync(path.join(skill, 'templates/DialogWorkArea.cs'), path.join(root, 'DialogWorkArea.cs'));
    fs.copyFileSync(path.join(skill, 'templates/app.manifest.xml'), path.join(root, 'app.manifest'));
    fs.writeFileSync(path.join(root, 'Probe.csproj'), `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup>
      <OutputType>Exe</OutputType><TargetFramework>net10.0-windows</TargetFramework><UseWPF>true</UseWPF>
      <ApplicationManifest>app.manifest</ApplicationManifest></PropertyGroup></Project>`);
    fs.writeFileSync(path.join(root, 'Program.cs'), `
      using System;
      using System.IO;
      using System.Windows;
      using System.Windows.Controls;
      using System.Windows.Markup;
      using System.Windows.Threading;
      using DesktopLayout;
      class Probe {
        static void Layout(Window w) {
          w.Dispatcher.Invoke(() => {}, DispatcherPriority.ApplicationIdle);
          w.UpdateLayout();
        }
        [STAThread] static void Main() {
          foreach (bool transparent in new[] {false, true}) {
            var w = new Window { Width=360, MinHeight=125, MaxHeight=250, SizeToContent=SizeToContent.Height,
              ResizeMode=ResizeMode.NoResize, ShowActivated=false, ShowInTaskbar=false,
              WindowStyle=transparent ? WindowStyle.None : WindowStyle.SingleBorderWindow, AllowsTransparency=transparent };
            var grid = (Grid)XamlReader.Parse(File.ReadAllText("dialog.xaml.txt"));
            var body = (ScrollViewer)grid.FindName("Body");
            var button = (Button)grid.FindName("Confirm");
            w.Content = grid;
            w.DataContext = new { Message="Short", ConfirmText="OK" };
            DialogWorkArea.Attach(w, 95);
            if (DialogWorkArea.GetHeightInDips(w) != null || w.MinHeight != 95 || w.MaxHeight != 95)
              throw new Exception("Expected the smaller fallback before HWND creation");
            w.Show();
            try {
              Layout(w);
              var area = DialogWorkArea.GetHeightInDips(w) ?? throw new Exception("No monitor work area");
              double cap = Math.Min(250, area), shortHeight = w.ActualHeight;
              if (w.MaxHeight != cap || w.MinHeight != Math.Min(125, cap)) throw new Exception("Design bounds lost");
              w.DataContext = new { Message=new string('W', 12000), ConfirmText="OK" };
              Layout(w);
              var bottom = button.TranslatePoint(new Point(0, button.ActualHeight), grid).Y;
              if (w.ActualHeight <= shortHeight || w.ActualHeight > cap + 1 || body.ScrollableHeight <= 0 ||
                  button.ActualHeight <= 0 || bottom > grid.ActualHeight + 1 || grid.ActualHeight > w.ActualHeight + 1)
                throw new Exception("Long text displaced the action row");
              body.ScrollToEnd();
              Layout(w);
              if (body.VerticalOffset < body.ScrollableHeight - 1 ||
                  Math.Abs(button.TranslatePoint(new Point(0, button.ActualHeight), grid).Y - bottom) > 1)
                throw new Exception("Scrolling moved the footer or could not reach the last line");
            } finally { w.Close(); }
          }
        }
      }`);
    const result = spawnSync('dotnet', ['run', '-c', 'Release'], {cwd: root, encoding: 'utf8', timeout: 60000});
    assert.equal(result.status, 0, result.error?.message || result.stdout + result.stderr);
  } finally { fs.rmSync(root, {recursive: true, force: true}); }
});
