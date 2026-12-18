import {readFileSync} from 'node:fs';
import {isDeepStrictEqual as equal} from 'node:util';

const text = value => typeof value === 'string';
const key = value => text(value) && value.trim().length > 0;
const flag = value => typeof value === 'boolean';
const count = value => Number.isSafeInteger(value) && value >= 0;
const ids = value => Array.isArray(value) && value.every(key) && new Set(value).size === value.length;
const snapshot = value => value !== null && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length > 0;
const rect = value => Array.isArray(value) && value.length === 4 && value.every(Number.isFinite) &&
  value[0] < value[2] && value[1] < value[3];
const contains = ([l, t, r, b], [x, y, right, bottom]) => x >= l && y >= t && right <= r && bottom <= b;

const rules = new Map([
  ['icon', {
    fields: {name: text, hover: text, focus: text, overTooltip: flag, afterEscape: flag},
    check(s, fail) {
      if (!key(s.name)) fail('missing accessible name');
      if (!key(s.hover)) fail('missing tooltip on hover');
      if (!key(s.focus)) fail('missing tooltip on keyboard focus');
      if (!s.overTooltip) fail('tooltip disappears when the pointer enters it');
      if (s.afterEscape) fail('tooltip remains visible after Escape');
    },
  }],
  ['command', {
    fields: {menu: flag, button: flag, shortcut: flag},
    check(s, fail) {
      if (s.menu !== s.button || s.menu !== s.shortcut)
        fail(`inconsistent availability: menu=${s.menu} button=${s.button} shortcut=${s.shortcut}`);
    },
  }],
  ['contextMenu', {
    fields: {selected: ids, clicked: key, targets: ids},
    check(s, fail) {
      const expected = s.selected.includes(s.clicked) ? s.selected : [s.clicked];
      if (!equal(new Set(expected), new Set(s.targets))) fail('context command targeted the wrong selection');
    },
  }],
  ['submission', {
    fields: {whileComposing: count, viaAuxiliaryButton: count, whilePending: count},
    check(s, fail) {
      if (s.whileComposing || s.viaAuxiliaryButton) fail('unintended form submission');
      if (s.whilePending !== 1) fail('expected one submission across repeated activation');
    },
  }],
  ['settings', {
    fields: {initialWrites: count, edits: snapshot, afterRead: snapshot, afterFailure: snapshot, latest: snapshot, reopened: snapshot},
    check(s, fail) {
      if (s.initialWrites) fail('initialization or readback wrote settings');
      for (const field of Object.keys(s.edits)) {
        if (!equal(s.afterRead[field], s.edits[field])) fail(`late read overwrote ${field}`);
        if (!equal(s.afterFailure[field], s.edits[field])) fail(`failed save lost ${field}`);
      }
      if (!equal(s.reopened, {...s.latest, ...s.edits})) fail('reopened settings differ from merged values');
    },
  }],
  ['staleResult', {
    fields: {before: snapshot, after: snapshot},
    check(s, fail) {
      if (!equal(s.before, s.after)) fail('stale request changed current state');
    },
  }],
  ['reorder', {
    fields: {before: ids, selected: ids, moved: ids, keyboard: ids, afterFailure: ids, selectedAfterFailure: ids},
    check(s, fail) {
      const selected = new Set(s.selected);
      if (!selected.size || !s.selected.every(id => s.before.includes(id))) throw Error('select existing rows for reorder');
      if (!equal(new Set(s.before), new Set(s.moved)) || equal(s.before, s.moved)) fail('move must reorder the same rows');
      if (!equal(s.before.filter(id => selected.has(id)), s.moved.filter(id => selected.has(id)))) fail('relative selection order changed');
      if (!equal(s.keyboard, s.moved)) fail('keyboard and drag results differ');
      if (!equal(s.afterFailure, s.before) || !equal(new Set(s.selectedAfterFailure), selected)) fail('failed reorder lost order or selection');
    },
  }],
  ['retry', {
    fields: {failed: ids, retried: ids},
    check(s, fail) {
      const failed = new Set(s.failed);
      if (s.retried.some(id => !failed.has(id))) fail('retried an item without a confirmed failure');
    },
  }],
  ['overlay', {
    fields: {trigger: key, afterEscape: text, hitTestable: flag, focusable: flag},
    check(s, fail) {
      if (s.afterEscape !== s.trigger) fail('focus did not return to the trigger');
      if (s.hitTestable || s.focusable) fail('hidden overlay remains interactive');
    },
  }],
  ['window', {
    fields: {workArea: rect, title: rect, primary: rect},
    check(s, fail) {
      if (!contains(s.workArea, s.title)) fail('title outside work area');
      if (!contains(s.workArea, s.primary)) fail('primary action outside work area');
    },
  }],
]);

try {
  if (process.argv.length !== 3) throw Error('Usage: node check-controls.mjs <desktop-controls.json>');
  const samples = JSON.parse(readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, ''));
  if (!Array.isArray(samples) || !samples.length) throw Error('Expected a non-empty array of control observations');
  for (const [index, sample] of samples.entries()) {
    const rule = rules.get(sample?.kind);
    if (!rule) throw Error(`[${index}] unknown kind, expected one of ${[...rules.keys()].join(', ')}`);
    if (!key(sample.id)) throw Error(`[${index}] needs a non-empty id`);
    const label = `[${index}] ${sample.id}`;
    for (const [field, valid] of Object.entries(rule.fields)) {
      if (!valid(sample[field])) throw Error(`${label} missing or invalid ${field}`);
    }
    rule.check(sample, message => {
      console.error(label, message);
      process.exitCode = 1;
    });
  }
  if (!process.exitCode) console.log(`Checked ${samples.length} control observations`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
