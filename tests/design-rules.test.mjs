// One source for design: values live in css/tokens.css, components in css/components.css and js/ui.js.
// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (dir, f) => readFileSync(join(root, dir, f), 'utf8');
const cssFiles = readdirSync(join(root, 'css')).filter(f => f.endsWith('.css'));
const jsFiles = readdirSync(join(root, 'js')).filter(f => f.endsWith('.js'));
const noComments = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
const fontFaces = /@font-face\{[^}]*\}/g;

const RAW = [
  ['a colour written by hand', /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b|\b(?:rgba?|hsla?)\(/g],
  ['a text size written by hand', /font-size:\s*[\d.]+(?:rem|px)/g],
  ['a weight written by hand', /font-weight:\s*\d/g],
  ['a corner radius written by hand', /border-radius:[^;}]*\dpx/g],
  ['a duration written by hand', /\b\d+ms\b/g],
  ['spacing written by hand', /(?<![\w-])(?:padding|margin|gap)(?:-[a-z-]+)?\s*:[^;}]*\dpx/g],
];
for (const f of cssFiles.filter(f => f !== 'tokens.css')) {
  test(`css/${f} uses the tokens`, () => {
    const css = noComments(read('css', f)).replace(fontFaces, '');
    for (const [what, re] of RAW) assert.deepEqual(css.match(re) || [], [], `${what} in css/${f}: use a variable from css/tokens.css`);
  });
}

// the class a rule is about: the first class in each selector
const leading = css => {
  const out = new Set();
  for (const m of noComments(css).replace(fontFaces, '').matchAll(/(^|[{}])([^{}@]+)\{/g))
    for (const sel of m[2].split(',')) { const c = sel.replace(/\[[^\]]*\]/g, '').match(/\.([A-Za-z][\w-]*)/); if (c) out.add(c[1]); }
  return out;
};
test('every component and screen class is defined in one css file only', () => {
  const owner = new Map(), twice = [];
  for (const f of cssFiles.filter(f => f !== 'tokens.css'))
    for (const c of leading(read('css', f))) { if (owner.has(c)) twice.push(`.${c} in ${owner.get(c)} and ${f}`); else owner.set(c, f); }
  assert.deepEqual(twice, []);
});

for (const f of jsFiles) {
  test(`js/${f} holds no styling`, () => {
    const js = read('js', f);
    const inline = (js.match(/style="[^"]*"/g) || []).filter(s => !/^style="width:\$\{[^"]*\}%"$/.test(s));
    assert.deepEqual(inline, [], `inline style in js/${f}: only a width computed from data is allowed`);
    assert.deepEqual(js.match(/["'`:\s](#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3}))\b(?=["'`;\s])/g) || [], [], `a colour in js/${f}`);
  });
}

test('every function is written once across the js files', () => {
  const owner = new Map(), twice = [];
  for (const f of jsFiles)
    for (const m of read('js', f).matchAll(/^(?:export\s+)?(?:async\s+)?function\s+([\w$]+)/gm)) { if (owner.has(m[1])) twice.push(`${m[1]} in ${owner.get(m[1])} and ${f}`); else owner.set(m[1], f); }
  assert.deepEqual(twice, []);
});
