import { readFileSync } from 'node:fs';
import { createPublishHelpers } from './upload.js';

const [file] = process.argv.slice(2);
if (process.argv.length !== 3) {
  console.error('Usage: node check-markdown.mjs document.md');
  process.exitCode = 2;
} else {
  try {
    const { prepareMarkdown } = createPublishHelpers('.');
    const markdown = prepareMarkdown(readFileSync(file)).toString();
    let heading = false;
    let fence;
    function issue(line, message) {
      console.error(file + ':' + line, message);
      process.exitCode = 1;
    }
    for (const [index, raw] of markdown.split(/\r?\n/).entries()) {
      if (fence) {
        if (fence.test(raw)) fence = undefined;
        continue;
      }
      const block = raw.match(/^ {0,3}(\x60{3,}|~{3,})\s*(\S*)/);
      if (block) {
        fence = new RegExp('^ {0,3}' + block[1][0] + '{' + block[1].length + ',}\\s*$');
        if (/^(mermaid|math)$/i.test(block[2])) issue(index + 1, 'replace Mermaid/math with text or an image');
        continue;
      }
      const line = raw.replace(/\x60([^\x60]+)\x60/g, '');
      if (/^ {0,3}#{1,2}\s+\S/.test(raw)) heading = true;
      if (/^\s*\$\$/.test(line)) issue(index + 1, 'convert display math to text or an image');
      for (const [, src] of line.matchAll(/!\[[^\]]*\]\(\s*<?([^\s)>]*)/g)) {
        if (!/^https:\/\//i.test(src) || !URL.canParse(src)) issue(index + 1, 'use an absolute HTTPS image URL');
      }
    }
    if (!heading) issue(1, 'add a # or ## title for the viewer');
  } catch (error) {
    console.error(file, error.message);
    process.exitCode = 1;
  }
}
