import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { classify, clawhubEntry, parseArgs, publishSkill, readVersion } from './publish-skill.mjs';

const root = path.resolve(import.meta.dirname, '..');
const script = path.join(root, 'scripts/publish-skill.mjs');
// The exact sentence the registry returns today, as reported by the failing job.
const duplicate = 'Publish (files 4/4): HTTP 400: Version 1.0.0 already exists. Increment the version number and try again.';

test('publishing a version the registry already carries is a skip, not a failure', () => {
  assert.equal(classify(0, 'Published ship-check@1.2.3', '1.2.3'), 'published');
  for (const version of ['1.0.0-beta.1', '1.0.0+build', undefined])
    assert.equal(classify(1, duplicate, version), 'failed');
  assert.equal(classify(1, duplicate, '1.0.0'), 'skipped');
  assert.equal(classify(1, 'Error: Version v1.0.0 already exists', '1.0.0'), 'skipped');
  // The CLI may colour the version; that must not turn a skip back into a failure.
  assert.equal(classify(1, 'HTTP 400: Version \u001b[36m1.0.0\u001b[0m already exists', '1.0.0'), 'skipped');
});

test('every other publish error still fails the job', () => {
  // A rejected token, a server error and a broken upload all reproduce this same red job,
  // and a green skip must not swallow them.
  for (const output of ['Error: Forbidden',
    'Error: Publish (files 2/4): HTTP 500: Internal error',
    'Error: connect ECONNREFUSED 104.21.0.1:443',
    'npm error code E401\nnpm error Unable to authenticate'])
    assert.equal(classify(1, output, '1.0.0'), 'failed', output);
});

test('an already-exists sentence about another version does not skip this one', () => {
  assert.equal(classify(1, duplicate, '1.0.1'), 'failed');
  assert.equal(classify(1, 'Skill already exists, choose another slug', '1.0.0'), 'failed');
  // A slug clash must stay red: the fix there is a rename, not a silent skip.
  assert.equal(classify(1, 'Error: skill ship-check already exists', '1.0.0'), 'failed');
});

test('publishSkill reports the skip and keeps the exit code at zero', async () => {
  const notices = [];
  const result = await publishSkill({
    directory: 'skills/ship-check',
    version: '1.0.0',
    run: async () => ({ code: 1, output: duplicate }),
    log: (line) => notices.push(line),
  });
  assert.deepEqual(result, { outcome: 'skipped', code: 1 });
  assert.equal(notices.length, 1);
  assert.match(notices[0], /^::notice title=Already published::skills\/ship-check 1\.0\.0 /);
});

test('publishSkill passes a real failure through untouched', async () => {
  const notices = [];
  const result = await publishSkill({
    directory: 'skills/md-web',
    version: '1.3.12',
    run: async (directory, version) => {
      assert.equal(directory, 'skills/md-web');
      assert.equal(version, '1.3.12');
      return { code: 1, output: 'Error: Forbidden' };
    },
    log: (line) => notices.push(line),
  });
  assert.equal(result.outcome, 'failed');
  assert.deepEqual(notices, []);
});

test('the published version is the one the validator read from SKILL.md', () => {
  assert.match(readVersion(path.join(root, 'skills/ship-check')), /^\d+\.\d+\.\d+/);
  assert.deepEqual(parseArgs(['skills/ship-check']), { directory: 'skills/ship-check' });
  // npm owns --version, so a forwarded flag would reach npm instead of this script.
  assert.throws(() => parseArgs(['skills/ship-check', '--version', '1.0.0']), /unknown option --version/);
  assert.throws(() => parseArgs([]), /usage/);
});

test('the wrapper refuses to publish a directory without a readable SKILL.md', () => {
  assert.ok(existsSync(clawhubEntry()), 'clawhub must be installed by npm ci');
  const temporary = mkdtempSync(path.join(os.tmpdir(), 'publish-skill-'));
  try {
    const missing = spawnSync(process.execPath, [script, path.join(temporary, 'not-a-skill')], { encoding: 'utf8' });
    assert.equal(missing.status, 2);
    assert.match(missing.stderr, /ENOENT|SKILL\.md/);
    const empty = spawnSync(process.execPath, [script], { encoding: 'utf8' });
    assert.equal(empty.status, 2);
    assert.match(empty.stderr, /usage: publish-skill\.mjs/);
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
});
