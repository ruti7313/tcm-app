// One source for design: values live in css/tokens.css, components in css/components.css and js/ui.js.
// One theme only. The component bank (components.html) follows the same rules as the app.
// Run: node --test tests/*.test.mjs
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
const tokens = read('css', 'tokens.css');
const page = f => readFileSync(join(root, f), 'utf8');
const bank = page('components.html');
const bankCss = [...bank.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
const COLOUR = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b|\b(?:rgba?|hsla?)\(/g;

const RAW = [
  ['a colour written by hand', COLOUR],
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

test('components.html uses the tokens and holds no styling of its own', () => {
  const css = noComments(bankCss);
  for (const [what, re] of RAW) assert.deepEqual(css.match(re) || [], [], `${what} in the style block of components.html: use a variable from css/tokens.css`);
  const body = bank.replace(/<style[^>]*>[\s\S]*?<\/style>/g, '').replace(/href="#[\w-]*"/g, '');
  assert.deepEqual(body.match(/\sstyle\s*=/g) || [], [], 'inline style in components.html');
  assert.deepEqual(body.match(COLOUR) || [], [], 'a colour written by hand in components.html');
  assert.ok(/href="css\/tokens\.css"/.test(bank) && /href="css\/components\.css"/.test(bank) && /from '\.\/js\/ui\.js'/.test(bank), 'components.html is built from the app\'s css files and js/ui.js');
});
test('index.html holds no styling', () => {
  const html = page('index.html');
  assert.deepEqual(html.match(/\sstyle\s*=|<style/g) || [], []);
});

// every variable that is used exists: a missing one fails silently in the browser
test('every variable used in the css and js files is defined in css/tokens.css', () => {
  const defined = new Set([...tokens.matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1]));
  const missing = [];
  const sources = [...cssFiles.map(f => [`css/${f}`, read('css', f)]), ...jsFiles.map(f => [`js/${f}`, read('js', f)]), ['components.html', bank]];
  for (const [name, text] of sources)
    for (const m of text.matchAll(/var\((--[\w-]+)/g)) if (!defined.has(m[1]) && !new RegExp(`${m[1]}\\s*:`).test(text)) missing.push(`${m[1]} in ${name}`);
  assert.deepEqual([...new Set(missing)], []);
});

// one theme: nothing of the dark theme is left
test('there is one theme only', () => {
  const sources = [...cssFiles.map(f => read('css', f)), ...jsFiles.map(f => read('js', f)), page('index.html'), page('sw.js'), bank].join('\n');
  assert.deepEqual(sources.match(/data-theme|prefers-color-scheme|TcmTheme|theme\.js/g) || [], []);
  assert.equal((page('index.html').match(/name="theme-color"/g) || []).length, 1, 'one theme-color in index.html');
});

// glass: every kind has an opaque stand-in, and only floating components blur what is behind them
test('every glass kind has an opaque stand-in for "reduce transparency" and "more contrast"', () => {
  const css = noComments(read('css', 'components.css'));
  for (const kind of ['glass', 'milk', 'ink']) {
    assert.ok(new RegExp(`--${kind}-solid\\s*:\\s*#`).test(tokens), `--${kind}-solid is an opaque colour in css/tokens.css`);
    for (const media of ['prefers-reduced-transparency:reduce', 'prefers-contrast:more']) {
      const block = (css.split(`@media (${media}){`)[1] || '').split('\n}')[0];
      assert.ok(block.includes(`var(--${kind}-solid)`), `--${kind}-solid is used under ${media}`);
      assert.ok(/backdrop-filter:none/.test(block), `nothing blurs under ${media}`);
    }
  }
});
test('only the floating components blur what is behind them, in every css file', () => {
  const FLOATING = /^(\.scrolled \.bar-in::before|\.dock \.[\w.:()-]+|\.lb)$/;
  const wrong = [];
  for (const f of cssFiles.filter(f => f !== 'tokens.css'))
    for (const m of noComments(read('css', f)).matchAll(/([^{}]+)\{([^{}]*)\}/g))
      if (/backdrop-filter:(?!none)/.test(m[2])) for (const sel of m[1].split(',')) if (!FLOATING.test(sel.trim())) wrong.push(`${sel.trim()} in css/${f}`);
  assert.deepEqual(wrong, []);
});

// the list at the top of css/components.css is what the screens build on, so it has to stay complete
test('the contract at the top of css/components.css lists every component class and every export of js/ui.js', () => {
  const css = read('css', 'components.css'), contract = css.slice(0, css.indexOf('*/'));
  const classes = new Set([...noComments(css).matchAll(/\.([A-Za-z][\w-]*)/g)].map(m => m[1]));
  const exported = [...read('js', 'ui.js').matchAll(/^export (?:function|const) ([\w$]+)/gm)].map(m => m[1]);
  assert.deepEqual([...classes].filter(c => !new RegExp(`\\.${c}(?![\\w-])`).test(contract)), [], 'classes missing from the contract');
  assert.deepEqual(exported.filter(n => !new RegExp(`\\b${n.replace('$', '\\$')}\\b`).test(contract)), [], 'exports of js/ui.js missing from the contract');
});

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
  for (const c of leading(bankCss)) if (owner.has(c)) twice.push(`.${c} in ${owner.get(c)} and components.html`);
  assert.deepEqual(twice, []);
});

for (const f of jsFiles) {
  test(`js/${f} holds no styling`, () => {
    const js = read('js', f);
    const inline = (js.match(/style="[^"]*"/g) || []).filter(s => !/^style="width:\$\{[^"]*\}%"$/.test(s));
    assert.deepEqual(inline, [], `inline style in js/${f}: only a width computed from data is allowed`);
    assert.deepEqual(js.match(/["'`:\s](#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3}))\b(?=["'`;\s])|\b(?:rgba?|hsla?)\(/g) || [], [], `a colour in js/${f}`);
    // the one thing a script may hand to the css is a number taken from data: a width, or a custom property (the drag of a swiped card)
    assert.deepEqual(js.match(/\.style\b(?!\.width\b|\.(?:set|remove)Property\('--)/g) || [], [], `js/${f} sets a style: use a class from css/components.css`);
  });
}

test('every function is written once across the js files', () => {
  const owner = new Map(), twice = [];
  for (const f of jsFiles)
    for (const m of read('js', f).matchAll(/^(?:export\s+)?(?:async\s+)?function\s+([\w$]+)/gm)) { if (owner.has(m[1])) twice.push(`${m[1]} in ${owner.get(m[1])} and ${f}`); else owner.set(m[1], f); }
  assert.deepEqual(twice, []);
});
