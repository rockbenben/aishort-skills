import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {stripVTControlCharacters} from 'node:util';
import * as yaml from 'js-yaml';
import {runTraps, defaultContext} from '../skills/desktop-app-standard/scripts/ci-traps.mjs';

const workflow = yaml.load(fs.readFileSync('skills/wpf-desktop/templates/ci.yml', 'utf8'));
const normalizePwshOutput = (text) => stripVTControlCharacters(text).replace(/[ \t]*\r?\n[ \t]*\|[ \t]+/g, ' ');

test('normalizePwshOutput unwraps 80-column ConciseView errors with ANSI escapes', () => {
  const wrapped =
    '\x1B[31;1mException: \x1B[0m/tmp/wpf-publish-S48piJ/publish-release.ps1:55\x1B[0m\n' +
    '\x1B[31;1m\x1B[0m\x1B[36;1mLine |\x1B[0m\n' +
    '\x1B[31;1m\x1B[0m\x1B[36;1m\x1B[36;1m  55 | \x1B[0m         \x1B[36;1mthrow "Release manifest does not describe the packaged assets\x1B[0m …\x1B[0m\n' +
    '\x1B[31;1m\x1B[0m\x1B[36;1m\x1B[36;1m\x1B[0m\x1B[36;1m\x1B[0m\x1B[36;1m     | \x1B[31;1m         ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~\x1B[0m\n' +
    '\x1B[31;1m\x1B[0m\x1B[36;1m\x1B[36;1m\x1B[0m\x1B[36;1m\x1B[0m\x1B[36;1m\x1B[31;1m\x1B[31;1m\x1B[36;1m     | \x1B[31;1mRelease manifest does not describe the packaged assets with LF line\x1B[0m\n' +
    '\x1B[31;1m\x1B[0m\x1B[36;1m\x1B[36;1m\x1B[0m\x1B[36;1m\x1B[0m\x1B[36;1m\x1B[31;1m\x1B[31;1m\x1B[36;1m\x1B[31;1m\x1B[36;1m     | \x1B[31;1mendings: /tmp/wpf-publish-S48piJ/assets\x1B[0m\n';
  assert.doesNotMatch(wrapped, /LF line endings/);
  assert.match(normalizePwshOutput(wrapped), /Release manifest does not describe the packaged assets with LF line endings: \/tmp\/wpf-publish-S48piJ\/assets/);
});

