#!/usr/bin/env node
import {readFileSync, realpathSync} from 'node:fs';

const PLACEHOLDER = /\{\{\s*[\w.-]+\s*\}\}|\$?\{[\w.-]+\}|%\d+\$[sdif]|(?<!\p{Nd})%[sdif]|%[sdif](?!\w)|<[A-Z][A-Z_\d]*>|%[A-Z_][A-Z_\d]*%/gu;
const NUMBER = /[+\-−]?\p{Nd}+(?:[.,]\p{Nd}+)*(?:[%％])?/gu;

function document(path) {
  const text = new TextDecoder('utf-8', {fatal: true}).decode(readFileSync(path));
  if (!text.trim()) throw Error('expected nonempty text');
  return text.replace(/\r\n?/g, '\n').replace(/\n$/, '');
}

function signature(text, pattern) {
  return JSON.stringify((text.match(pattern) ?? []).sort());
}

const [source, translation, ...extra] = process.argv.slice(2);
if (!source || !translation || extra.length) {
  console.error('Usage: node check-translation.mjs source.txt translation.txt');
  process.exitCode = 2;
} else {
  try {
    if (realpathSync(source) === realpathSync(translation)) throw Error('supply distinct source and translation files');
    const original = document(source);
    const result = document(translation);
    const originalLines = original.split('\n');
    const resultLines = result.split('\n');
    const issues = [];
    if (originalLines.length !== resultLines.length ||
      originalLines.some((line, i) => Boolean(line.trim()) !== Boolean(resultLines[i].trim()))) {
      issues.push('line breaks or blank lines changed');
    } else {
      for (const [i, line] of originalLines.entries()) {
        const translatedLine = resultLines[i];
        if (signature(line, PLACEHOLDER) !== signature(translatedLine, PLACEHOLDER))
          issues.push('line ' + (i + 1) + ': placeholder tokens changed');
        if (signature(line.replace(PLACEHOLDER, ' '), NUMBER) !== signature(translatedLine.replace(PLACEHOLDER, ' '), NUMBER))
          issues.push('line ' + (i + 1) + ': numeric tokens changed');
      }
    }
    if (issues.length) throw Error(issues.join('\nERROR: '));
    console.log('PASS: line breaks, placeholders and numeric tokens');
  } catch (error) {
    console.error('ERROR: ' + error.message);
    process.exitCode = 1;
  }
}
