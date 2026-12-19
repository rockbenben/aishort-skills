import {readFileSync, realpathSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const VERSION = /(?<![\w.])[vV]?(\d+\.\d+\.\d+(?:-[\w.-]*[\w-])?(?:\+[\w.-]*[\w-])?)(?!\w|\.\d)/g;
const HANDLE = /(?<![\w.+-])@[a-z\d]+(?:-[a-z\d]+)*(?![\w-])/gi;
const LANGUAGES = new Map(Object.entries({
  english: 'en', 中文: 'zh', 简体中文: 'zh-hans', 繁體中文: 'zh-hant', 繁体中文: 'zh-hant',
  日本語: 'ja', 한국어: 'ko', français: 'fr', deutsch: 'de', español: 'es', português: 'pt',
}));
const LOCALE = /^(en|zh|ja|ko|fr|de|es|pt)(?:[-_](?:[a-z]{2}|hans|hant))?$/i;

export function readDraft(file) {
  const text = new TextDecoder('utf-8', {fatal: true}).decode(readFileSync(file));
  if (!text.trim()) throw Error(file + ': supply nonempty Markdown');
  return text;
}

export function versions(text) {
  // Git ranges separate two versions, including tags with dotted prerelease suffixes.
  const separated = text.replace(/\.{2,}/g, ' ');
  return new Set([...separated.matchAll(VERSION)].map(([, version]) => version));
}

function identifiers({text, label}) {
  if (!text.trim()) throw Error(label + ': supply nonempty Markdown');
  return new Set([...versions(text), ...(text.match(HANDLE) ?? []).map(handle => handle.toLowerCase())]);
}

function checkGroup([original, ...translations]) {
  const source = identifiers(original);
  const issues = [];
  for (const draft of translations) {
    const ids = identifiers(draft);
    for (const id of new Set([...source, ...ids])) {
      if (ids.has(id) === source.has(id)) continue;
      issues.push(draft.label + (ids.has(id) ? ' extra ' : ' missing ') + id + ' compared with ' + original.label);
    }
  }
  if (issues.length) throw Error(issues.join('\n'));
}

export function checkFiles(files) {
  const sources = new Set();
  checkGroup(files.map(label => {
    const path = realpathSync(label);
    if (sources.has(path)) throw Error(label + ': supply a distinct file for each locale');
    sources.add(path);
    return {text: readDraft(path), label};
  }));
}

export function checkLanguageSections(markdown, label = 'Markdown') {
  const groups = new Map();
  const parents = [];
  let headingId = 0;
  let fence, section;
  for (const [index, line] of markdown.split(/\r?\n/).entries()) {
    if (fence) {
      if (fence.test(line)) fence = undefined;
      continue;
    }
    const block = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (block) {
      fence = new RegExp('^ {0,3}' + block[1][0] + '{' + block[1].length + ',}\\s*$');
      continue;
    }
    const heading = line.match(/^ {0,3}(#{1,6})[ \t]+(.+?)\s*$/);
    if (heading) {
      const level = heading[1].length;
      parents.length = level;
      const parent = parents.filter(Boolean).at(-1) ?? 0;
      parents[level] = ++headingId;
      if (section && level <= section.level) section = undefined;
      const title = heading[2].replace(/[ \t]+#+$/, '');
      const name = title.toLowerCase();
      const [, language, suffix] = name.match(/^(.*?)(?:[-_](us|gb|cn|tw|hans|hant))?$/);
      const alias = LANGUAGES.get(language);
      const locale = alias && (!suffix || !alias.includes('-'))
        ? alias + (suffix ? '-' + suffix : '')
        : (LOCALE.test(name) ? name.replace('_', '-') : undefined);
      if (locale) {
        section = {level, locale, lines: [], label: label + ':' + (index + 1) + ' (' + title + ')'};
        const key = parent + '/' + level;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(section);
        continue;
      }
    }
    section?.lines.push(line);
  }
  let count = 0;
  for (const sections of groups.values()) {
    if (sections.length < 2) continue;
    if (new Set(sections.map(item => item.locale)).size !== sections.length)
      throw Error(sections[0].label + ': supply distinct peer language headings');
    checkGroup(sections.map(item => ({label: item.label, text: item.lines.join('\n')})));
    count++;
  }
  return count;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.length < 2 || (args[0] === '--sections' && args.length !== 2)) {
    console.error('Usage: node check-locales.mjs original.md translation.md [...] | --sections notes.md');
    process.exitCode = 2;
  } else {
    try {
      if (args[0] === '--sections') {
        if (!checkLanguageSections(readDraft(args[1]), args[1]))
          throw Error(args[1] + ': supply at least two peer language headings');
      } else {
        checkFiles(args);
      }
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  }
}
