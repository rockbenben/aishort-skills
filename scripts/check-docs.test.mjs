import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkLinks, checkRepository } from './check-docs.mjs';

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'docs-check-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  fs.mkdirSync(path.join(root, 'skills/sample'), {recursive: true});
  return root;
}

test('both indexes must list each installed skill once under its actual name', t => {
  const root = fixture(t);
  const row = '| [sample](skills/sample/) | description |\n';
  fs.writeFileSync(path.join(root, 'README.md'), row);
  const zh = path.join(root, 'README.zh.md');
  for (const bad of ['', row + row, row.replace('[sample]', '[other]'), row + '[broken](missing.md)']) {
    fs.writeFileSync(zh, bad);
    assert.ok(checkRepository(root).some(issue => issue.includes('README.zh.md')));
  }
  fs.writeFileSync(zh, row);
  assert.deepEqual(checkRepository(root), []);
});

test('same-page and cross-page anchors resolve only in shipped files', t => {
  const root = fixture(t);
  const bundle = new Set(['guide.md', 'other.md']);
  fs.writeFileSync(path.join(root, 'other.md'), '# One\n# One\n');
  const check = link => {
    fs.writeFileSync(path.join(root, 'guide.md'), '# 标题\n~~~md\n[x](missing)\n~~~\n[x](' + link + ')');
    return checkLinks(root, ['guide.md'], bundle);
  };
  for (const link of ['#%E6%A0%87%E9%A2%98', 'other.md#one-1', 'https://example.org']) assert.deepEqual(check(link), []);
  for (const link of ['#gone', 'other.md#one-2', '../other.md', 'other.md#%XX', 'removed.md'])
    assert.equal(check(link).length, 1, link);
});

test('commands resolve explicit skill scripts from the bundle root and ignore project paths', t => {
  const root = fixture(t);
  const guide = 'skills/sample/guide.md';
  fs.writeFileSync(path.join(root, guide), [
    '`node "$SKILL_DIR/render.mjs" input.html`',
    '```powershell',
    'pwsh -File "{SKILL_DIR}/scripts/check.ps1" project.ps1',
    'node ./build.js',
    '```',
  ].join('\n'));
  const bundle = new Set([guide]);
  assert.equal(checkLinks(root, [guide], bundle).length, 2);
  bundle.add('render.mjs');
  bundle.add('scripts/check.ps1');
  assert.deepEqual(checkLinks(root, [guide], bundle), []);
});

test('PowerShell paths respect quoting, comments and Windows separators', t => {
  const root = fixture(t);
  const file = 'guide.md';
  fs.writeFileSync(path.join(root,file), [
    '~~~powershell',
    '$dir = "{SKILL_DIR}" # comment',
    'pwsh "$dir/scripts/first.ps1" # "$dir/ignored.ps1"',
    '& "$DIR\\scripts\\second.ps1"',
    '# & "$dir/scripts/disabled.ps1"',
    "& '$dir/literal.ps1'",
    '$dir = "{SKILL_DIR}"',
    '# node "$dir/disabled.mjs"',
    'node "$dir\\scripts\\run.mjs"',
    '$dir = "project"',
    'node "$dir/local.mjs"',
    '~~~',
  ].join('\n'));
  const expected = ['scripts/first.ps1','scripts/second.ps1','scripts/run.mjs'];
  assert.deepEqual(checkLinks(root,[file],new Set()).map(s=>s.split(' ')[2]),expected);
  assert.deepEqual(checkLinks(root,[file],new Set(expected)),[]);
});

test('PowerShell statements, braces and block comments stay scoped to their language', t => {
  const root = fixture(t);
  const file = 'guide.md';
  fs.writeFileSync(path.join(root,file), [
    '~~~powershell',
    '$dir = "{SKILL_DIR}"; & "$dir/scripts/one.ps1"',
    '<# ignored',
    '& "$dir/bad.ps1"',
    '$dir = "./local"',
    '#> & "${DIR}\\scripts\\two.ps1"',
    'echo "<#; #>"; <# temporarily disabled #> node "$dir/scripts/three.js"',
    '$dir = "local"; node "$dir/local.js"',
    'node "$skill_dir/scripts/four.mjs"',
    "node '${SKILL_DIR}/literal.js'",
    '~~~',
    '~~~bash',
    'skill_dir=./project',
    'node "$skill_dir/local.js"',
    'node "$SKILL_DIR/scripts/five.js"',
    '~~~',
  ].join('\n'));
  const expected = ['scripts/one.ps1','scripts/two.ps1','scripts/three.js','scripts/four.mjs','scripts/five.js'];
  assert.deepEqual(checkLinks(root,[file],new Set()).map(s=>s.split(' ')[2]),expected);
  assert.deepEqual(checkLinks(root,[file],new Set(expected)),[]);
});

test('generic fences infer PowerShell aliases and normalize relative bundle paths', t => {
  const root = fixture(t);
  const file = 'guide.md';
  for (const lang of ['shell','console','','powershell']) {
    fs.writeFileSync(path.join(root,file), [
      '~~~'+lang,
      '$dir = "{SKILL_DIR}"',
      '& "$dir/./scripts/ok.ps1"',
      '& "$dir\\scripts\\MISSING.PS1"',
      '& "$dir/scripts/../outside.js"',
      '& "$dir/../outside.js"',
      '~~~',
      '~~~bash','skill_dir=./local','node "$skill_dir/local.js"','~~~',
    ].join('\n'));
    const issues = checkLinks(root,[file],new Set([file,'scripts/ok.ps1','outside.js']));
    assert.deepEqual(issues.map(s=>s.split(' ')[2]),['scripts/MISSING.PS1','../outside.js'],lang);
  }
});

test('PowerShell skill aliases are scoped to their command block', t => {
  const root = fixture(t);
  const file = 'guide.md';
  const fence = '~'.repeat(3);
  fs.writeFileSync(path.join(root,file), [
    fence + 'powershell', '$dir = "{SKILL_DIR}"', 'pwsh "$dir/scripts/collect.ps1"', fence,
    fence + 'powershell', "$skill = '{SKILL_DIR}'", 'node "$skill/scripts/collect.mjs"', fence,
    fence + 'powershell', '$dir = "project"', 'pwsh "$dir/tools/run.ps1"', fence,
  ].join('\n'));
  const bundle = new Set([file]);
  assert.deepEqual(checkLinks(root,[file],bundle).map(s=>s.split(' ')[2]), ['scripts/collect.ps1','scripts/collect.mjs']);
  bundle.add('scripts/collect.ps1');
  bundle.add('scripts/collect.mjs');
  assert.deepEqual(checkLinks(root,[file],bundle), []);
});
