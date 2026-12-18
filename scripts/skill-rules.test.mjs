import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { load } from 'js-yaml';
import vm from 'node:vm';
import { EventEmitter } from 'node:events';

const root = join(import.meta.dirname, '..', 'skills');
const read = file => readFileSync(join(root, file), 'utf8');
function temporary(t) {
  const dir = mkdtempSync(join(tmpdir(), 'skill checks '));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  return (name, content) => {
    const file = join(dir, name);
    writeFileSync(file, content);
    return file;
  };
}

function check(script, args, status = 0, message) {
  const result = spawnSync(process.execPath, [join(root, script), ...args], {encoding: 'utf8', timeout: 5000});
  assert.equal(result.status, status, [script, ...args, result.stderr, result.stdout].join(' '));
  if (message) assert.match(result.stderr, message);
  return result.stdout;
}

test('desktop-app-style/contrast.mjs compares raw ratios for text, large text and controls', () => {
  const script = 'desktop-app-style/contrast.mjs';
  assert.match(check(script, ['text', '#000000', '#FFFFFF']), /21\.0000/);
  check(script, ['text', '#767676', '#ffffff']);
  check(script, ['text', '#ffffff', '#777777'], 1, /Increase contrast/);
  for (const role of ['large', 'control']) {
    check(script, [role, '#949494', '#ffffff']);
    check(script, [role, '#959595', '#ffffff'], 1, /Increase contrast/);
  }
  check(script, ['text', '#00000088', '#ffffff'], 2, /composited/);
});

test('release-notes/check-locales.mjs detects missing and extra versions and credits', t => {
  const write = temporary(t);
  const original = write('en.md', 'v1.2.3-rc.1 thanks @Contributor, @Contributor and a@example.com');
  const compare = (text, ...expect) => check('release-notes/check-locales.mjs', [original, write('zh.md', text)], ...expect);
  compare('感谢 @contributor，版本 1.2.3-rc.1。');
  compare('1.2.3 @contributor', 1, /zh.md missing 1.2.3-rc.1/);
  compare('1.2.3-rc.1', 1, /missing @contributor/);
  compare('1.2.3-rc.1 @contributor @another', 1, /extra @another/);
  compare(' ', 1, /nonempty/);
});

test('ship-check/check-report.mjs verifies published examples, evidence and decision counts', t => {
  const write = temporary(t);
  const [code, product] = [...read('ship-check/references/report.md').matchAll(/\x60{3}json\r?\n([^\x60]+)/g)]
    .map(match => JSON.parse(match[1]));
  function run(mode, value, reason) {
    check('ship-check/check-report.mjs', [mode, write('report.json', JSON.stringify(value))], reason ? 1 : 0, reason);
  }
  run('code', code);
  run('product', product);
  run('code', {...code, discarded: -1}, /discarded/);
  run('product', {...product, counts: [2,0,0]}, /counts/);
  run('product', {...product, confirmed: 3}, /confirmed/);
  for (const [mode, data] of [['code', code], ['product', product]]) {
    for (const [i, item] of data.items.entries()) {
      for (const key of Object.keys(item)) {
        const broken = structuredClone(data);
        delete broken.items[i][key];
        run(mode, broken, /items\[/);
      }
    }
  }
  code.items[0].location = 'save.js:0';
  run('code', code, /file:line/);
  const item = product.items[0];
  item.verdict = '🟡';
  product.counts = [0,1,1];
  run('product', product, /tradeoff/);
  item.tradeoff = '增加一步';
  run('product', product, /recommendation/);
  item.recommendation = '保留现状';
  run('product', product);
  product.items.reverse().forEach((entry, i) => entry.id = 'S' + (i + 1));
  run('product', product, /order/);
});

test('deepl-translate-node/translate.mjs restricts destinations, preserves whitespace and keeps the key private', () => {
  const key = 'fake-private-value';
  function translate(host, status = 200) {
    const input = [
      "process.argv = ['node','translate.mjs','--target','EN','--text','  a\\nb '];",
      "AbortSignal.timeout = ms => ms;",
      "globalThis.fetch = async (url, opts) => {",
      "  console.error(JSON.stringify([url,opts.redirect,opts.signal,JSON.parse(opts.body).text]));",
      "  return Response.json({translations:[{text:'A\\nB'}], message: process.env.DEEPL_API_KEY}, {status:" + status + "});",
      "};",
      "await import('./skills/deepl-translate-node/translate.mjs');",
    ].join('\n');
    const result = spawnSync(process.execPath, ['--input-type=module'], {
      input, cwd: join(root, '..'), encoding: 'utf8', timeout: 5000,
      env: {...process.env, DEEPL_API_HOST: host, DEEPL_API_KEY: key},
    });
    assert.ok(!(result.stdout + result.stderr).includes(key), 'redact DEEPL_API_KEY');
    return result;
  }
  for (const host of ['', 'api.deepl.com']) {
    const result = translate(host);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stderr), ['https://' + (host || 'api-free.deepl.com') + '/v2/translate', 'error', 60000, ['  a\nb ']]);
    assert.equal(result.stdout, 'A\nB\n');
  }
  for (const host of ['api.deepl.com@other.test', 'api.deepl.com/path', 'other.test']) {
    const result = translate(host);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /^ERROR: .*DEEPL_API_HOST/);
    assert.doesNotMatch(result.stderr, /https:/);
    assert.equal(result.stdout, '');
  }
  for (const status of [400, 403, 456]) {
    const result = translate('', status);
    assert.equal(result.status, 1);
    assert.match(result.stderr, new RegExp('ERROR: .*' + status));
    assert.equal(result.stdout, '');
  }
});

