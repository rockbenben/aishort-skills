import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

export function checkTool(tool, ...args) {
  const result = spawnSync(process.execPath, [join(import.meta.dirname, '../skills', tool), ...args],
    {encoding: 'utf8', timeout: 15000});
  if (result.status !== 0)
    throw Error(result.error?.message || result.stderr?.trim() || tool + ' failed');
}

export function reportMode(report, explicit) {
  const mode = explicit ?? report?.mode ?? (report?.walkthrough ? 'ux' : report?.counts ? 'product' : 'code');
  if (!['code','ux','product'].includes(mode) || (report?.mode !== undefined && report.mode !== mode))
    throw Error('ship-check mode must match code, ux or product');
  return mode;
}

// Only compare peer language sections. A heading or JSON example inside a fence is not a section.
export function checkSubmission(body) {
  const groups = new Map();
  const parents = [];
  let headingId = 0;
  let findings = [];
  const reports = [];
  let fence, section, expectsReport = false;
  for (const line of body.split(/\r?\n/)) {
    if (fence) {
      if (fence.close.test(line)) {
        if (fence.mode !== undefined || fence.json) {
          let data;
          try { data = JSON.parse(fence.lines.join('\n')); }
          catch { if (fence.mode !== undefined) throw Error('invalid ship-check JSON'); }
          if (fence.mode !== undefined || (data && typeof data === 'object' && 'confirmed' in data && 'items' in data))
            reports.push({data, mode: reportMode(data, fence.mode || undefined)});
        }
        fence = undefined;
      } else fence.lines.push(line);
      continue;
    }
    const block = line.match(/^ {0,3}(\x60{3,}|~{3,})\s*(.*?)\s*$/);
    if (block) {
      const mode = block[2].match(/^ship-check(?:[ :]+(\S+))?$/i);
      fence = {close: new RegExp('^ {0,3}' + block[1][0] + '{' + block[1].length + ',}\\s*$'),
        json: /^json$/i.test(block[2]), mode: mode ? (mode[1] ?? '') : undefined, lines: []};
      continue;
    }
    const heading = line.match(/^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      const level = heading[1].length;
      parents.length = level;
      const parent = parents.filter(Boolean).at(-1) ?? 0;
      parents[level] = ++headingId;
      if (section && level <= section.level) section = undefined;
      if (/^(ship[- ]check|发版前体检)$/i.test(heading[2])) expectsReport = true;
      if (/^(English|中文|简体中文|繁體中文|日本語|한국어|Français|Deutsch|Español|en|zh|ja|ko|fr|de|es)(?:[-_](?:US|GB|CN|TW|Hans|Hant))?$/i.test(heading[2])) {
        section = {level, lines: []};
        const key = parent + '/' + level;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(section);
        continue;
      }
    }
    section?.lines.push(line);
    // The code-audit skill already emits one finding per line and a round summary.
    const plain = line.replace(/[*_\x60]{2}|\x60/g, '').replace(/^\s*[-+*]\s+/, '').trim();
    if (/^.+:\d+\s*·/.test(plain)) {
      const [location, input, effect, ...fix] = plain.split(/\s*·\s*/);
      findings.push({location, input, effect, fix: fix.join(' · ')});
    }
    const summary = plain.match(/本轮新确认\s*(\d+)\s*[、,，]\s*证伪丢弃\s*(\d+)\s*[、,，]\s*累计\s*(\d+)/);
    if (summary) {
      const [, confirmed, discarded, cumulative] = summary.map(Number);
      if (cumulative < confirmed) throw Error('cumulative must include this round');
      reports.push({mode: 'code', data: {items: findings, confirmed, discarded}});
      findings = [];
    }
  }
  if (fence?.mode !== undefined) throw Error('unclosed ship-check report');
  if (expectsReport && !reports.length) throw Error('Ship check heading requires a structured report');
  const counts = {'ship-check': 0, 'release-notes': 0};
  if (findings.length && (expectsReport || reports.length)) throw Error('missing code audit round summary');
  const pairs = [...groups.values()].filter(sections => sections.length >= 2);
  if (!reports.length && !pairs.length) return counts;
  const dir = mkdtempSync(join(tmpdir(), 'submission-'));
  function save(name, value) {
    const file = join(dir, name);
    writeFileSync(file, value);
    return file;
  }
  try {
    for (const {data, mode} of reports) {
      checkTool('ship-check/check-report.mjs', mode, save('report.json', JSON.stringify(data)));
      counts['ship-check']++;
    }
    for (const sections of pairs) {
      checkTool('release-notes/check-locales.mjs', ...sections.map((s, i) => save('section-' + (i + 1) + '.md', s.lines.join('\n'))));
      counts['release-notes']++;
    }
    return counts;
  } finally { rmSync(dir, {recursive: true, force: true}); }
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
