import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const skills = resolve(import.meta.dirname, '../skills');

export async function checkDeliverables(root) {
  const issues = [];
  const releases = new Map();
  const counts = {cards: 0, contrast: 0, 'release-notes': 0, 'ship-check': 0, 'md-web': 0};
  function run(kind, file, tool, ...args) {
    const result = spawnSync(process.execPath, [join(skills, tool), ...args], {encoding: 'utf8', timeout: 15000});
    if (result.status !== 0)
      issues.push(file + ' ' + (result.error?.message || result.stderr.trim() || tool + ' failed'));
    counts[kind]++;
  }

  for (const dir of ['assets', 'deliverables']) {
    const base = join(root, dir);
    if (!existsSync(base)) continue;
    const cards = dir === 'assets' ? await import('../skills/html-shot/lib.mjs') : null;
    for (const entry of readdirSync(base, {recursive: true, withFileTypes: true})) {
      if (entry.isDirectory()) continue;
      const path = join(entry.parentPath, entry.name);
      const file = relative(root, path).replaceAll('\\', '/');
      try {
        if (dir === 'assets') {
          if (!cards.isCard(entry.name)) continue;
          if (!entry.isFile()) throw Error('use a regular card file');
          cards.checkCard(path, statSync(path).size, true);
          counts.cards++;
          continue;
        }
        if (!entry.isFile()) throw Error('use a regular deliverable file');
        const [, kind, group] = file.split('/');
        if (/^deliverables\/release-notes\/[^/]+\/[^/]+\.md$/.test(file)) {
          if (!releases.has(group)) releases.set(group, []);
          releases.get(group).push(path);
        } else if (kind === 'contrast' && file.endsWith('.json')) {
          const samples = JSON.parse(readFileSync(path, 'utf8'));
          if (!Array.isArray(samples) || !samples.length) throw Error('supply at least one measured color pair');
          for (const [i, sample] of samples.entries()) {
            const args = [sample?.role, sample?.foreground, sample?.background];
            if (!args.every(value => typeof value === 'string')) throw Error('sample ' + i + ' needs role, foreground and background');
            run(kind, file + '[' + i + ']', 'desktop-app-style/contrast.mjs', ...args);
          }
        } else if (kind === 'ship-check' && ['code','ux','product'].includes(group) && file.endsWith('.json')) {
          run(kind, file, 'ship-check/check-report.mjs', group, path);
        } else if (kind === 'md-web' && file.endsWith('.md')) {
          run(kind, file, 'md-web/check-markdown.mjs', path);
        } else {
          throw Error('unknown deliverable layout; see docs/skill-rule-coverage.md');
        }
      } catch (error) {
        issues.push(file + ' ' + error.message);
      }
    }
  }
  for (const [group, paths] of releases) {
    const file = 'deliverables/release-notes/' + group;
    if (paths.length < 2) issues.push(file + ' supply at least two localized drafts');
    else run('release-notes', file, 'release-notes/check-locales.mjs', ...paths.sort());
  }
  return {counts, issues};
}
