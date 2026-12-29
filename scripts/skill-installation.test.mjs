import { checkLinks } from './check-docs.mjs';
import * as yaml from 'js-yaml';
import semver from 'semver';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { listSkillFiles } from 'clawhub/dist/skills.js';
import { parseSkillMetadata, getSkillVersion } from './skill-metadata.mjs';

const root = path.resolve(import.meta.dirname, '..');
const skills = fs.readdirSync(path.join(root, 'skills'), {withFileTypes: true})
  .filter(entry => entry.isDirectory()).map(entry => entry.name);
// Unset runs all Skills locally; CI passes the affected directories as JSON.
const selected = process.env.TEST_SKILLS === undefined ? skills : JSON.parse(process.env.TEST_SKILLS);
assert.ok(Array.isArray(selected) && selected.every(skill => skills.includes(skill)), 'TEST_SKILLS must list existing Skills');

for (const skill of skills.filter(skill => selected.includes(skill))) {
  test(`${skill} works from an isolated publish bundle`, async () => {
    const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-install-'));
    assert.equal(path.dirname(temporary), path.resolve(os.tmpdir()));
    const installed = path.join(temporary, skill);
    const env = {...process.env, NODE_PATH: '', NODE_OPTIONS: ''};
    delete env.NODE_TEST_CONTEXT;
    const run = (args, expectedStatus = 0, timeout = 60000, cwd = installed) => {
      const result = spawnSync(process.execPath, args, {
        cwd, env, encoding: 'utf8', timeout,
      });
      assert.equal(result.status, expectedStatus, result.error?.message || result.stdout + result.stderr);
      return result;
    };
    try {
      const files = await listSkillFiles(path.join(root, 'skills', skill));
      assert.ok(files.some(file => file.relPath === 'SKILL.md'));
      for (const file of files) {
        const target = path.join(installed, file.relPath);
        fs.mkdirSync(path.dirname(target), {recursive: true});
        fs.writeFileSync(target, file.bytes);
      }
      assert.equal(fs.existsSync(path.join(temporary, 'node_modules')), false);
      const metadata = parseSkillMetadata(fs.readFileSync(path.join(installed, 'SKILL.md'), 'utf8'));
      assert.equal(metadata.name, skill);
      const packed = new Set(files.map(file => file.relPath));
      // Keep consequential capabilities visible in the registry before installation.
      const disclosures = {
        'md-web': [/lifecycle/i, /expir|retention/i],
        'html-shot': [/contrast/i],
        'desktop-app-standard': [/online|network/i, /release|publish/i],
      }[skill];
      if (disclosures) {
        for (const topic of disclosures) assert.match(metadata.description, topic, skill + ' missing capability disclosure: ' + topic);
        assert.ok(Array.isArray(metadata.permissions) && metadata.permissions.every(p => typeof p === 'string'));
        for (const scope of ['filesystem', 'env', 'network'])
          assert.ok(metadata.permissions.includes(scope), skill + ' missing permission: ' + scope);
      }
      assert.deepEqual(checkLinks(installed, [...packed].filter(f => f.endsWith('.md')), packed), []);
      if (['nextjs-to-electron', 'nextjs-to-tauri'].includes(skill)) {
        const source = path.join(root, 'skills', skill, 'templates');
        for (const file of fs.readdirSync(source, {recursive: true})) {
          if (fs.statSync(path.join(source, file)).isFile())
            assert.ok(packed.has('templates/' + file.split(path.sep).join('/')), file);
        }
      }
      if (skill === 'desktop-app-standard') run(['scripts/audit.mjs', '--help']);
      if (skill === 'md-web') {
        run(['upload.js', '--help']);
      }
      const read = file => fs.readFileSync(path.join(installed, file), 'utf8');
      if (skill === 'html-shot') {
        const {dependencies} = JSON.parse(read('package.json'));
        const {packages} = JSON.parse(read('package-lock.json'));
        for (const [name, version] of Object.entries(dependencies)) {
          assert.ok(semver.valid(version), 'Pin ' + name + ' to an exact version');
          assert.equal(packages['node_modules/' + name].version, version);
        }
        for (const [name, entry] of Object.entries(packages)) {
          if (name.endsWith('node_modules/semver'))
            assert.ok(!semver.satisfies(entry.version, '>=7.0.0 <=7.8.5'), name + ' affected by GHSA-rfgr-cjwv-66j6');
        }
      }
      // Compare the shipped CLI registry to the samples exercised by the standalone suites.
      const catalog = {
        'desktop-app-style': ['check-controls.mjs', 'references/controls.json', 'references/observations.json'],
        'desktop-app-standard': ['scripts/check-evidence.mjs', 'templates/evidence.example.json'],
        'wpf-desktop': ['scripts/check-observations.mjs', 'references/observations.json'],
      }[skill];
      if (catalog) {
        const [checker, ...samples] = catalog;
        const kinds = run([checker, '--list-kinds']).stdout.trim().split(',');
        const rows = samples.flatMap(file => JSON.parse(read(file)));
        assert.deepEqual(kinds, [...new Set(rows.map(row => row.kind))].sort());
        if (skill === 'desktop-app-style') {
          fs.writeFileSync(path.join(installed, 'desktop-controls.json'), JSON.stringify(rows));
          run([checker, 'desktop-controls.json', '--require', kinds.join(',')]);
        }
      }
      if (skill === 'nextjs-to-electron') {
        const workflow = yaml.load(read('templates/electron.yml'));
        assert.ok(workflow.jobs.build);
        run(['--check', 'templates/scripts/electron-dev.cjs']);
        const builder = yaml.load(read('templates/electron-builder.yml'));
        assert.ok(builder.files.includes('electron/**'));
        assert.ok(builder.extraResources.some(({from}) => from === 'out'));
        run(['--check', 'templates/electron/main.js']);
        assert.match(run(['--test', 'templates/electron/*.test.js']).stdout, /(?:#|ℹ) tests [1-9]\d*/);
      }
      if (skill === 'nextjs-to-tauri') {
        const config = JSON.parse(read('templates/src-tauri/tauri.conf.json'));
        const access = JSON.parse(read('templates/src-tauri/capabilities/default.json'));
        assert.ok(access.windows.includes(config.app.windows[0].label));
        assert.equal(config.build.frontendDist, '../out');
        assert.equal(config.bundle.createUpdaterArtifacts, true);
        assert.ok(access.permissions.includes('updater:default'));
        const rust = read('templates/src-tauri/src/lib.rs');
        assert.match(rust, /\.plugin\(tauri_plugin_single_instance::/);
        const cargo = read('templates/src-tauri/Cargo.toml');
        for (const [, plugin] of rust.matchAll(/tauri_plugin_(\w+)::/g)) {
          assert.ok(cargo.includes('tauri-plugin-' + plugin.replaceAll('_', '-') + ' = '), plugin);
        }
        const map = read('release-workflow.md');
        for (const file of ['desktop-build.yml', 'tauri-build.yml', 'release-assets.js', 'release-assets/', 'ci/']) {
          const destination = file.endsWith('.yml') ? 'workflows/' + file : 'scripts/' + file.replace(/\.js$/, '.mjs');
          assert.ok(map.split('\n').some(line => line.includes(file) && line.includes('.github/' + destination)), file);
        }
        const {jobs} = yaml.load(read('desktop-build.yml'));
        const build = jobs['publish-tauri'];
        const reusable = yaml.load(read('tauri-build.yml'));
        const action = reusable.jobs.build.steps.find(step => step.uses?.startsWith('tauri-apps/tauri-action@'));
        assert.ok(config.plugins.updater.pubkey.trim());
        for (const key of ['TAURI_SIGNING_PRIVATE_KEY', 'TAURI_SIGNING_PRIVATE_KEY_PASSWORD']) {
          const secret = '${{ secrets.' + key + ' }}';
          assert.equal(build.secrets[key], secret);
          assert.ok(Object.hasOwn(reusable.on.workflow_call.secrets, key));
          assert.equal(action.env[key], secret);
        }
        assert.equal(build.strategy['max-parallel'], 1);
        assert.equal(build.uses, './.github/workflows/tauri-build.yml');
        assert.ok(jobs['verify-draft'].needs.includes('publish-tauri'));
        for (const workflow of ['desktop-build.yml', 'tauri-build.yml']) {
          for (const [, script] of read(workflow).matchAll(/\.github\/scripts\/(ci\/[\w-]+\.sh)/g)) {
            assert.ok(read(script).trim(), script);
          }
        }
        const scriptDirectory = path.join(installed, '.github/scripts');
        fs.mkdirSync(scriptDirectory, {recursive: true});
        fs.copyFileSync(path.join(installed, 'release-assets.js'), path.join(scriptDirectory, 'release-assets.mjs'));
        fs.cpSync(path.join(installed, 'release-assets'), path.join(scriptDirectory, 'release-assets'), {recursive: true});
        const tests = path.join(installed, '.github/tests');
        fs.mkdirSync(tests, {recursive: true});
        // Run the existing safety suite against the installed modular entrypoint.
        fs.copyFileSync(path.join(root, 'skills/desktop-app-standard/tests/release-assets.test.mjs'), path.join(tests, 'release-assets.test.mjs'));
        for (const type of ['commonjs', 'module']) {
          fs.writeFileSync(path.join(installed, 'package.json'), JSON.stringify({private: true, type}));
          const result = run(['--test', '.github/tests/release-assets.test.mjs']);
          assert.match(result.stdout, /(?:#|ℹ) tests [1-9]\d*/);
        }
      }
      if (skill === 'deepl-translate-node') {
        const result = run(['--input-type=module', '-e', `
          process.env.DEEPL_API_KEY = 'fixture-only';
          process.argv = ['node', 'translate.mjs', '--target', 'EN', '--text', 'fixture'];
          globalThis.fetch = async () => Response.json({translations: [{text: 'translated fixture'}]});
          await import(${JSON.stringify(pathToFileURL(path.join(installed, 'translate.mjs')).href)});
        `]);
        assert.equal(result.stdout, 'translated fixture\n');
      }
      if (skill === 'html-shot') {
        const command = process.platform === 'win32'
          ? [process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', 'npm ci --no-audit --no-fund']]
          : ['npm', ['ci', '--no-audit', '--no-fund']];
        const install = spawnSync(command[0], command[1], {
          cwd: installed, env, encoding: 'utf8', timeout: 120000,
        });
        assert.equal(install.status, 0, install.error?.message || install.stdout + install.stderr);
        for (const script of ['render.mjs', 'icons.mjs']) {
          assert.equal(run([script, '--version']).stdout.trim(), getSkillVersion(metadata));
          const help = new Set(run([script, '--help']).stdout.match(/(?<![\w-])--[a-z][\w-]*/g));
          const guide = read(script === 'render.mjs' ? 'references/cli.md' : 'references/icons.md');
          for (const flag of new Set(guide.match(/(?<![\w-])--[a-z][\w-]*/g))) {
            assert.ok(help.has(flag), script + ' missing documented flag ' + flag);
          }
        }
        const inspectHelp = run(['inspect.mjs', '--help']).stdout;
        for (const flag of new Set(read('references/inspect.md').match(/(?<![\w-])--[a-z][\w-]*/g)))
          assert.ok(inspectHelp.split(/[\s\[\]]+/).includes(flag), 'inspect.mjs missing documented flag ' + flag);
        const {isCard} = await import(pathToFileURL(path.join(installed, 'lib.mjs')).href);
        const assets = path.join(root, 'assets');
        const cards = fs.readdirSync(assets, {recursive: true})
          .filter(isCard)
          .map(name => path.join(assets, name));
        if (cards.length) run(['inspect.mjs', '--github-card', ...cards]);
        if (process.env.CI === 'true' || env.HTML_SHOT_EXECUTABLE) {
          if (!env.HTML_SHOT_EXECUTABLE) run(['node_modules/playwright/cli.js', 'install', 'chromium'], 0, 120000);
          const sources = fs.readdirSync(assets, {recursive: true})
            .filter(name => /\.html$/i.test(name) && isCard(name.replace(/\.html$/i, '.png')))
            .map(name => path.join(assets, name));
          run([path.join(installed,'check-contrast.mjs'), ...sources],0,60000,assets);
        } else console.log('NO INPUT for browser contrast: set HTML_SHOT_EXECUTABLE or run in CI');
        if (process.env.CI === 'true') {
          assert.match(run(['--test', '--test-concurrency=1', 'test/integration.test.mjs'], 0, process.platform === 'win32' ? 360000 : 180000).stdout, /(?:#|ℹ) tests [1-9]\d*/);
        }
      }
      const directory = skill === 'html-shot' ? 'test' : 'tests';
      const tests = fs.readdirSync(path.join(root, 'skills', skill, directory))
        .filter(file => /\.test\.[cm]?js$/.test(file)).sort();
      for (const file of tests) assert.ok(packed.has(directory + '/' + file), file);
      const project = path.join(temporary, 'target project');
      fs.mkdirSync(project);
      const standalone = tests.filter(file => skill !== 'html-shot' || file !== 'integration.test.mjs');
      assert.ok(standalone.length, skill + ' needs standalone tests');
      // Concurrent WPF fixtures compile separate .NET projects within per-process deadlines.
      const windowsWpf = skill === 'wpf-desktop' && process.platform === 'win32';
      const concurrency = windowsWpf ? ['--test-concurrency=2'] : [];
      const result = run(['--test', ...concurrency, ...standalone.map(file => path.join(installed, directory, file))], 0, 300000, project);
      assert.match(result.stdout, /(?:#|ℹ) pass [1-9]\d*/);
      if (skill === 'desktop-app-standard' && !env.DESKTOP_TEST_ELECTRON)
        console.log('NO INPUT for a real Electron window: set DESKTOP_TEST_ELECTRON');
      if (windowsWpf)
        assert.match(result.stdout, /(?:#|ℹ) skipped 0\b/);
      for (const resource of metadata.metadata?.openclaw?.files ?? []) {
        assert.ok(files.some(file => resource.endsWith('/**')
          ? file.relPath.startsWith(resource.slice(0, -2)) : file.relPath === resource), resource);
      }
    } finally {
      fs.rmSync(temporary, {recursive: true, force: true});
    }
  });
}
