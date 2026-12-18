#!/usr/bin/env node
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createReadStream, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {parseArgs} from 'node:util';
import {checkFiles, checkLanguageSections, readDraft, versions} from './check-locales.mjs';

function git(...args) {
  try {
    return execFileSync('git', ['--no-pager', ...args], {encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']});
  } catch (error) {
    throw Error(error.stderr?.trim() || error.message);
  }
}

async function collectAssets(dir) {
  const entries = readdirSync(dir, {withFileTypes: true}).filter(entry => entry.isFile());
  if (!entries.length) throw Error(dir + ': no regular release assets');
  const assets = [];
  for (const {name} of entries.sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
    const path = join(dir, name);
    const sha256 = createHash('sha256');
    let bytes = 0;
    for await (const chunk of createReadStream(path)) {
      sha256.update(chunk);
      bytes += chunk.length;
    }
    if (!bytes || bytes !== statSync(path).size) throw Error(path + ': empty or changed release asset');
    assets.push({name, bytes, sha256: sha256.digest('hex')});
  }
  return assets;
}

try {
  const {values, positionals: files} = parseArgs({
    allowPositionals: true,
    options: {base: {type: 'string'}, target: {type: 'string'}, assets: {type: 'string'}},
  });
  if (!values.target || !files.length) {
    throw Error('Usage: node check-release.mjs --target tag [--base ref] [--assets directory] notes.md [locale.md ...]');
  }
  const targetRef = 'refs/tags/' + values.target;
  git('show-ref', '--verify', '--', targetRef);
  const target = git('rev-parse', '--verify', '--end-of-options', targetRef + '^{commit}').trim();
  const base = values.base === undefined
    ? undefined
    : git('rev-parse', '--verify', '--end-of-options', values.base + '^{commit}').trim();
  if (base) {
    try { git('merge-base', '--is-ancestor', base, target); }
    catch { throw Error('base must be an ancestor of the target tag'); }
    if (base === target) throw Error('base and target tag resolve to the same commit');
  }

  const version = values.target.match(/(?:^|[/@])v?(\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?)$/i)?.[1];
  for (const file of files) {
    const text = readDraft(file);
    if (version && !versions(text).has(version)) throw Error(file + ': missing target version ' + version);
    checkLanguageSections(text, file);
  }
  if (files.length > 1) checkFiles(files);

  const range = base ? base + '..' + target : target;
  const assets = values.assets === undefined ? undefined : await collectAssets(values.assets);
  const commits = git('log', '--format=%h %s', range, '--').trimEnd();
  const changedPaths = base
    ? git('diff', '--no-ext-diff', '--name-status', base, target, '--').trimEnd()
    : git('ls-tree', '-r', '--name-only', target).trimEnd();
  console.log('PASS: release drafts and local tag');
  console.log(JSON.stringify({tag: values.target, target, base: base ?? null,
    commits: commits ? commits.split('\n') : [], changedPaths: changedPaths ? changedPaths.split('\n') : [],
    assets: assets ?? null}, null, 2));
} catch (error) {
  console.error('ERROR: ' + error.message);
  process.exitCode = 1;
}
