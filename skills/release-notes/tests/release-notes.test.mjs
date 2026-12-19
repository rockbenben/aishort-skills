import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';

const locales = fileURLToPath(new URL('../check-locales.mjs', import.meta.url));
const release = fileURLToPath(new URL('../check-release.mjs', import.meta.url));

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'release-notes-test-'));
  t.after(() => rmSync(cwd, {force: true, recursive: true}));
  const write = (file, text) => writeFileSync(join(cwd, file), text);
  const run = (script, ...args) => spawnSync(process.execPath, [script, ...args],
    {cwd, encoding: 'utf8', timeout: 5000});
  const git = (...args) => execFileSync('git', args, {cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']}).trim();
  return {cwd, write, run, git};
}

test('locale comparisons retain the positional file interface and compare real drafts', t => {
  const {write, run} = fixture(t);
  write('en.md', '## v1.2.3-beta.1+build.7\nThanks @New-Author and @new-author.\n');
  for (const [body, status, message] of [
    ['## 1.2.3-beta.1+build.7\r\n感谢 @new-author。', 0],
    ['## 1.2.3-beta.2+build.7\n感谢 @other。', 1, /missing 1\.2\.3-beta\.1[\s\S]*missing @new-author[\s\S]*extra 1\.2\.3-beta\.2[\s\S]*extra @other/],
    [' \n', 1, /nonempty Markdown/],
    [Buffer.from([0xff]), 1, /UTF-8/i],
  ]) {
    write('zh.md', body);
    const result = run(locales, 'en.md', 'zh.md');
    assert.equal(result.status, status, result.stderr);
    if (message) assert.match(result.stderr, message);
  }
  assert.match(run(locales, 'en.md', './en.md').stderr, /distinct file/);
  write('en.md', 'v4.0.0..v4.0.1');
  write('zh.md', 'v4.0.0..v4.0.2');
  assert.equal(run(locales, 'en.md', 'zh.md').status, 1);
  write('en.md', 'v4.0.0-rc.1...v4.0.0');
  write('zh.md', 'v4.0.0-rc.1 → v4.0.0');
  assert.equal(run(locales, 'en.md', 'zh.md').status, 0);
});

test('single-file checks compare peer locales within their release and skip fenced examples', t => {
  const {write, run} = fixture(t);
  const body = [
    '# Current', '## English', 'v1.2.3 @A', '### Changes', 'Fixed v1.2.2.',
    '~~~md', '## Français', '@example v9.9.9', '~~~', '## 中文', 'v1.2.3 @a，修复 v1.2.2。',
    '# Previous', '## English', 'v1.2.2 @B', '## 中文', 'v1.2.2 @b',
  ].join('\n');
  for (const [text, status, message] of [
    [body, 0],
    [body.replace('v1.2.2 @b', 'v1.2.2 @c'), 1, /missing @b/],
    [body.replace('## 中文\nv1.2.2 @b', '## en\nv1.2.2 @b'), 1, /distinct peer/],
    ['# Current\n## English\n1.2.3\n# Previous\n## 中文\n1.2.2', 1, /peer language headings/],
    ['## English\n1.2.3\n## 中文\n', 1, /nonempty Markdown/],
  ]) {
    write('release.md', text);
    const result = run(locales, '--sections', 'release.md');
    assert.equal(result.status, status, result.stderr);
    if (message) assert.match(result.stderr, message);
  }
});

test('release check reads the tagged revision, explicit baseline, current draft and actual asset bytes', t => {
  const {cwd, write, run, git} = fixture(t);
  git('init', '-q');
  git('config', 'user.name', 'Release Test');
  git('config', 'user.email', 'release-test@example.test');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'tag.gpgSign', 'false');
  const commit = subject => {
    git('add', 'app.txt');
    git('commit', '-qm', subject);
    return git('rev-parse', 'HEAD');
  };
  write('app.txt', 'initial');
  const base = commit('First public version');
  git('tag', 'v1.0.0');
  write('app.txt', 'new user flow');
  const target = commit('Improve entry');
  git('tag', '-a', 'v1.1.0', '-m', 'Second version');
  write('app.txt', 'untagged');
  const future = commit('Future version');
  write('release.md', '## English\nv1.1.0 @Author\n## 中文\nv1.1.0 @author\n');
  mkdirSync(join(cwd, 'final assets'));
  write('final assets/Setup.bin', 'abc');
  const result = run(release, '--base', 'v1.0.0', '--target', 'v1.1.0', '--assets', 'final assets', 'release.md');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^PASS:/);
  const data = JSON.parse(result.stdout.slice(result.stdout.indexOf('\n') + 1));
  assert.equal(data.target, target);
  assert.equal(data.base, base);
  assert.deepEqual(data.commits.map(line => line.split(' ').slice(1).join(' ')), ['Improve entry']);
  assert.deepEqual(data.changedPaths, ['M\tapp.txt']);
  assert.deepEqual(data.assets, [{
    name: 'Setup.bin', bytes: 3, sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  }]);

  for (const [args, message] of [
    [['--target', future, 'release.md'], /not a valid ref|refs\/tags/],
    [['--base', future, '--target', 'v1.1.0', 'release.md'], /base must be an ancestor/],
    [['--base', 'v1.1.0', '--target', 'v1.1.0', 'release.md'], /same commit/],
    [['--target', 'v1.0.0', 'release.md'], /missing target version 1\.0\.0/],
    [['--target', 'v1.1.0', '--assets', '.', 'release.md'], null],
  ]) {
    const result = run(release, ...args);
    assert.equal(result.status, message ? 1 : 0, result.stderr);
    if (message) assert.match(result.stderr, message);
  }
  write('final assets/Setup.bin', '');
  const empty = run(release, '--target', 'v1.1.0', '--assets', 'final assets', 'release.md');
  assert.equal(empty.status, 1, empty.stderr);
  assert.match(empty.stderr, /empty or changed release asset/);
  git('tag', 'v1.0.0-rc-', base);
  write('release.md', 'Preview v1.0.0-rc-.');
  assert.equal(run(release, '--target', 'v1.0.0-rc-', 'release.md').status, 0);
  for (const other of ['1.0.0.12', 'v1.0.0-rc.1', 'v1.0.0+build.3']) {
    write('release.md', 'Version ' + other);
    const mismatch = run(release, '--target', 'v1.0.0', 'release.md');
    assert.equal(mismatch.status, 1, other);
    assert.match(mismatch.stderr, /missing target version/);
  }
  write('release.md', 'First release v1.0.0.');
  const first = run(release, '--target', 'v1.0.0', 'release.md');
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /First public version/);
  assert.doesNotMatch(first.stdout, /Improve entry|Future version/);
});
