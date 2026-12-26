import fs from 'node:fs';
import { join, posix } from 'node:path';

// Ignore project paths in examples. Explicit SKILL_DIR commands are checked separately.
function prose(text) {
  return text.replace(/\r\n/g, '\n')
    .replace(/^ {0,3}(\x60{3,}|~{3,})[^\n]*\n[\s\S]*?^ {0,3}\1\s*$/gm, '')
    .replace(/\x60[^\x60\n]+\x60/g, '');
}

function anchors(text) {
  const ids = new Set();
  for (const [, title] of text.matchAll(/^#{1,6}\s+(.+)$/gm)) {
    const slug = title.trim().toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, '').replaceAll(' ', '-');
    let id = slug;
    for (let n = 1; ids.has(id); n++) id = slug + '-' + n;
    ids.add(id);
  }
  return ids;
}

export function checkLinks(root, documents, bundle) {
  const issues = [];
  const read = file => fs.readFileSync(join(root, file), 'utf8');
  const cache = new Map();
  for (const file of documents) {
    const text = read(file);
    if (bundle) {
      const aliases = new Set();
      for (const line of text.split(/\r?\n/)) {
        if (/^ {0,3}(?:\x60{3,}|~{3,})/.test(line)) aliases.clear();
        const assignment = line.match(/^\s*\$(\w+)\s*=\s*(.*)$/);
        if (assignment) {
          const variable = assignment[1].toLowerCase();
          if (/^(['"])\{SKILL_DIR\}\1\s*$/.test(assignment[2])) aliases.add(variable);
          else aliases.delete(variable);
        }
        for (const [, variable, script] of line.matchAll(/(?:\{SKILL_DIR\}|\$(\w+))\/([\w./-]+\.(?:m?js|ps1))\b/g)) {
          if (variable && variable !== 'SKILL_DIR' && !aliases.has(variable.toLowerCase())) continue;
          if (!bundle.has(script)) issues.push(file + ' → ' + script + ' outside the publish bundle');
        }
      }
    }
    for (const [, href] of prose(text).matchAll(/\]\(([^\s()]+)(?:\s+"[^"]*")?\)/g)) {
      if (/^(?:[a-z][\w+.-]*:|\/\/)/i.test(href)) continue;
      let target, fragment;
      try {
        const [url, hash = ''] = href.split('#');
        target = decodeURIComponent(url.split('?')[0]);
        fragment = decodeURIComponent(hash);
      } catch {
        issues.push(file + ' invalid URL ' + href);
        continue;
      }
      const resource = target ? posix.join(posix.dirname(file), target).replace(/\/$/, '') : file;
      const label = file + ' → ' + href;
      if (/^(?:\.\.(?:\/|$)|\/)/.test(resource) || /[\\:\0]/.test(resource) || target.startsWith('/')) {
        issues.push(label + (bundle ? ' outside the publish bundle' : ' outside the repository'));
      } else if (bundle ? !bundle.has(resource) && ![...bundle].some(p => p.startsWith(resource + '/'))
                        : !fs.existsSync(join(root, resource))) {
        issues.push(label + (bundle ? ' outside the publish bundle' : ' missing target'));
      } else if (fragment && resource.endsWith('.md')) {
        if (!cache.has(resource)) cache.set(resource, anchors(read(resource)));
        if (!cache.get(resource).has(fragment)) issues.push(label + ' missing heading');
      }
    }
  }
  return issues;
}

export function checkRepository(root) {
  const issues = [];
  const docs = [];
  const skills = fs.readdirSync(join(root, 'skills'), {withFileTypes: true})
    .filter(d => d.isDirectory()).map(d => d.name).sort();
  for (const file of ['README.md', 'README.zh.md']) {
    if (!fs.existsSync(join(root, file))) {
      issues.push(file + ' missing');
      continue;
    }
    docs.push(file);
    const text = prose(fs.readFileSync(join(root, file), 'utf8'));
    const names = [...text.matchAll(/^\|\s*\[([^\]]+)\]\(skills\/([^/]+)\/(?:SKILL\.md)?\)/gm)]
      .map(([, name, dir]) => {
        if (name !== dir) issues.push(file + ' mismatched entry ' + name);
        return dir;
      }).sort();
    if (names.join() !== skills.join()) issues.push(file + ' expected one entry per skill: ' + skills.join(', '));
  }
  const folder = join(root, 'docs');
  if (fs.existsSync(folder)) {
    for (const file of fs.readdirSync(folder, {recursive: true}))
      if (file.endsWith('.md')) docs.push('docs/' + file.replaceAll('\\', '/'));
  }
  return issues.concat(checkLinks(root, docs));
}