test('WPF manifest keeps the default execution level when enabling per-monitor DPI', {
  skip: process.platform !== 'win32',
}, () => {
  const result = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', `
    $ErrorActionPreference = 'Stop'
    [xml]$manifest = Get-Content -Raw -LiteralPath 'skills/wpf-desktop/templates/app.manifest.xml'
    $ns = [System.Xml.XmlNamespaceManager]::new($manifest.NameTable)
    $ns.AddNamespace('asm', 'urn:schemas-microsoft-com:asm.v1')
    $ns.AddNamespace('trust', 'urn:schemas-microsoft-com:asm.v2')
    $ns.AddNamespace('win', 'urn:schemas-microsoft-com:asm.v3')
    $ns.AddNamespace('dpi', 'http://schemas.microsoft.com/SMI/2016/WindowsSettings')
    $security = '(/asm:assembly/trust:trustInfo/trust:security | /asm:assembly/win:trustInfo/win:security)'
    $execution = $manifest.SelectSingleNode("$security/win:requestedPrivileges/win:requestedExecutionLevel", $ns)
    $dpiMode = $manifest.SelectSingleNode('/asm:assembly/win:application/win:windowsSettings/dpi:dpiAwareness', $ns)
    if ($execution.level -cne 'asInvoker' -or $execution.uiAccess -cne 'false') { throw 'Unexpected UAC declaration' }
    if ($dpiMode.InnerText -ne 'PerMonitorV2,PerMonitor') { throw 'Unexpected DPI modes' }
  `], {encoding: 'utf8'});
  assert.equal(result.status, 0, result.error?.message || result.stderr);
});

test('default desktop workflows publish automatically through gated release jobs', () => {
  const tauri = yaml.load(fs.readFileSync('skills/desktop-app-standard/templates/workflows/release-tauri.yml', 'utf8'));
  const electron = yaml.load(fs.readFileSync('skills/desktop-app-standard/templates/workflows/release-electron.yml', 'utf8'));
  for (const [config, publisher] of [[tauri, tauri.jobs.verify], [electron, electron.jobs.publish]]) {
    assert.equal(config.on.workflow_dispatch, null);
    assert.equal(config.env.TAG, '${{ github.ref_name }}');
    assert.equal(config.jobs.validate.steps[0].if, "github.ref_type != 'tag'");
    assert.equal(config.jobs.validate.steps[1].with.ref, '${{ github.sha }}');
    assert.equal(config.jobs.build.steps[0].with.ref, '${{ needs.validate.outputs.commit }}');
    assert.equal(config.jobs.build.needs, 'validate');
    assert.deepEqual(publisher.needs, ['validate', 'build']);
    assert.deepEqual(publisher.concurrency, { group: 'desktop-release-publication', queue: 'max' });
    assert.equal(config.jobs.validate.steps.some(step => step.run?.endsWith('release-state.mjs guard')), true);
    assert.match(publisher.steps.at(-1).run, /release-state\.mjs publish/);
    assert.equal(publisher.environment, undefined);
  }
  const build = tauri.jobs.build.steps;
  const action = build.findIndex(step => step.id === 'tauri');
  assert.match(build[action - 1].run, /release-state\.mjs guard/);
  assert.equal(build[action].with.releaseDraft, true);
  assert.equal(build[action + 1].env.PACKAGED_VERSION, '${{ steps.tauri.outputs.appVersion }}');
  assert.equal(tauri.jobs.verify.env.RELEASE_ID, '${{ needs.build.outputs.release_id }}');
  const publish = electron.jobs.publish.steps;
  const stage = publish.findIndex(step => step.id === 'stage');
  assert.match(publish[stage - 1].run, /release-state\.mjs guard/);
  assert.equal(publish[stage].with.draft, true);
  assert.equal(publish[stage + 1].env.RELEASE_ID, '${{ steps.stage.outputs.id }}');
  const buildRelease = workflow.jobs['build-release'];
  const arm = workflow.jobs['verify-arm64'];
  assert.equal(buildRelease.needs, 'test');
  assert.equal(arm.needs, 'build-release');
  assert.equal(arm['runs-on'], 'windows-11-arm');
  assert.deepEqual(workflow.jobs.release.needs, ['build-release', 'verify-arm64']);
  const artifact = buildRelease.steps.find(step => step.uses?.startsWith('actions/upload-artifact@'));
  assert.equal(artifact.with.path, '${{ steps.package.outputs.files }}');
  assert.equal(buildRelease.outputs['artifact-id'], '${{ steps.artifact.outputs.artifact-id }}');
  for (const job of [arm, workflow.jobs.release]) {
    assert.equal(job.steps.find(step => step.uses?.startsWith('actions/download-artifact@')).with['artifact-ids'],
      '${{ needs.build-release.outputs.artifact-id }}');
  }
  const release = workflow.jobs.release;
  assert.deepEqual(release.concurrency, {group: 'desktop-release-publication', queue: 'max'});
  const upload = release.steps.findIndex(step => step.id === 'upload');
  assert.match(release.steps[upload - 1].run, /publish-release\.ps1 -Phase Guard/);
  assert.equal(release.steps[upload].with.files, 'release-assets/*');
  assert.equal(release.steps[upload].with.target_commitish, '${{ env.SOURCE_COMMIT }}');
  assert.equal(release.steps[upload].with.draft, true);
  assert.equal(release.steps[upload].with.overwrite_files, false);
  assert.match(release.steps[upload + 1].run, /publish-release\.ps1 -Phase Publish/);
  assert.deepEqual(runTraps([{file: '.github/workflows/ci.yml', text: fs.readFileSync('skills/wpf-desktop/templates/ci.yml', 'utf8')}], defaultContext()), []);
});

test('WPF requires nonempty tests and signs each release input before packaging', () => {
  const {test: checks, 'build-release': build, release} = workflow.jobs;
  const tests = checks.steps.find(step => /^dotnet test\s/.test(step.run));
  assert.match(tests.run, /\s--minimum-expected-tests\s+[1-9]\d*(?:\s|$)/);
  const smoke = checks.steps.find(step => step.run?.includes('./tools/test-release-smoke.ps1'));
  const signing = build.steps.filter(step => step.uses?.startsWith('azure/artifact-signing-action@'));
  assert.equal(signing.length, 2);
  const [app, setup] = signing;
  const installer = build.steps.find(step => step.id === 'installer');
  const pack = build.steps.find(step => step.id === 'package');
  assert.ok(build.steps.indexOf(app) < build.steps.indexOf(installer));
  assert.ok(build.steps.indexOf(installer) < build.steps.indexOf(setup));
  assert.ok(build.steps.indexOf(setup) < build.steps.indexOf(pack));
  const files = app.with.files.trim().split(/\s+/).map(file => file.replaceAll('\\', '/'));
  for (const arch of ['x64', 'arm64']) {
    for (const suffix of ['', '-needs-dotnet10'])
      assert.ok(files.some(file => file.endsWith(`/publish-${arch}${suffix}/Xxx.exe`)), `unsigned ${arch}${suffix}`);
  }
  assert.ok(setup.with.files.endsWith('${{ steps.installer.outputs.asset }}'));
  assert.equal(pack.env.INSTALLER, '${{ steps.installer.outputs.asset }}');
  assert.equal(app.if, "vars.AZURE_CLIENT_ID != ''");
  assert.equal(setup.if, app.if + " && steps.installer.outputs.asset != ''");
  assert.equal(pack.env.REQUIRE_SIGNING, '${{ ' + app.if + ' }}');
  assert.equal(release.steps.find(step => step.id === 'upload').with.fail_on_unmatched_files, true);
  for (const gate of [checks, tests, smoke, build, app, installer, setup, pack, workflow.jobs['verify-arm64']])
    assert.equal(gate['continue-on-error'] ?? false, false, gate.name || gate.id);
  for (const gate of [checks, tests, smoke, installer, pack, workflow.jobs['verify-arm64']])
    assert.equal(gate.if, undefined, gate.name || gate.id);
});

test('WPF build, package and publication reject the same malformed tags before touching assets', {
  skip: process.platform !== 'win32' && spawnSync('pwsh', ['-NoProfile', '-Command', 'exit']).error?.code === 'ENOENT',
}, () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wpf-tags-'));
  try {
    for (const name of ['package-release', 'publish-release']) {
      fs.copyFileSync(`skills/wpf-desktop/templates/${name}.ps1.txt`, path.join(root, `${name}.ps1`));
    }
    const check = workflow.jobs['build-release'].steps.find(step => step.name === 'Check tag').run;
    const result = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', `
      $ErrorActionPreference = 'Stop'
      $check = { ${check} }
      $env:TAG = 'v0.10.20'
      & $check
      foreach ($tag in @('V1.2.3', 'v01.2.3', 'v1.02.3', 'v1.2.٣', 'v1.2.3-rc.1', "v1.2.3\`n")) {
        $env:TAG = $tag
        try { & $check; throw 'Accepted invalid tag' } catch {
          if ($_.Exception.Message -notlike 'Expected a stable vX.Y.Z tag:*') { throw }
        }
        $tasks = @(
          { ./package-release.ps1 -AppName App -Tag $tag -PublishRoot missing -Installer missing }
          { ./publish-release.ps1 -AppName App -Tag $tag -Commit ('a' * 40) -AssetDirectory missing -Phase Guard }
        )
        foreach ($task in $tasks) {
          try { & $task; throw 'Accepted invalid tag' } catch [System.Management.Automation.ParameterBindingException] {
            if ($_.Exception.ParameterName -ne 'Tag') { throw }
          }
        }
      }
      exit 0
    `], {cwd: root, encoding: 'utf8'});
    assert.equal(result.status, 0, result.error?.message || result.stderr);
  } finally { fs.rmSync(root, {recursive: true, force: true}); }
});

test('WPF publication validates the artifact, draft, latest and public assets', {
  skip: process.platform !== 'win32' && spawnSync('pwsh', ['-NoProfile', '-Command', 'exit']).error?.code === 'ENOENT',
}, () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wpf-publish-'));
  try {
    const tag = 'v1.2.3';
    const commit = 'a'.repeat(40);
    const directory = path.join(root, 'assets');
    const manifest = path.join(directory, 'SHA256SUMS.txt');
    const mutation = path.join(root, 'published.txt');
    fs.mkdirSync(directory);
    const files = ['setup.exe', 'win-x64.zip', 'win-x64-needs-dotnet10.zip', 'win-arm64.zip', 'win-arm64-needs-dotnet10.zip']
      .map(suffix => `Xxx-${tag}-${suffix}`);
    const digest = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    for (const file of files) fs.writeFileSync(path.join(directory, file), file);
    const sums = files.map(file => `${digest(path.join(directory, file))}  ${file}\n`).join('');
    fs.writeFileSync(manifest, sums);
    fs.copyFileSync('skills/wpf-desktop/templates/publish-release.ps1.txt', path.join(root, 'publish-release.ps1'));
    fs.writeFileSync(path.join(root, 'remote.json'), JSON.stringify({
      sha: commit,
      assets: [...files, 'SHA256SUMS.txt'].map(name => ({
        name, state: 'uploaded', digest: 'sha256:' + digest(path.join(directory, name)),
      })),
    }));
    fs.writeFileSync(path.join(root, 'test.ps1'), String.raw`
param([string]$Phase)
$fixture = Get-Content -LiteralPath "$PSScriptRoot/remote.json" -Raw | ConvertFrom-Json
$draft = @{ id = 42; tag_name = 'v1.2.3'; draft = $true; prerelease = $false }
function gh {
    $global:LASTEXITCODE = 0
    switch ($args[1]) {
        'repos/demo/Wpf/commits/tags/v1.2.3' {
            $sha = if ($env:CASE -eq 'moved') { 'b' * 40 } else { $fixture.sha }
            @{ sha = $sha } | ConvertTo-Json -Compress
        }
        'repos/demo/Wpf/releases?per_page=100' {
            switch ($env:CASE) {
                'api' { $global:LASTEXITCODE = 1 }
                'published' { '[[{"id":42,"tag_name":"v1.2.3","draft":false,"prerelease":false}]]' }
                'older' { '[[],[{"id":43,"tag_name":"v2.0.0","draft":false,"prerelease":false}]]' }
                default { '[[],[{"id":42,"tag_name":"v1.2.3","draft":true,"prerelease":false}]]' }
            }
        }
        'repos/demo/Wpf/releases/42' {
            if ($args -contains 'PATCH') {
                if ($args -notcontains 'draft=false' -or $args -notcontains 'make_latest=true') { throw 'Incorrect publish request' }
                New-Item -ItemType File -Path "$PSScriptRoot/published.txt" -Force | Out-Null
                '{"id":42,"tag_name":"v1.2.3","draft":false,"prerelease":false}'
            } else {
                if ($env:CASE -eq 'wrong-draft') { $draft.tag_name = 'v1.2.4' }
                $draft | ConvertTo-Json -Compress
            }
        }
        'repos/demo/Wpf/releases/42/assets?per_page=100' {
            $assets = @($fixture.assets)
            if ($env:CASE -eq 'wrong-digest') { $assets[0].digest = 'sha256:' + ('0' * 64) }
            if ($env:CASE -eq 'missing-asset') { $assets = @($assets | Select-Object -Skip 1) }
            if ($env:CASE -eq 'extra-asset') { $assets += @{ name = 'extra.zip' } }
            '[[' + (($assets | ForEach-Object { ConvertTo-Json -InputObject $_ -Compress }) -join ',') + ']]'
        }
        'repos/demo/Wpf/releases/latest' {
            if ($env:CASE -eq 'wrong-latest') { '{"id":40,"tag_name":"v1.2.2"}' }
            else { '{"id":42,"tag_name":"v1.2.3"}' }
        }
        'download' {
            $destination = $args[6]
            Copy-Item "$PSScriptRoot/assets/*" -Destination $destination
            if ($env:CASE -in 'wrong-download', 'changed-download-with-manifest') {
                $installer = Join-Path $destination 'Xxx-v1.2.3-setup.exe'
                [IO.File]::AppendAllText($installer, 'changed')
                if ($env:CASE -eq 'changed-download-with-manifest') {
                    $manifest = Join-Path $destination 'SHA256SUMS.txt'
                    $hash = (Get-FileHash -LiteralPath $installer).Hash.ToLowerInvariant()
                    $rows = Get-Content -LiteralPath $manifest
                    $rows[0] = "$hash  Xxx-v1.2.3-setup.exe"
                    [IO.File]::WriteAllText($manifest, ($rows -join [char]10) + [char]10)
                }
            }
        }
        default { throw "Unexpected gh command: $args" }
    }
}
$options = @{ Phase = $Phase; AppName = 'Xxx'; Tag = 'v1.2.3'; Commit = $fixture.sha; AssetDirectory = "$PSScriptRoot/assets" }
if ($Phase -eq 'Publish') { $options.ReleaseId = '42' }
& "$PSScriptRoot/publish-release.ps1" @options
`);
    const run = (phase, mode, expected, published = false) => {
      fs.rmSync(mutation, {force: true});
      const env = {...process.env, GITHUB_REPOSITORY: 'demo/Wpf', CASE: mode};
      if (process.platform === 'win32') {
        // Use the same GNU checksum tool as the release job.
        const gitBin = path.join(process.env.ProgramFiles, 'Git', 'usr', 'bin');
        env.PATH = `${gitBin}${path.delimiter}${process.env.PATH}`;
      }
      const result = spawnSync('pwsh', ['-NoProfile', '-File', path.join(root, 'test.ps1'), phase], {env, encoding: 'utf8'});
      const output = normalizePwshOutput(result.stdout + result.stderr);
      assert.equal(result.status, expected ? 1 : 0, output);
      if (expected) assert.match(output, expected);
      assert.equal(fs.existsSync(mutation), published, output);
    };
    run('Guard', 'valid');
    run('Guard', 'moved', /no longer points/);
    run('Guard', 'api', /GitHub API failed/);
    run('Guard', 'published', /already public/);
    run('Guard', 'older', /newer stable version/);
    fs.writeFileSync(manifest, sums.replaceAll('\n', '\r\n'));
    run('Guard', 'valid', /LF line endings/);
    fs.writeFileSync(manifest, sums);
    run('Publish', 'wrong-draft', /unpublished stable draft/);
    run('Publish', 'missing-asset', /Draft asset inventory/);
    run('Publish', 'extra-asset', /Draft asset inventory/);
    run('Publish', 'wrong-digest', /Draft asset differs/);
    run('Publish', 'wrong-latest', /Latest does not point/, true);
    run('Publish', 'wrong-download', /manifest does not describe/, true);
    run('Publish', 'changed-download-with-manifest', /Published asset differs from the verified draft/, true);
    run('Publish', 'valid', null, true);
  } finally {
    fs.rmSync(root, {recursive: true, force: true});
  }
});

test('Tauri default workflow delegates complete feed and digest verification', () => {
  const tauri = yaml.load(fs.readFileSync('skills/desktop-app-standard/templates/workflows/release-tauri.yml', 'utf8'));
  const step = tauri.jobs.verify.steps.find(step => step.run?.includes('verify-draft'));
  assert.match(step.run, /gh api.*release.json/);
  assert.match(step.run, /release-assets.mjs verify-draft/);
  assert.equal(tauri.jobs.verify.env.PLATFORMS.split(' ').length, 6);
  assert.equal(tauri.jobs.verify.steps.at(-1).run, 'node .github/scripts/release-state.mjs publish dist');
});

test('desktop release jobs install with the tag version even when the source version is stale', () => {
  const bash = process.platform === 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : 'bash';
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'desktop-release-version-'));
  const read = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
  const write = (file, value) => fs.writeFileSync(path.join(root, file), JSON.stringify(value));
  try {
    fs.mkdirSync(path.join(root, 'src-tauri'));
    fs.mkdirSync(path.join(root, '.github/scripts'), {recursive: true});
    fs.copyFileSync('skills/desktop-app-standard/scripts/release-version.mjs', path.join(root, '.github/scripts/release-version.mjs'));
    const stale = { name: 'desktop-fixture', version: '1.2.2' };
    for (const stack of ['electron', 'tauri']) {
      const { jobs } = yaml.load(fs.readFileSync(`skills/desktop-app-standard/templates/workflows/release-${stack}.yml`, 'utf8'));
      for (const jobName of ['validate', 'build']) {
        const { steps } = jobs[jobName];
        const index = steps.findIndex(step => step.name === 'Apply the release version');
        assert.ok(index > steps.findIndex(step => step.uses?.startsWith('actions/setup-node@')));
        assert.equal(steps[index + 1].run, 'npm ci');
        const step = steps[index];
        assert.equal(step.env.APP_VERSION, jobName === 'validate'
          ? '${{ steps.version.outputs.version }}' : '${{ needs.validate.outputs.version }}');
        const version = stack === 'tauri' ? '1.2.3-beta.1' : '1.2.3';
        const configVersion = jobName === 'validate' ? '../package.json' : stale.version;
        write('package.json', { ...stale, scripts: { version: 'exit 42' } });
        write('package-lock.json', { ...stale, lockfileVersion: 3, packages: { '': stale } });
        write('src-tauri/tauri.conf.json', { version: configVersion, productName: 'Desktop fixture' });
        write('src-tauri/tauri.windows.conf.json', {version: stale.version, bundle: {targets: ['nsis']}});
        write('src-tauri/tauri.linux.conf.json', {productName: 'Linux'});
        const run = spawnSync(bash, ['-ec', `${step.run}\nnpm ci --ignore-scripts --no-audit --no-fund --offline`], {
          cwd: root, encoding: 'utf8', env: { ...process.env, APP_VERSION: version },
        });
        assert.equal(run.status, 0, run.error?.message || run.stderr);
        assert.equal(read('package.json').name, stale.name);
        assert.equal(read('package.json').version, version);
        const lock = read('package-lock.json');
        assert.equal(lock.version, version);
        assert.equal(lock.packages[''].version, version);
        if (stack === 'tauri') {
          assert.deepEqual(read('src-tauri/tauri.windows.conf.json'), {version, bundle: {targets: ['nsis']}});
          assert.deepEqual(read('src-tauri/tauri.linux.conf.json'), {productName: 'Linux'});
          assert.deepEqual(read('src-tauri/tauri.conf.json'), {
            version: configVersion === '../package.json' ? configVersion : version,
            productName: 'Desktop fixture',
          });
        }
      }
    }
    write('src-tauri/tauri.windows.conf.json', {bundle: {targets: ['nsis'], windows: {nsis: {languages: ['SimpChinese']}}}});
    const drifted = spawnSync(process.execPath, ['.github/scripts/release-version.mjs', 'apply', 'tauri'], {
      cwd: root, encoding: 'utf8', env: {...process.env, APP_VERSION: '1.2.3'},
    });
    assert.notEqual(drifted.status, 0);
    assert.match(drifted.stderr, /Tauri NSIS requires languages/);
    write('.desktop-policy.json', {installerLanguage: {tauri: 'SimpChinese'}});
    const matched = spawnSync(process.execPath, ['.github/scripts/release-version.mjs', 'apply', 'tauri'], {
      cwd: root, encoding: 'utf8', env: {...process.env, APP_VERSION: '1.2.3'},
    });
    assert.equal(matched.status, 0, matched.stderr);
    for (const enabled of [true, false]) {
      write('src-tauri/tauri.windows.conf.json', {bundle: {targets: ['nsis'], windows: {nsis: {
        languages: ['SimpChinese'], 'display-language-selector': enabled,
      }}}});
      const alias = spawnSync(process.execPath, ['.github/scripts/release-version.mjs', 'apply', 'tauri'], {
        cwd: root, encoding: 'utf8', env: {...process.env, APP_VERSION: '1.2.3'},
      });
      assert.equal(alias.status, enabled ? 1 : 0, alias.stderr);
      if (enabled) assert.match(alias.stderr, /Tauri NSIS requires languages/);
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('WPF CI accepts only stable .NET 10 SDK and matching publish profiles', {skip: process.platform !== 'win32'}, () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wpf-profile-'));
  const run = (script, overrides = {}) => spawnSync('pwsh', ['-NoProfile', '-File', path.join(root, script)], {
    cwd: root, encoding: 'utf8', timeout: 30000, env: {...process.env, TAG: 'v1.2.3', ...overrides},
  });
  try {
    const app = path.join(root, 'src/Xxx.App');
    const profiles = path.join(app, 'Properties/PublishProfiles');
    fs.mkdirSync(profiles, {recursive: true});
    const project = path.join(app, 'Xxx.App.csproj');
    const writeProject = (tfm) => fs.writeFileSync(project,
      `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>${tfm}</TargetFramework><UseWPF>true</UseWPF></PropertyGroup></Project>`);
    writeProject('net10.0-windows');
    const writeProfile = (name, rid, selfContained) => fs.writeFileSync(path.join(profiles, `${name}.pubxml`),
      `<Project><PropertyGroup><RuntimeIdentifier>${rid}</RuntimeIdentifier><SelfContained>${selfContained}</SelfContained></PropertyGroup></Project>`);
    for (const rid of ['win-x64', 'win-arm64']) {
      writeProfile(rid, rid, true);
      writeProfile(`${rid}-needs-dotnet10`, rid, false);
    }
    for (const job of ['test', 'build-release']) {
      const sdkCheck = workflow.jobs[job].steps.find(step => step.name?.startsWith('Verify the .NET 10 build SDK'));
      fs.writeFileSync(path.join(root, 'sdk.ps1'), `function Get-TestSdk { $global:LASTEXITCODE = 0; $env:TEST_SDK }\n${sdkCheck.run.replace('dotnet --version', 'Get-TestSdk')}`);
      for (const version of ['10.0.402', '10.0.400-preview.1', '11.0.100']) {
        const result = run('sdk.ps1', {TEST_SDK: version});
        assert.equal(result.status === 0, version === '10.0.402', result.stdout + result.stderr);
      }
    }
    const publish = workflow.jobs['build-release'].steps.find(step => step.name?.startsWith('Publish (x64'));
    fs.writeFileSync(path.join(root, 'profiles.ps1'), publish.run.replace(/dotnet publish [^\n]+/, "'publish accepted'"));
    const good = run('profiles.ps1');
    assert.equal(good.status, 0, good.stdout + good.stderr);
    assert.equal(good.stdout.match(/publish accepted/g)?.length, 4);
    writeProfile('win-x64-needs-dotnet10', 'win-x64', true);
    const mislabeled = run('profiles.ps1');
    assert.notEqual(mislabeled.status, 0);
    assert.match(normalizePwshOutput(mislabeled.stderr), /must target .NET 10 Windows with RID win-x64 and SelfContained=false/);
    writeProfile('win-x64-needs-dotnet10', 'win-x64', false);
    writeProfile('win-arm64', 'win-x64', true);
    const wrongArchitecture = run('profiles.ps1');
    assert.notEqual(wrongArchitecture.status, 0);
    assert.match(normalizePwshOutput(wrongArchitecture.stderr), /RID win-arm64/);
    writeProfile('win-arm64', 'win-arm64', true);
    writeProject('net11.0-windows');
    const wrongFramework = run('profiles.ps1');
    assert.notEqual(wrongFramework.status, 0);
    assert.doesNotMatch(wrongFramework.stdout, /publish accepted/);
    assert.match(normalizePwshOutput(wrongFramework.stderr), /net11\.0-windows/);
  } finally { fs.rmSync(root, {recursive: true, force: true}); }
});

test('WPF package step checks the EXE version, preserves resources and runs the unpacked program', {
  skip: process.platform !== 'win32', timeout: 120000,
}, () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wpf-package-regression-'));
  const markerName = path.basename(root) + '.txt';
  const marker = path.join(os.tmpdir(), markerName);
  const run = (command, args, env = {}) => spawnSync(command, args, {
    cwd: root, encoding: 'utf8', timeout: 90000, env: {...process.env, ...env},
  });
  try {
    fs.writeFileSync(path.join(root, 'Xxx.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><UseAppHost>true</UseAppHost></PropertyGroup></Project>');
    fs.copyFileSync('skills/wpf-desktop/templates/UpdatePackage.cs', path.join(root, 'UpdatePackage.cs'));
    fs.writeFileSync(path.join(root, 'Program.cs'), `
      using System;
      using System.IO;
      if (DesktopDelivery.UpdatePackage.SelectZip(new[] { "Xxx-v1.2.3-win-x64.zip", "Xxx-v1.2.3-win-arm64-needs-dotnet10.zip", "Xxx-v1.2.3-win-arm64.zip" }, "Xxx", "v1.2.3", System.Runtime.InteropServices.Architecture.Arm64) != "Xxx-v1.2.3-win-arm64.zip") return 2;
      var x64Cache = DesktopDelivery.UpdatePackage.CacheDirectory("cache", "1.2.3", System.Runtime.InteropServices.Architecture.X64);
      var armCache = DesktopDelivery.UpdatePackage.CacheDirectory("cache", "1.2.3", System.Runtime.InteropServices.Architecture.Arm64);
      if (x64Cache == armCache || armCache == Path.Combine("cache", "1.2.3")) return 3;
      foreach (var invalid in new[] { "../old", "01.2.3", "v1.02.3", "V1.2.3", "1.2.٣", "1.2.3\\n" }) {
        try { DesktopDelivery.UpdatePackage.CacheDirectory("cache", invalid, System.Runtime.InteropServices.Architecture.Arm64); return 5; }
        catch (ArgumentException) { }
      }
      try { DesktopDelivery.UpdatePackage.Cpu(System.Runtime.InteropServices.Architecture.X86); return 6; }
      catch (PlatformNotSupportedException) { }
      var smokeRoot = Directory.GetParent(Path.TrimEndingDirectorySeparator(Path.GetTempPath()))!.FullName;
      if (Environment.GetEnvironmentVariable("APPDATA") != Path.Combine(smokeRoot, "data")) return 4;
      var resource = Path.Combine(AppContext.BaseDirectory, "resources", "required.txt");
      if (!File.Exists(resource) || File.ReadAllText(resource) != "required payload") return 1;
      File.AppendAllText(Environment.GetEnvironmentVariable("SMOKE_LOG"), AppContext.BaseDirectory + "\\n");
      File.WriteAllText(Path.Combine(Path.GetTempPath(), "${markerName}"), Environment.GetEnvironmentVariable("SMOKE_RESULT") ?? "OK");
      return 0;
    `);
    const build = run('dotnet', ['build', 'Xxx.csproj', '-c', 'Release', '-p:Version=1.2.3', '-p:InformationalVersion=1.2.3+fixture', '-o', 'fixture']);
    assert.equal(build.status, 0, build.error?.message || build.stdout + build.stderr);
    const armBuild = run('dotnet', ['publish', 'Xxx.csproj', '-c', 'Release', '-p:Version=1.2.3', '-r', 'win-arm64', '--self-contained', 'false', '-o', 'arm-fixture']);
    assert.equal(armBuild.status, 0, armBuild.stdout + armBuild.stderr);
    const fixture = path.join(root, 'fixture');
    fs.mkdirSync(path.join(fixture, 'resources'));
    fs.writeFileSync(path.join(fixture, 'resources/required.txt'), 'required payload');
    fs.writeFileSync(path.join(fixture, 'resources/symbols.PdB'), 'debug symbols');
    fs.writeFileSync(path.join(fixture, '.hidden-resource'), 'included');
    for (const arch of ['x64', 'arm64']) {
      for (const form of ['', '-needs-dotnet10']) {
        const target = path.join(root, `src/Xxx.App/bin/Release/publish-${arch}${form}`);
        fs.cpSync(fixture, target, {recursive: true});
        if (arch === 'arm64') fs.copyFileSync(path.join(root, 'arm-fixture/Xxx.exe'), path.join(target, 'Xxx.exe'));
        // Use real apphost PE headers as Machine fixtures; the smoke program uses managed resources.
        fs.copyFileSync(path.join(target, 'Xxx.exe'), path.join(target, 'required-native.dll'));
      }
    }
    const packageStep = workflow.jobs['build-release'].steps.find(step => step.id === 'package');
    fs.mkdirSync(path.join(root, 'tools'));
    fs.copyFileSync('skills/wpf-desktop/templates/package-release.ps1.txt', path.join(root, 'tools/package-release.ps1'));
    fs.copyFileSync('skills/wpf-desktop/templates/test-release-smoke.ps1.txt', path.join(root, 'tools/test-release-smoke.ps1'));
    fs.copyFileSync(path.join(fixture, 'Xxx.exe'), path.join(root, 'Xxx-v1.2.3-setup.exe'));
    fs.writeFileSync(path.join(root, 'unrelated.zip'), 'not a release asset');
    fs.writeFileSync(path.join(root, 'package.ps1'), '$ErrorActionPreference = "Stop"\n' + packageStep.run.replace('-RequireSigning:', `-SmokeMarker '${markerName}' -NativeLibraries required-native.dll -RequiredFiles Xxx.dll -RequireSigning:`));
    const env = {...workflow.env, TAG: 'v1.2.3', INSTALLER: path.join(root, 'Xxx-v1.2.3-setup.exe'), RUNNER_TEMP: path.join(root, 'runner'), GITHUB_OUTPUT: path.join(root, 'outputs'), SMOKE_LOG: path.join(root, 'smokes')};
    fs.mkdirSync(env.RUNNER_TEMP);
    const packaged = run('pwsh', ['-NoProfile', '-File', 'package.ps1'], env);
    assert.equal(packaged.status, 0, packaged.error?.message || packaged.stdout + packaged.stderr);
    const smokes = fs.readFileSync(env.SMOKE_LOG, 'utf8').trim().split('\n');
    assert.equal(smokes.length, 2);
    assert.ok(smokes.every(dir => dir.includes('verify-x64')));
    const checksum = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
    assert.equal(checksum.trim().split('\n').length, 5);
    assert.doesNotMatch(checksum, /unrelated|  SHA256SUMS/);
    const rerun = run('pwsh', ['-NoProfile', '-File', 'package.ps1'], env);
    assert.equal(rerun.status, 0, rerun.stdout + rerun.stderr);
    const rerunRows = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8').trim().split('\n');
    assert.deepEqual(rerunRows.map(row => row.slice(66)), checksum.trim().split('\n').map(row => row.slice(66)));
    for (const row of rerunRows) assert.equal(row.slice(0, 64), createHash('sha256').update(fs.readFileSync(path.join(root, row.slice(66)))).digest('hex'));
    for (const arch of ['x64', 'arm64']) {
      for (const form of ['', '-needs-dotnet10']) {
        const listing = run('tar', ['-t', '-f', `Xxx-v1.2.3-win-${arch}${form}.zip`]);
        assert.equal(listing.status, 0, listing.stderr);
        assert.match(listing.stdout, /resources\/required.txt/);
        assert.match(listing.stdout, /\.hidden-resource/);
        assert.doesNotMatch(listing.stdout, /\.pdb$/im);
      }
    }
    const stale = run('pwsh', ['-NoProfile', '-File', 'package.ps1'], {...env, TAG: 'v1.2.4'});
    assert.notEqual(stale.status, 0, 'An older EXE was packaged under a newer tag');
    assert.match(normalizePwshOutput(stale.stdout + stale.stderr), /Expected product version 1\.2\.4[\s\S]*1\.2\.3\+fixture/);
    for (const name of ['Xxx-v1.2.4-setup.exe', 'Xxx-v1.2.4-win-x64.zip']) {
      assert.equal(fs.existsSync(path.join(root, name)), false, name);
    }
    const lowercase = run('pwsh', ['-NoProfile', '-File', 'package.ps1'], {...env, SMOKE_RESULT: 'ok'});
    assert.notEqual(lowercase.status, 0);
    assert.match(normalizePwshOutput(lowercase.stdout + lowercase.stderr), /Smoke failed:.*ok/s);
    // A missing external resource must make the same production smoke step fail.
    fs.unlinkSync(path.join(root, 'src/Xxx.App/bin/Release/publish-x64/resources/required.txt'));
    env.RUNNER_TEMP = path.join(root, 'runner-broken');
    fs.mkdirSync(env.RUNNER_TEMP);
    const broken = run('pwsh', ['-NoProfile', '-File', 'package.ps1'], env);
    assert.notEqual(broken.status, 0);
    assert.match(normalizePwshOutput(broken.stdout + broken.stderr), /Packaged smoke failed/);
    fs.writeFileSync(path.join(root, 'src/Xxx.App/bin/Release/publish-x64/resources/required.txt'), 'required payload');
    env.REQUIRE_SIGNING = 'true';
    const unsigned = run('pwsh', ['-NoProfile', '-File', 'package.ps1'], env);
    assert.notEqual(unsigned.status, 0);
    assert.match(normalizePwshOutput(unsigned.stdout + unsigned.stderr), /Configured signing did not produce valid signatures/);
    env.REQUIRE_SIGNING = 'false';
    const armExe = path.join(root, 'src/Xxx.App/bin/Release/publish-arm64/Xxx.exe');
    const armBytes = fs.readFileSync(armExe);
    fs.copyFileSync(path.join(fixture, 'Xxx.exe'), armExe);
    const wrongArch = run('pwsh', ['-NoProfile', '-File', 'package.ps1'], env);
    assert.notEqual(wrongArch.status, 0);
    assert.match(normalizePwshOutput(wrongArch.stdout + wrongArch.stderr), /Wrong PE architecture/);
    fs.writeFileSync(armExe, armBytes);
    const armLibrary = path.join(path.dirname(armExe), 'required-native.dll');
    fs.copyFileSync(path.join(fixture, 'Xxx.exe'), armLibrary);
    const wrongLibrary = run('pwsh', ['-NoProfile', '-File', 'package.ps1'], env);
    assert.notEqual(wrongLibrary.status, 0);
    assert.match(normalizePwshOutput(wrongLibrary.stdout + wrongLibrary.stderr), /Wrong PE architecture[\s\S]*required-native\.dll/);
    fs.writeFileSync(armLibrary, armBytes);
    const missingNative = run('pwsh', ['-NoProfile', '-File', 'tools/package-release.ps1', '-AppName', 'Xxx', '-Tag', 'v1.2.3',
      '-PublishRoot', 'src/Xxx.App/bin/Release', '-Installer', env.INSTALLER, '-RequiredFiles', 'e_sqlite3.dll'], env);
    assert.notEqual(missingNative.status, 0);
    assert.match(normalizePwshOutput(missingNative.stdout + missingNative.stderr), /Missing published file:[\s\S]*e_sqlite3/);
    const installerStep = workflow.jobs['build-release'].steps.find(step => step.id === 'installer');
    fs.writeFileSync(path.join(root, 'installer.ps1'), '$ErrorActionPreference = "Stop"\n' + installerStep.run);
    const installer = run('pwsh', ['-NoProfile', '-File', 'installer.ps1'], env);
    assert.notEqual(installer.status, 0);
    assert.match(normalizePwshOutput(installer.stdout + installer.stderr), /Expected installer script/);

  } finally {
    fs.rmSync(marker, {force: true});
    fs.rmSync(root, {recursive: true, force: true});
  }
});
