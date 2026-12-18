import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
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
  const result = spawnSync(process.execPath, [join(import.meta.dirname, '../check-controls.mjs'), file], {encoding: 'utf8'});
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

test('recorded interaction examples pass and observable regressions fail by scenario', t => {
  const guide = readFileSync(join(import.meta.dirname, '../references/checks.md'), 'utf8');
  const valid = JSON.parse(guide.split('```json')[1].split('```')[0]);
  run(t, valid, 0);
  const mutations = {
    selected: {targets: ['b']},
    unselected: {targets: ['a']},
    save: {whileComposing: 1, viaAuxiliaryButton: 1, whilePending: 2},
    rename: {initialWrites: 1, afterRead: {name: 'A'}, afterFailure: {name: 'A'}, reopened: {name: ''}},
    preview: {after: {image: 'new', error: 'old request failed', busy: false}},
    move: {moved: ['c','b','a'], afterFailure: ['c','a','b']},
    batch: {retried: ['a']},
    close: {afterEscape: 'body', focusable: true},
    restored: {title: [-900,-5,-200,38], primary: [-380,820,-260,999]},
  };
  const output = run(t, valid.map(s => ({...s, ...mutations[s.id]})), 1);
  for (const id of Object.keys(mutations)) assert.ok(output.includes('] ' + id + ' '), output);
  for (const reason of ['unintended', 'one submission', 'initialization', 'late read', 'failed save', 'merged',
    'relative selection', 'keyboard', 'failed reorder', 'focus did not return', 'hidden overlay', 'title', 'primary action'])
    assert.ok(output.includes(reason), output);
  for (const record of valid) {
    const field = Object.keys(record).find(k => !['kind', 'id'].includes(k));
    run(t, [{...record, [field]: null}], 2);
  }
});
