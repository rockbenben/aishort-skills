// Run after the esbuild commands in skills/desktop-app-standard/README.md.
// Keep the vendor sources readable to both JS and shell-oriented reviewers.
import { readFileSync, writeFileSync } from 'node:fs';

const vendor = new URL('../skills/desktop-app-standard/scripts/vendor/', import.meta.url);
const bashFile = new URL('unbash.mjs', vendor);
const yamlFile = new URL('js-yaml.mjs', vendor);
const bash = readFileSync(bashFile, 'utf8');
const yaml = readFileSync(yamlFile, 'utf8');

// Use plain prose for examples in full-line comments. Keep the literal
// backtick named in the list of characters escaped by a backslash.
const plain = bash
  .replace(/^[ \t]*(?:\/\/|\/\*\*).*$/gm, line =>
    line.replace('before $ `', 'before $ backtick')
      .replace("simple_command or function_def (word '(' ')' body)",
        'A simple command or a function definition with a name, parentheses and body')
      .replaceAll('`', '')
      .replace('inside $(...)', 'inside command substitution')
      .replace('the first $(, ${, $$, backtick', 'the first command or parameter substitution, double dollar, backtick')
      .replaceAll("'('", 'left parenthesis')
      .replaceAll("')'", 'right parenthesis'))
  // Preserve the exact parser error text, including the quotes around the token.
  .replaceAll("expected ')' to close", "expected \\')\\' to close");
// The YAML indicator class includes U+0060. Its JS string value stays identical.
const indicator = yaml.replace(/^(var SRC_C_INDICATOR = .*)%@`\]/m, '$1%@\\x60]');
if (!indicator.includes('%@\\x60]') || plain.includes('`'))
  throw new Error('Unexpected parser output. Review the new vendor sources before updating.');
if (plain !== bash) writeFileSync(bashFile, plain);
if (indicator !== yaml) writeFileSync(yamlFile, indicator);