function checkBuild(file, workflow, install, signed) {
  const jobs = Object.values(workflow.jobs);
  const steps = jobs.flatMap(job => job.steps ?? []);
  const setup = steps.filter(s => s.uses?.startsWith('actions/setup-node@'));
  assert.ok(setup.length, file + ' add setup-node');
  for (const step of setup)
    assert.match(String(step.with?.['node-version']), /^\d+$/, file + ' pin Node major');
  for (const job of jobs) {
    const cache = job.steps?.find(s => s.uses?.startsWith('actions/setup-node@'))?.with?.cache;
    if (!install || !job.steps?.some(s => s.uses?.startsWith('actions/setup-node@'))) continue;
    assert.equal(cache, install.split(' ')[0], file + ' align cache with lockfile');
    assert.ok(job.steps.some(s => s.run?.trim() === install), file + ' restore using ' + install);
  }
  if (install) assert.ok(steps.some(s => s.run?.trim() === install), file + ' restore using ' + install);
  if (signed) {
    const scopes = [...jobs.map(j => j.secrets), ...steps.map(s => s.env)];
    for (const key of ['TAURI_SIGNING_PRIVATE_KEY', 'TAURI_SIGNING_PRIVATE_KEY_PASSWORD']) {
      const values = scopes.filter(scope => scope && key in scope).map(scope => scope[key]);
      assert.ok(values.length && values.every(value => value === '$' + '{{ secrets.' + key + ' }}'),
        file + ' source ' + key + ' from secrets');
    }
  }
}

