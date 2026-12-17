import { readFileSync, realpathSync } from 'node:fs';

const files = process.argv.slice(2);
if (files.length < 2) {
  console.error('Usage: node check-locales.mjs original.md translation.md [...]');
  process.exitCode = 2;
}

// Compare explicit, language-independent identifiers. Leave translated prose to review.
const sources = new Set();
let original;
for (const file of files) {
  try {
    const source = realpathSync(file);
    if (sources.has(source)) throw new Error('supply a distinct file for each locale');
    sources.add(source);
    const text = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(file));
    if (!text.trim()) throw new Error('supply nonempty Markdown');
    const ids = new Set();
    for (const [, version] of text.matchAll(/(?<![\w.])[vV]?(\d+\.\d+\.\d+(?:-[\w.-]*[\w])?(?:\+[\w.-]*[\w])?)(?!\w)/g))
      ids.add(version);
    for (const [handle] of text.matchAll(/(?<![\w.+-])@[a-z\d]+(?:-[a-z\d]+)*(?![\w-])/gi))
      ids.add(handle.toLowerCase());
    original ??= ids;
    for (const id of new Set([...original, ...ids])) {
      if (ids.has(id) === original.has(id)) continue;
      console.error(file, ids.has(id) ? 'extra' : 'missing', id, '— reconcile with', files[0]);
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(file, error.message);
    process.exitCode = 1;
  }
}
