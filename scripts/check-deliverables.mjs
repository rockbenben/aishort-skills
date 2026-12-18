import { existsSync, globSync, lstatSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { checkTool, checkSubmission, reportMode } from './check-submission.mjs';

export async function checkDeliverables(root, changed) {
  const issues = [], notices = [];
  const counts = {cards: 0, contrast: 0, controls: 0, 'release-notes': 0, 'ship-check': 0, 'md-web': 0};
  const current = {...counts};
  function record(kind, files, count = 1) {
    counts[kind] += count;
    if (!changed || files.some(file => changed.has(file))) current[kind] += count;
  }
  const groups = new Map();
  function group(key, file, required) {
    if (!groups.has(key)) groups.set(key, {files: [], required});
    groups.get(key).files.push(file);
  }

  const paths = globSync(['**/*.md', '**/*.json', 'assets/**/*', 'deliverables/**/*'], {
    cwd: root, exclude: ['**/node_modules/**', '**/.*/**'],
  });
  for (const local of new Set(paths)) {
    const file = local.replaceAll('\\', '/');
    const path = join(root, file);
    const name = basename(file);
    const reserved = file.startsWith('deliverables/');
    const [, kind, category] = reserved ? file.split('/') : [];
    try {
      const stat = lstatSync(path);
      if (stat.isDirectory()) continue;
      if (file.startsWith('assets/') && /\.(png|jpe?g|webp)$/i.test(name)) {
        const cards = await import('../skills/html-shot/lib.mjs');
        if (cards.isCard(name)) {
          if (!stat.isFile()) throw Error('use a regular card file');
          cards.checkCard(path, stat.size, true);
          record('cards', [file]);
          if (!existsSync(path.replace(/\.[^.]+$/, '.html')))
            notices.push(file + ' has no matching HTML source for browser contrast');
        }
        continue;
      }
      const read = () => {
        if (!stat.isFile()) throw Error('use a regular deliverable file');
        return readFileSync(path, 'utf8');
      };
      const notes = name.match(/^(changelog|release[-_]notes)(?:[._-]([a-z]{2,3}(?:[-_][a-z]{2,4})?))?\.md$/i);
      const report = name.match(/^ship-check(?:[.-](code|ux|product))?\.json$/i);
      if (/^deliverables\/release-notes\/[^/]+\/[^/]+\.md$/.test(file)) {
        if (!stat.isFile()) throw Error('use a regular draft file');
        group(dirname(file), file, true);
      } else if (!reserved && notes) {
        if (!stat.isFile()) throw Error('use a regular draft file');
        group(dirname(file) + '/' + notes[1].toLowerCase(), file, false);
      } else if (!reserved && /(?:^|\/)(?:releases|release-notes)\/(?:[^/]+\/)?[a-z]{2}(?:[-_][a-z]{2,4})?\.md$/i.test(file)) {
        if (!stat.isFile()) throw Error('use a regular draft file');
        group(dirname(file), file, false);
      } else if (!reserved && /^ship-check(?:[.-]code)?\.md$/i.test(name)) {
        const result = checkSubmission(read());
        if (!result['ship-check']) throw Error('missing ship-check report or code audit summary');
        record('ship-check', [file], result['ship-check']);
      } else if ((kind === 'contrast' && file.endsWith('.json')) || (!reserved && /^contrast(?:-report)?\.json$/i.test(name))) {
        const samples = JSON.parse(read());
        if (!Array.isArray(samples) || !samples.length) throw Error('supply at least one measured color pair');
        for (const [i, sample] of samples.entries()) {
          const args = [sample?.role, sample?.foreground, sample?.background];
          if (!args.every(value => typeof value === 'string')) throw Error('sample ' + i + ' needs role, foreground and background');
          try { checkTool('desktop-app-style/contrast.mjs', ...args); }
          catch (error) { issues.push(file + '[' + i + '] ' + error.message); }
          record('contrast', [file]);
        }
      } else if ((kind === 'controls' && file.endsWith('.json')) || (!reserved && /^desktop-controls\.json$/i.test(name))) {
        if (!stat.isFile()) throw Error('use a regular controls report');
        checkTool('desktop-app-style/check-controls.mjs', path);
        record('controls', [file]);
      } else if ((kind === 'ship-check' && file.endsWith('.json')) || (!reserved && report)) {
        const mode = reportMode(JSON.parse(read()), category ?? report?.[1]?.toLowerCase());
        checkTool('ship-check/check-report.mjs', mode, path);
        record('ship-check', [file]);
      } else if ((kind === 'md-web' && file.endsWith('.md')) || (!reserved && /\.md-web\.md$/i.test(name))) {
        if (!stat.isFile()) throw Error('use a regular Markdown file');
        checkTool('md-web/check-markdown.mjs', path);
        record('md-web', [file]);
      } else if (reserved) throw Error('unknown deliverable layout; see docs/skill-rule-coverage.md');
    } catch (error) { issues.push(file + ' ' + error.message); }
  }
  for (const [key, {files, required}] of groups) {
    try {
      if (files.length >= 2) {
        checkTool('release-notes/check-locales.mjs', ...files.sort().map(file => join(root, file)));
        record('release-notes', files);
      } else {
        if (required) throw Error('supply at least two localized drafts');
        const text = readFileSync(join(root, files[0]), 'utf8');
        if (!text.trim()) throw Error('empty release notes');
        const result = checkSubmission(text);
        if (result['release-notes']) record('release-notes', files, result['release-notes']);
        else notices.push(files[0] + ' has no locale pair to compare');
      }
    } catch (error) { issues.push(key + ' ' + error.message); }
  }
  return {counts, current, notices, issues};
}