for (const [file, install, signed] of [
  ['desktop-app-standard/templates/workflows/ci.yml', 'npm ci'],
  ['desktop-app-standard/templates/workflows/release-tauri.yml', 'npm ci', true],
  ['desktop-app-standard/templates/workflows/release-electron.yml', 'npm ci'],
  ['nextjs-to-electron/templates/electron.yml', 'yarn install --frozen-lockfile'],
  ['nextjs-to-tauri/tauri-build.yml', 'yarn install --frozen-lockfile', true],
  ['nextjs-to-tauri/desktop-build.yml', null, true],
]) {
  test(file + ' pins build tools and protects signing inputs', () => {
    const workflow = load(read(file));
    const verify = () => checkBuild(file, workflow, install, signed);
    verify();
    const jobs = Object.values(workflow.jobs);
    const steps = jobs.flatMap(j => j.steps ?? []);
    const setup = steps.find(s => s.uses?.startsWith('actions/setup-node@'));
    const mutate = (obj, key, value, reason) => {
      const before = obj[key];
      obj[key] = value;
      assert.throws(verify, reason);
      obj[key] = before;
    };
    mutate(setup.with, 'node-version', 'latest', /pin Node/);
    if (install) {
      mutate(setup.with, 'cache', 'wrong', /align cache/);
      mutate(steps.find(s => s.run?.trim() === install), 'run', 'yarn install', /restore using/);
    }
    if (signed) {
      const scope = [...jobs.map(j => j.secrets), ...steps.map(s => s.env)].find(s => s?.TAURI_SIGNING_PRIVATE_KEY);
      mutate(scope, 'TAURI_SIGNING_PRIVATE_KEY', 'literal', /from secrets/);
      mutate(scope, 'TAURI_SIGNING_PRIVATE_KEY_PASSWORD', 'literal', /from secrets/);
    }
  });
}

