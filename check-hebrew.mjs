// Fails when the Hebrew dictionary contains Latin letters, so English text cannot slip into the UI.
// Usage: npm run check:he
//
// Only string literals are checked (comments and code are skipped). Template placeholders such as
// ${name} are removed first. Words in ALLOWED are brand or technical names that are meant to stay
// in Latin letters, or iOS menu labels quoted for people whose phone is set to English.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ALLOWED = new Set([
  'FUTUREBODY',
  'AI',
  'JSON',
  'Safari',
  'iPhone',
  'iOS',
  // quoted English iOS menu label in the install guide
  'Add',
  'to',
  'Home',
  'Screen',
]);

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const file = join(root, 'src', 'i18n', 'he.ts');
const source = readFileSync(file, 'utf8');

/** Extracts string and template literals with their line numbers, skipping comments. */
function extractStrings(text) {
  const out = [];
  let line = 1;
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    const next = text[i + 1];
    if (ch === '\n') {
      line += 1;
      i += 1;
    } else if (ch === '/' && next === '/') {
      while (i < text.length && text[i] !== '\n') i += 1;
    } else if (ch === '/' && next === '*') {
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) {
        if (text[i] === '\n') line += 1;
        i += 1;
      }
      i += 2;
    } else if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch;
      const startLine = line;
      let value = '';
      i += 1;
      let depth = 0;
      while (i < text.length) {
        const c = text[i];
        if (c === '\\') {
          value += text[i + 1] ?? '';
          i += 2;
          continue;
        }
        if (c === '\n') line += 1;
        if (quote === '`' && c === '$' && text[i + 1] === '{') {
          depth += 1;
          i += 2;
          continue;
        }
        if (depth > 0) {
          if (c === '{') depth += 1;
          if (c === '}') depth -= 1;
          i += 1;
          continue;
        }
        if (c === quote) {
          i += 1;
          break;
        }
        value += c;
        i += 1;
      }
      out.push({ value, line: startLine });
    } else {
      i += 1;
    }
  }
  return out;
}

const problems = [];
for (const { value, line } of extractStrings(source)) {
  for (const word of value.match(/[A-Za-z][A-Za-z0-9]*/g) ?? []) {
    if (!ALLOWED.has(word)) problems.push(`src/i18n/he.ts:${line}  "${word}" in: ${value}`);
  }
}

if (problems.length > 0) {
  console.error('Latin letters found in the Hebrew dictionary:\n' + problems.join('\n'));
  process.exit(1);
}
console.log('he.ts: no Latin letters outside the allowed list.');
