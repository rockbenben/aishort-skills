import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';

const icon = {kind: 'icon', id: '刷新', name: '刷新', hover: '刷新列表', focus: '刷新列表', overTooltip: true, afterEscape: false};
const command = {kind: 'command', id: 'delete', menu: false, button: false, shortcut: false};

function run(t, data, status) {
  const dir = mkdtempSync(join(tmpdir(), 'control observations '));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const file = join(dir, 'controls.json');
  writeFileSync(file, '\uFEFF' + JSON.stringify(data));
  const result = spawnSync(process.execPath, ['skills/desktop-app-style/check-controls.mjs', file], {encoding: 'utf8'});
  assert.equal(result.status, status, result.error?.message || result.stderr);
  return result.stderr;
}

test('desktop controls accept named icons and consistently enabled or disabled commands', t => {
  run(t, [icon, command, {...command, id: 'save', menu: true, button: true, shortcut: true}], 0);
});

test('desktop controls report each failing interaction with the control id', t => {
  const output = run(t, [
    {...icon, name: ' ', hover: '', focus: '', overTooltip: false, afterEscape: true},
    {...command, shortcut: true},
    {...command, id: 'save', button: true},
  ], 1);
  for (const reason of ['accessible name', 'hover', 'keyboard focus', 'pointer', 'Escape'])
    assert.match(output, new RegExp('刷新 .*' + reason));
  assert.match(output, /delete .*shortcut=true/);
  assert.match(output, /save .*button=true/);
});

test('desktop controls reject missing observations and invalid field types', t => {
  for (const data of [[], [null], [{...icon, id: ''}], [{...icon, focus: undefined}], [{...command, menu: 'false'}]])
    run(t, data, 2);
});