test('nextjs-to-tauri/templates/src-tauri keeps secure export, updater and focus defaults', () => {
  const prefix = 'nextjs-to-tauri/templates/src-tauri/';
  const config = JSON.parse(read(prefix + 'tauri.conf.json'));
  const rust = read(prefix + 'src/lib.rs').replace(/\/\/.*$/gm, '');
  const access = JSON.parse(read(prefix + 'capabilities/default.json'));
  function verify() {
    assert.equal(config.build.beforeBuildCommand, 'yarn build:tauri', 'tauri.conf.json use desktop build');
    assert.match(config.app.windows[0].url, /^\/.*\/$/, 'tauri.conf.json use directory URL');
    assert.equal(config.app.security.csp['script-src'], "'self'", 'tauri.conf.json restrict scripts');
    assert.ok(config.plugins.updater.endpoints.length && config.plugins.updater.endpoints.every(url =>
      /^https:\/\/github\.com\/[^/]+\/[^/]+\/releases\/latest\/download\/latest\.json$/.test(url)),
      'tauri.conf.json restore HTTPS latest feed');
    assert.ok(config.plugins.updater.pubkey?.trim(), 'tauri.conf.json supply updater public key');
    for (const permission of ['opener:default', 'process:allow-restart', 'updater:default'])
      assert.ok(access.permissions.includes(permission), 'capabilities/default.json restore ' + permission);
  }
  verify();
  for (const [obj, key, value, reason] of [
    [config.build, 'beforeBuildCommand', 'yarn build', /desktop build/],
    [config.app.windows[0], 'url', '/en', /directory URL/],
    [config.app.security.csp, 'script-src', '*', /restrict scripts/],
    [config.plugins.updater, 'endpoints', ['http://example.test'], /HTTPS latest/],
    [config.plugins.updater, 'pubkey', '', /public key/],
    [access, 'permissions', [], /restore opener/],
  ]) {
    const original = obj[key];
    obj[key] = value;
    assert.throws(verify, reason);
    obj[key] = original;
  }
  const first = source => source.match(/\.plugin\s*\(\s*(\w+)/)?.[1];
  assert.equal(first(rust), 'tauri_plugin_single_instance', 'src/lib.rs register single instance first');
  assert.notEqual(first(rust.replace('tauri_plugin_single_instance', 'other')), 'tauri_plugin_single_instance');
});

async function exerciseElectron(source) {
  const prefix = 'nextjs-to-electron/templates/';
  const builder = load(read(prefix + 'electron-builder.yml'));
  for (const scenario of ['normal', 'duplicate', 'tray failure']) {
    const events = [];
    const app = Object.assign(new EventEmitter(), {
      isPackaged: true, getPath: () => 'data', quit: () => events.push('quit'),
      requestSingleInstanceLock: () => scenario !== 'duplicate',
      whenReady: async () => events.push('ready'),
    });
    let win;
    const record = name => () => events.push(name);
    class BrowserWindow extends EventEmitter {
      constructor(options) {
        super();
        win = this;
        this.options = options;
        events.push('window');
      }
      loadURL(url) { this.url = url; }
      isMinimized() { return true; }
      isVisible() { return false; }
      restore = record('restore');
      show = record('show');
      focus = record('focus');
      hide = record('hide');
    }
    const modules = {
      electron: {app, BrowserWindow}, path: {join},
      './protocol': {registerScheme: record('scheme'), handleProtocol: path => events.push(path)},
      './store': {createStore: () => ({})},
      './locale': {startUrl: () => 'app://local/', trackLocale() {}},
      './window-state': {createWindowStateKeeper: () => ({saved: {}, track() {}})},
      './tray': {setupTray() {
        if (scenario === 'tray failure') throw Error('unavailable');
        return {};
      }},
    };
    vm.runInNewContext(source, {
      require: name => modules[name], process: {resourcesPath: 'resources', env: {}}, console: {error() {}},
    });
    await new Promise(resolve => setImmediate(resolve));
    if (scenario === 'duplicate') {
      assert.deepEqual(events, ['scheme', 'quit']);
      continue;
    }
    const resource = from => join('resources', builder.extraResources.find(entry => entry.from === from).to);
    assert.deepEqual(events, ['scheme', 'ready', resource('out'), 'window']);
    assert.equal(win.options.icon, resource('build/icon.png'));
    assert.equal(win.url, 'app://local/');
    const prefs = win.options.webPreferences;
    assert.equal(prefs.sandbox, true, 'enable sandbox');
    assert.equal(prefs.contextIsolation, true, 'enable context isolation');
    assert.equal(prefs.nodeIntegration, false, 'disable Node integration');
    events.length = 0;
    app.emit('second-instance');
    assert.deepEqual(events, ['restore', 'show', 'focus']);
    events.length = 0;
    const close = () => win.emit('close', {preventDefault: record('prevent')});
    close();
    if (scenario === 'tray failure') {
      app.emit('window-all-closed');
      assert.deepEqual(events, ['quit']);
    } else {
      assert.deepEqual(events, ['prevent', 'hide']);
      app.isQuitting = true;
      events.length = 0;
      close();
      assert.deepEqual(events, []);
    }
  }
}

test('nextjs-to-electron/templates/electron/main.js enforces startup order, isolation, relaunch and tray fallback', async () => {
  const source = read('nextjs-to-electron/templates/electron/main.js');
  await exerciseElectron(source);
  for (const [setting, reason] of [['sandbox', /enable sandbox/], ['contextIsolation', /context isolation/], ['nodeIntegration', /Node integration/]]) {
    const changed = source.replace(new RegExp(setting + ': (true|false)'), (_, value) => setting + ': ' + (value === 'false'));
    await assert.rejects(exerciseElectron(changed), reason);
  }
});

test('md-web/check-markdown.mjs checks the prepared copy without uploading', t => {
  const write = temporary(t);
  const run = (text, reason) => {
    const file = write('draft.md', text);
    check('md-web/check-markdown.mjs', [file], reason ? 1 : 0, reason);
    assert.deepEqual(readFileSync(file), Buffer.from(text));
  };
  run('---\ntitle: private\n---\n## Title\n![logo](https://example.test/a.png)\n~~~md\n![example](x)\n~~~');
  run('~~~md\n# Example\n~~~', /add a #/);
  run('# Title\n![logo](local.png)', /draft.md:2 use an absolute HTTPS/);
  run('# Title\n![logo](http://example.test/a)', /HTTPS/);
  run('# Title\n~~~mermaid\nA-->B\n~~~', /replace Mermaid/);
  run('# Title\n$$x$$', /display math/);
  run('# Title\0', /NUL/);
  run(Buffer.from([255]), /UTF-8/);
  run('---\ntitle: private\n---\n', /empty/);
});

test('real validator blocks invalid assets and submitted deliverables, including UX reports', t => {
  const dir = mkdtempSync(join(tmpdir(), 'skill gate '));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const put = (file, value) => {
    const path = join(dir, file);
    mkdirSync(join(path, '..'), {recursive: true});
    writeFileSync(path, value);
  };
  for (const name of ['README.md', 'README.zh.md']) put(name, '| [fixture](skills/fixture/) | sample |');
  put('skills/fixture/SKILL.md', '---\nname: fixture\ndescription: Check\nmetadata:\n  version: "1.0.0"\n---\nRun this.');
  const validate = () => spawnSync(process.execPath, [join(import.meta.dirname, 'validate-skills.mjs')], {
    cwd: dir, encoding: 'utf8', timeout: 30000,
  });
  const card = 'assets/nested/social-card.fr.png';
  const colors = 'deliverables/contrast/home.json';
  const controls = 'deliverables/controls/menu.json';
  const notes = 'deliverables/release-notes/v1/zh.md';
  const report = 'deliverables/ship-check/ux/round.json';
  const doc = 'deliverables/md-web/post.md';
  const ux = JSON.parse(read('ship-check/references/report.md').split('## ux')[1].split('\x60\x60\x60')[1].slice(4));
  put(card, Buffer.alloc(1000000));
  put(colors, '[{"role":"text","foreground":"#777777","background":"#ffffff"}]');
  put(controls, '[{"kind":"command","id":"copy","menu":false,"button":false,"shortcut":true}]');
  put('deliverables/release-notes/v1/en.md', 'v1.0.0 @author');
  put(notes, 'v1.0.1 @author');
  put(report, JSON.stringify({...ux, fixed: 1}));
  put(doc, '# Post\n![image](local.png)');
  const bad = validate();
  assert.equal(bad.status, 1, bad.stderr);
  for (const reason of ['1000000', 'Increase contrast', 'inconsistent availability', 'missing 1.0.0', 'set fixed to 0', 'HTTPS'])
    assert.ok(bad.stderr.includes(reason), bad.stderr);
  put(card, readFileSync(join(root, '../assets/social-card.png')));
  put(colors, '[{"role":"text","foreground":"#222222","background":"#ffffff"}]');
  put(controls, '[{"kind":"command","id":"copy","menu":false,"button":false,"shortcut":false}]');
  put(notes, '1.0.0 @Author');
  put(report, JSON.stringify(ux));
  put(doc, '# Post');
  const good = validate();
  assert.equal(good.status, 0, good.stderr);
  assert.match(good.stdout, /cards: 1/);
  assert.match(good.stdout, /contrast: 1/);
  assert.match(good.stdout, /controls: 1/);
  for (const [field, value, reason] of [['tasks', [], /core tasks/], ['walkthrough', [], /walkthrough/],
    ['cumulative', 0, /cumulative/], ['items', [{...ux.items[0], evidence: 'unknown'}], /evidence/]]) {
    put(report, JSON.stringify({...ux, [field]: value}));
    check('ship-check/check-report.mjs', ['ux', join(dir, report)], 1, reason);
  }
});

for (const framework of ['electron', 'tauri']) {
  test(framework + ' documented build runs the installed export gate before packaging', t => {
    const dir = mkdtempSync(join(tmpdir(), 'export gate '));
    t.after(() => rmSync(dir, {recursive: true, force: true}));
    const prefix = 'nextjs-to-' + framework + '/';
    cpSync(join(root, prefix, 'templates'), dir, {recursive: true});
    const electron = framework === 'electron';
    const guide = read(prefix + framework + '-files.md');
    const command = guide.match(electron ? /"electron:build": "([^"]+)"/ : /"build:tauri": "([^"]+)"/)[1];
    const script = command.match(/next build && node ([\w/-]+check-export.cjs)/)[1];
    if (electron) assert.ok(command.endsWith('&& electron-builder --win dir'));
    const run = reason => {
      const result = spawnSync(process.execPath, [script], {cwd: dir, encoding: 'utf8', timeout: 5000});
      assert.equal(result.status, reason ? 1 : 0, result.stderr);
      if (reason) assert.match(result.stderr, reason);
    };
    const config = join(dir, 'src-tauri/tauri.conf.json');
    const conf = !electron && JSON.parse(readFileSync(config));
    const save = () => writeFileSync(config, JSON.stringify(conf));
    if (!electron) {
      run(/main window URL/);
      conf.app.windows[0].url = '/en/';
      save();
    }
    run(/launch page/);
    const out = join(dir, 'out');
    mkdirSync(join(out, '_next'), {recursive: true});
    mkdirSync(join(out, 'en'));
    writeFileSync(join(out, '404.html'), 'not found');
    run(/launch page/);
    writeFileSync(join(out, electron ? 'index.html' : 'en/index.html'), 'home');
    run(/exported assets/);
    writeFileSync(join(out, '_next/main.js'), 'app');
    if (electron) {
      mkdirSync(join(dir, 'build'));
      const icon = join(dir, 'build/icon.png');
      const image = name => readFileSync(join(root, '../assets/html-shot/samples/icons/icon-' + name + '.png'));
      writeFileSync(icon, image(192));
      run(/square PNG/);
      writeFileSync(icon, image(512));
      run();
      const constants = join(dir, 'electron/constants.js');
      writeFileSync(constants, readFileSync(constants, 'utf8').replace('DEFAULT_LOCALE = ""', 'DEFAULT_LOCALE = "en"'));
      run(/launch page/);
      writeFileSync(join(out, 'en.html'), 'home');
      run();
    } else {
      run(/actual public key/);
      conf.plugins.updater = {pubkey: 'fixture', endpoints: ['https://example.test/latest.json']};
      save();
      run();
      conf.plugins.updater.endpoints = ['http://example.test/update'];
      save();
      run(/HTTPS feed/);
      delete conf.plugins.updater;
      conf.bundle.createUpdaterArtifacts = false;
      conf.app.windows[0].url = '/';
      writeFileSync(join(out, 'index.html'), 'home');
      save();
      run();
      conf.app.security.csp = null;
      save();
      run(/production CSP/);
    }
  });
}

test('Electron dispatch on a tag remains artifact-only and zero passing tests stop the build', t => {
  const steps = load(read('nextjs-to-electron/templates/electron.yml')).jobs.build.steps;
  const gated = steps.filter(s => s.if?.includes('refs/tags/v'));
  assert.equal(gated.length, 3);
  for (const step of gated) {
    for (const event_name of ['push', 'workflow_dispatch']) {
      const result = vm.runInNewContext(step.if, {
        github: {event_name, ref: 'refs/tags/v1.0.0'}, startsWith: (text, prefix) => text.startsWith(prefix),
      });
      assert.equal(result, event_name === 'push', step.name);
    }
  }
  const bash = process.platform === 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : 'bash';
  const step = steps.find(s => s.run?.includes('yarn test:electron'));
  const folder = mkdtempSync(join(tmpdir(), 'electron tests '));
  t.after(() => rmSync(folder, {recursive: true, force: true}));
  for (const [passed, exit, expected] of [[1,0,true],[0,0,false],[1,1,false]]) {
    const input = 'yarn() { echo "# pass ' + passed + '"; return ' + exit + '; }\n' + step.run;
    const result = spawnSync(bash, ['-c', input], {encoding: 'utf8', env: {...process.env, RUNNER_TEMP: folder.replaceAll('\\','/')}});
    assert.equal(result.status === 0, expected, result.stderr);
  }
});

test('Tauri checks the pinned source, tracked config and private keys before draft and build', t => {
  const script = 'ci/check-source.sh';
  for (const [file, name, next] of [['desktop-build.yml', 'draft', 'draft'], ['tauri-build.yml', 'build', 'tauri']]) {
    const steps = load(read('nextjs-to-tauri/' + file)).jobs[name].steps;
    const guard = steps.findIndex(step => step.run === 'bash .github/scripts/' + script);
    assert.ok(guard > steps.findIndex(step => step.uses?.startsWith('actions/checkout@')) && guard < steps.findIndex(s => s.id === next));
  }
  const dir = mkdtempSync(join(tmpdir(), 'tauri source '));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const bash = process.platform === 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : 'bash';
  function git(...args) {
    const result = spawnSync('git', args, {cwd: dir, encoding: 'utf8'});
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  }
  git('init', '-q');
  mkdirSync(join(dir, 'src-tauri'));
  for (const file of ['app.key.pub','tauri.conf.json']) writeFileSync(join(dir, 'src-tauri', file), 'fixture');
  git('add', '-f', 'src-tauri');
  git('-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'Fixture');
  const sha = git('rev-parse', 'HEAD');
  const run = commit => spawnSync(bash, [join(root, 'nextjs-to-tauri', script).replaceAll('\\','/')], {
    cwd: dir, encoding: 'utf8', env: {...process.env, SOURCE_COMMIT: commit},
  });
  const clean = run(sha);
  assert.equal(clean.status, 0, clean.stderr);
  assert.equal(run(sha.slice(0,7)).status, 1);
  assert.equal(run('0'.repeat(40)).status, 1);
  writeFileSync(join(dir, 'src-tauri/app.key'), 'fixture');
  git('add', '-f', 'src-tauri/app.key');
  assert.match(run(sha).stdout, /Private signing keys/);
  git('rm', '--cached', 'src-tauri/tauri.conf.json');
  assert.notEqual(run(sha).status, 0);
});

test('validation discovers native drafts and reports, and refuses missing required input', t => {
  const write = temporary(t);
  const dir = join(write('README.md', '| [fixture](skills/fixture/) | sample |'), '..');
  write('README.zh.md', '| [fixture](skills/fixture/) | sample |');
  mkdirSync(join(dir, 'skills/fixture'), {recursive: true});
  write('skills/fixture/SKILL.md', '---\nname: fixture\ndescription: Check\nversion: "1.0.0"\n---\nRun this.');
  const validate = (...args) => spawnSync(process.execPath, [join(import.meta.dirname, 'validate-skills.mjs'), ...args], {
    cwd: dir, encoding: 'utf8', timeout: 30000,
  });
  const empty = validate();
  assert.equal(empty.status, 0, empty.stderr);
  assert.match(empty.stdout, /NO INPUT.*release-notes/);
  const required = validate('--require', 'ship-check,controls');
  assert.equal(required.status, 1, required.stderr);
  assert.match(required.stderr, /ship-check.*required/);
  assert.match(required.stderr, /controls.*required/);
  mkdirSync(join(dir, 'reports'));
  write('reports/ship-check.json', '{"items":[],"confirmed":2,"discarded":0}');
  write('reports/contrast.json', '[{"role":"text","foreground":"#888888","background":"#ffffff"}]');
  write('reports/desktop-controls.json', '[]');
  write('CHANGELOG.md', '1.0.0 @author');
  write('CHANGELOG.zh-CN.md', '1.0.1 @author');
  write('post.md-web.md', 'No title');
  const bad = validate();
  assert.equal(bad.status, 1);
  for (const reason of ['set confirmed', 'Increase contrast', 'desktop-controls.json', 'missing 1.0.0', 'title'])
    assert.ok(bad.stderr.includes(reason), bad.stderr);
  write('reports/ship-check.json', '{"items":[],"confirmed":0,"discarded":0}');
  write('reports/contrast.json', '[{"role":"text","foreground":"#222222","background":"#ffffff"}]');
  write('reports/desktop-controls.json', JSON.stringify([{
    kind: 'icon', id: 'refresh', name: 'Refresh', hover: 'Refresh', focus: 'Refresh', overTooltip: true, afterEscape: false,
  }]));
  write('CHANGELOG.zh-CN.md', '1.0.0 @author');
  write('post.md-web.md', '# Title');
  const good = validate('--require', 'ship-check,contrast,controls,release-notes,md-web');
  assert.equal(good.status, 0, good.stderr);
  assert.match(good.stdout, /release-notes.*1/);
  assert.match(good.stdout, /controls: 1/);
  write('reports/ship-check.json', '{"items":[],"confirmed":0,"discarded":0,"mode":"invalid"}');
  assert.equal(validate().status, 1);
});

test('PR and release descriptions are checked without files in deliverables', t => {
  const write = temporary(t);
  const workflow = load(read('../.github/workflows/check-submission.yml'));
  for (const event of ['pull_request','release']) assert.ok(workflow.on[event].types.includes('edited'));
  const step = workflow.jobs['check-description'].steps.at(-1);
  assert.equal(step.run, 'node scripts/check-submission.mjs');
  const submit = (body, event = 'pull_request') => spawnSync(process.execPath, [join(import.meta.dirname, 'check-submission.mjs')], {
    encoding: 'utf8', timeout: 10000,
    env: {...process.env, GITHUB_EVENT_PATH: write('event.json', JSON.stringify({[event]: {body}}))},
  });
  const unrelated = submit('Unrelated\n~~~md\n## English\n## 中文\n~~~');
  assert.equal(unrelated.status, 0);
  assert.match(unrelated.stdout, /NO INPUT/);
  const audit = '## 发版前体检\n- save.js:12 · 空标题 · 数据丢失 · 禁止空标题\n本轮新确认 1、证伪丢弃 0、累计 1';
  const good = submit(audit);
  assert.equal(good.status, 0, good.stderr);
  assert.match(good.stdout, /ship-check 1 checked/);
  assert.match(submit(audit.replace('数据丢失', '')).stderr, /effect/);
  assert.match(submit('## Ship check\n').stderr, /requires/);
  assert.match(submit('~~~ship-check ux\n{}\n~~~').stderr, /items array/);
  assert.match(submit('~~~json\n{"items":[],"confirmed":1,"discarded":0}\n~~~').stderr, /set confirmed/);
  assert.match(submit('~~~ship-check\n{').stderr, /unclosed/);
  assert.match(submit('', 'release').stderr, /empty/);
  const bilingual = '# Change\n## English\nv1.0.0 @Author\n## 中文\n1.0.0 @author';
  assert.match(submit(bilingual.replace('@author', '@someone'), 'release').stderr, /missing @author/);
  const versions = submit(bilingual + '\n' + bilingual.replaceAll('1.0.0','2.0.0'), 'release');
  assert.equal(versions.status, 0, versions.stderr);
  assert.match(versions.stdout, /release-notes 2 checked/);
});

test('a historical ship-check report cannot satisfy an explicit requirement for new evidence', t => {
  const write = temporary(t);
  const dir = join(write('README.md', '| [fixture](skills/fixture/) | sample |'), '..');
  write('README.zh.md', '| [fixture](skills/fixture/) | sample |');
  mkdirSync(join(dir, 'skills/fixture'), {recursive: true});
  write('skills/fixture/SKILL.md', '---\nname: fixture\ndescription: Check\nversion: "1.0.0"\n---\nRun this.');
  const report = '{"items":[],"confirmed":0,"discarded":0}';
  write('ship-check.code.json', report);
  for (const args of [['init','-q'], ['add','.'], ['-c','user.name=Fixture','-c','user.email=test@example.invalid',
    '-c','commit.gpgsign=false','commit','-qm','Initial']]) {
    const git = spawnSync('git', args, {cwd: dir, encoding: 'utf8'});
    assert.equal(git.status, 0, git.stderr);
  }
  const run = () => spawnSync(process.execPath, [join(import.meta.dirname, 'validate-skills.mjs'),
    '--changed-since','HEAD','--require','ship-check'], {cwd: dir, encoding: 'utf8', timeout: 15000});
  const old = run();
  assert.equal(old.status, 1, old.stderr);
  assert.match(old.stderr, /required input missing in this change/);
  write('ship-check.code.json', report.replace('discarded":0','discarded":1'));
  const fresh = run();
  assert.equal(fresh.status, 0, fresh.stderr);
});
