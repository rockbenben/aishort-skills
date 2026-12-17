import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
