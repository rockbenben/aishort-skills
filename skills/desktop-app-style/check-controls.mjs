import {readFileSync} from 'node:fs';

const fields = new Map([
  ['icon', {name: 'string', hover: 'string', focus: 'string', overTooltip: 'boolean', afterEscape: 'boolean'}],
  ['command', {menu: 'boolean', button: 'boolean', shortcut: 'boolean'}],
]);

function check(samples) {
  if (!Array.isArray(samples) || !samples.length) throw Error('Expected a non-empty array of control observations');
  const issues = [];
  for (const [index, sample] of samples.entries()) {
    const schema = fields.get(sample?.kind);
    if (!schema) throw Error(`[${index}] kind must be icon or command`);
    if (typeof sample.id !== 'string' || !sample.id.trim()) throw Error(`[${index}] needs a non-empty id`);
    const label = `[${index}] ${sample.id}`;
    for (const [key, type] of Object.entries(schema)) {
      if (typeof sample[key] !== type) throw Error(`${label} ${key} must be a ${type}`);
    }
    if (sample.kind === 'icon') {
      if (!sample.name.trim()) issues.push(`${label} missing accessible name`);
      if (!sample.hover.trim()) issues.push(`${label} missing tooltip on hover`);
      if (!sample.focus.trim()) issues.push(`${label} missing tooltip on keyboard focus`);
      if (!sample.overTooltip) issues.push(`${label} tooltip disappears when the pointer enters it`);
      if (sample.afterEscape) issues.push(`${label} tooltip remains visible after Escape`);
    } else if (sample.menu !== sample.button || sample.menu !== sample.shortcut) {
      issues.push(`${label} inconsistent availability: menu=${sample.menu} button=${sample.button} shortcut=${sample.shortcut}`);
    }
  }
  return issues;
}

try {
  if (process.argv.length !== 3) throw Error('Usage: node check-controls.mjs <desktop-controls.json>');
  const samples = JSON.parse(readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, ''));
  const issues = check(samples);
  for (const issue of issues) console.error(issue);
  if (issues.length) process.exitCode = 1;
  else console.log(`Checked ${samples.length} control observations`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
