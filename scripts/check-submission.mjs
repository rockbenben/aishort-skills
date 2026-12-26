import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

export function checkTool(tool, ...args) {
  const result = spawnSync(process.execPath, [join(import.meta.dirname, '../skills', tool), ...args],
    {encoding: 'utf8', timeout: 15000});
  if (result.status !== 0)
    throw Error(result.error?.message || result.stderr?.trim() || tool + ' failed');
  return result.stdout;
}

const require = createRequire(import.meta.url);

export function reportMode(report, explicit) {
  return require('../skills/ship-check/check-report.mjs').reportMode(report, explicit);
}

export function checkSubmission(body) {
  const {reportsFromMarkdown} = require('../skills/ship-check/collect.mjs');
  const {checkLanguageSections} = require('../skills/release-notes/check-locales.mjs');
  return {'ship-check': reportsFromMarkdown(body).length, 'release-notes': checkLanguageSections(body)};
}

if (import.meta.main) {
  try {
    const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
    const item = event.pull_request ?? event.release;
    if (!item) throw Error('expected a pull request or release event');
    const body = item.body ?? '';
    if (event.release && !body.trim()) throw Error('Release description is empty');
    const counts = checkSubmission(body);
    for (const [kind, count] of Object.entries(counts)) {
      if (count) console.log(kind, count, 'checked in event body');
      else console.log('::notice::NO INPUT in event body for ' + kind);
    }
  } catch (error) {
    console.error('Submission check failed:', error.message.replace(/[\r\n]+/g, ' '));
    process.exitCode = 1;
  }
}
