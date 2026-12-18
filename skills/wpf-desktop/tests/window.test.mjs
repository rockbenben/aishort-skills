import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {createInterface} from 'node:readline';

const script = fileURLToPath(new URL('../scripts/collect-window.ps1',import.meta.url));
test('collect from an isolated WPF window and reject a missing control', {skip: process.platform !== 'win32'}, async t => {
  const fixture = `
    $ErrorActionPreference='Stop'
    Add-Type -AssemblyName PresentationFramework
    $w = [Windows.Window]::new()
    $w.Width=230; $w.Height=130; $w.ShowActivated=$false; $w.ShowInTaskbar=$false
    $w.WindowStartupLocation='CenterScreen'
    $panel=[Windows.Controls.StackPanel]::new()
    foreach ($id in 'heading','save') {
        $b=[Windows.Controls.Button]::new()
        $b.Content=$id
        [Windows.Automation.AutomationProperties]::SetAutomationId($b,$id)
        [void]$panel.Children.Add($b)
    }
    $w.Content=$panel
    $reader=[IO.StreamReader]::new([Console]::OpenStandardInput())
    $go=$reader.ReadLineAsync()
    $timer=[Windows.Threading.DispatcherTimer]::new()
    $timer.Interval=[TimeSpan]::FromMilliseconds(100)
    $timer.Add_Tick({
        if (!$go.IsCompleted) { return }
        if (!$w.Tag) {
            $w.Tag=$w.Left
            $w.Left+=30
            $timer.Interval=[TimeSpan]::FromMilliseconds(800)
        } else {
            $timer.Stop()
            $w.Width+=35
            $w.Left=$w.Tag
        }
    })
    $timer.Start()
    $w.Add_ContentRendered({ [Console]::WriteLine([Windows.Interop.WindowInteropHelper]::new($w).Handle.ToInt64()) })
    try { [void]$w.ShowDialog() } finally { $w.Close() }
  `;
  const host=spawn('powershell.exe',['-NoProfile','-Sta','-EncodedCommand',Buffer.from(fixture,'utf16le').toString('base64')],
    {windowsHide:true,stdio:['pipe','pipe','inherit']});
  t.after(()=>host.kill());
  const lines=createInterface({input:host.stdout});
  const [handle]=await once(lines,'line',{signal:AbortSignal.timeout(20000)});
  assert.match(handle,/^\d+$/);
  const run=(...args)=>spawnSync('powershell.exe',['-NoProfile','-Sta','-ExecutionPolicy','Bypass','-File',script,
    '-ProcessId',String(host.pid),'-Hwnd',handle, ...args],{windowsHide:true,encoding:'utf8',timeout:20000});
  const good=run('-ActionId','save','-Json');
  assert.equal(good.status,0,good.stderr);
  const [record]=JSON.parse(good.stdout);
  assert.equal(record.kind,'probe');
  assert.equal(record.observedPid,host.pid);
  assert.equal(record.observedControl,'save');
  const checked=run('-ActionId','save');
  assert.equal(checked.status,0,checked.stderr);
  const bad=run('-ActionId','missing');
  assert.notEqual(bad.status,0);
  assert.match(bad.stderr,/UIA control: missing/);
  const anchor=spawn('powershell.exe',['-NoProfile','-Sta','-ExecutionPolicy','Bypass','-File',script,
    '-ProcessId',String(host.pid),'-Hwnd',handle,'-ActionId','save','-Verbose','-Anchor','TopLeft'],
    {windowsHide:true,timeout:20000});
  let output='';
  anchor.stdout.on('data',data=>{
    output+=data;
    if(output.includes('Ready for move') && !host.stdin.writableEnded) host.stdin.end('go\n');
  });
  anchor.stderr.on('data',data=>{output+=data});
  const [code]=await once(anchor,'close');
  assert.equal(code,0,output);
  assert.match(output,/Checked 2 WPF/);
});
