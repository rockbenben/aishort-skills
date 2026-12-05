import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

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
