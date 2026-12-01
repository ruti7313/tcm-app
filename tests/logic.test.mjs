// Run: node --test tests/
import './setup.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const { mergeProgress } = await import('../js/sync.js');
const { vnum } = await import('../js/pack.js');
const { md, esc } = await import('../js/ui.js');
const { chunkSets } = await import('../js/quiz.js');
const { norm } = await import('../js/core.js');

test('progress: merging two devices keeps marks from both, and the newer one wins on a conflict', () => {
  const phone = { learned: { 1: true }, ans: { 1: { q1: 'k', q2: 'u' } }, t: 200 };
  const laptop = { learned: { 2: true }, ans: { 1: { q2: 'k', q3: 'k' }, 2: { q9: 'u' } }, t: 100 };
  const m = mergeProgress(phone, laptop);
  assert.deepEqual(m.learned, { 1: true, 2: true });
  assert.deepEqual(m.ans, { 1: { q1: 'k', q2: 'u', q3: 'k' }, 2: { q9: 'u' } });
  assert.equal(m.t, 200);
  assert.deepEqual(mergeProgress(laptop, phone), m, 'the order of the arguments does not matter');
});

test('progress: a mark that was cleared on the newer device stays cleared after merging', () => {
  const phone = { learned: { 1: false }, ans: { 1: { q1: '', q2: 'k' } }, t: 300 };       // unmarked chapter 1 and question q1
  const laptop = { learned: { 1: true }, ans: { 1: { q1: 'k' } }, t: 100 };
  const m = mergeProgress(laptop, phone);
  assert.equal(m.ans[1].q1, '', 'the old mark does not come back');
  assert.equal(m.ans[1].q2, 'k');
  assert.equal(m.learned[1], false);
});

test('progress: the saved shape is exactly learned, ans, t', () => {
  assert.deepEqual(Object.keys(mergeProgress(null, null)).sort(), ['ans', 'learned', 't']);
  assert.deepEqual(norm(null), { learned: {}, ans: {}, t: 0 });
  assert.deepEqual(norm({ learned: { 3: true }, extra: 1 }), { learned: { 3: true }, ans: {}, t: 0 });
});

test('progress: anything that is not a known mark is dropped on the way in', () => {
  const dirty = { learned: { 1: 'yes', 2: true }, ans: { 1: { q1: 'k', q2: '"><img src=x onerror=alert(1)>', q3: 7, q4: '' }, 2: 'oops' }, t: '50', extra: 1 };
  assert.deepEqual(norm(dirty), { learned: { 1: false, 2: true }, ans: { 1: { q1: 'k', q4: '' }, 2: {} }, t: 50 });
  assert.equal(Object.getPrototypeOf(norm(JSON.parse('{"ans":{"__proto__":{"x":"k"}}}')).ans), Object.prototype);
});

test('content version: compared by its digits', () => {
  assert.ok(vnum('2026.11.29.2029') > vnum('2026.11.29.1900'));
  assert.equal(vnum(''), '0');
});

test('text: paragraphs, bullets, numbered lists and bold, with html escaped', () => {
  assert.equal(md('שורה ראשונה\nהמשך\n\nפסקה שנייה'), '<p>שורה ראשונה המשך</p><p>פסקה שנייה</p>');
  assert.equal(md('- א\n- **ב**'), '<ul><li>א</li><li><b>ב</b></li></ul>');
  assert.equal(md('1. א\n2) ב'), '<ol><li>א</li><li>ב</li></ol>');
  assert.equal(md('<b>x</b> & "y"'), '<p>&lt;b&gt;x&lt;/b&gt; &amp; &quot;y&quot;</p>');
  assert.equal(esc(null), '');
});

test('practice sets: about 15 questions each, and a short tail joins the set before it', () => {
  const sizes = n => chunkSets(Array.from({ length: n }, (_, i) => i)).map(s => s.length);
  assert.deepEqual(sizes(0), []);
  assert.deepEqual(sizes(7), [7]);
  assert.deepEqual(sizes(30), [15, 15]);
  assert.deepEqual(sizes(34), [15, 19], 'a tail of 4 is too short to stand alone');
  assert.deepEqual(sizes(35), [15, 15, 5]);
  assert.deepEqual(chunkSets([4, 9, 11]), [[4, 9, 11]], 'the questions keep their order');
});
