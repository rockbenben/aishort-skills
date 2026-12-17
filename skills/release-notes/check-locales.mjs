import { readFileSync } from 'node:fs';

const files = process.argv.slice(2);
if (files.length < 2) {
  console.error('Usage: node check-locales.mjs original.md translation.md [...]');
  process.exitCode = 2;
}

// Compare explicit, language-independent identifiers. Leave translated prose to review.
let original;
for (const file of files) {
  try {
    const text = readFileSync(file, 'utf8');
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
