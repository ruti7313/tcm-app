// The app works offline only if every file the page loads is listed in SHELL in sw.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const shell = new Set([...readFileSync(join(root, 'sw.js'), 'utf8').match(/const SHELL = \[[\s\S]*?\];/)[0].matchAll(/'([^']+)'/g)].map(m => m[1]));
const list = dir => readdirSync(join(root, dir)).map(f => `${dir}/${f}`);

test('every css, js and font file is in the offline list', () => {
  const needed = [...list('css').filter(f => f.endsWith('.css')), ...list('js').filter(f => f.endsWith('.js')), ...list('fonts').filter(f => f.endsWith('.woff2'))];
  assert.deepEqual(needed.filter(f => !shell.has(f)), []);
});
test('the offline list names no file that does not exist', () => {
  const have = new Set([...list('css'), ...list('js'), ...list('fonts'), ...readdirSync(root)]);
  assert.deepEqual([...shell].filter(f => f !== './' && !have.has(f)), []);
});
