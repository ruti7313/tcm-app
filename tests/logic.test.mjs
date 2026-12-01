// Run: node --test tests/
import './setup.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const { mergeProgress } = await import('../js/sync.js');
const { vnum } = await import('../js/pack.js');
const { md, esc } = await import('../js/ui.js');
const { chunkSets, shuffleList, nextOpenSet, firstOpenAt, chapterSets, undoPush, undoTake, keepsPlace, newSequence } = await import('../js/quiz.js');
const { scoreRing } = await import('../js/ui.js');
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

// a random source that repeats: the same numbers give the same order
const dice = seed => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

test('random order: one shuffled sequence of the same questions, decided by the random source it is given', () => {
  const list = Array.from({ length: 40 }, (_, i) => i * 2);
  const a = shuffleList(list, dice(7)), b = shuffleList(list, dice(7)), c = shuffleList(list, dice(8));
  assert.deepEqual(a, b, 'the same source gives the same order');
  assert.notDeepEqual(a, c, 'another source gives another order');
  assert.notDeepEqual(a, list, 'the order changed');
  assert.deepEqual([...a].sort((x, y) => x - y), list, 'every question is there once');
  assert.deepEqual(list, Array.from({ length: 40 }, (_, i) => i * 2), 'the list it was given is not touched');
  assert.deepEqual(shuffleList([], dice(1)), []);
  assert.deepEqual(shuffleList([5], dice(1)), [5]);
});

test('entry: practice opens on the first set that still has a question without a mark', () => {
  const sets = [[0, 1, 2], [3, 4, 5], [6, 7]];
  assert.equal(nextOpenSet(sets, {}), 0);
  assert.equal(nextOpenSet(sets, { 0: 'k', 1: 'u', 2: 'k' }), 1);
  assert.equal(nextOpenSet(sets, { 0: 'k', 1: 'u', 2: 'k', 3: 'k', 4: '', 5: 'k' }), 1, 'a cleared mark counts as no mark');
  assert.equal(nextOpenSet(sets, { 0: 'k', 1: 'k', 2: 'k', 3: 'k', 4: 'k', 5: 'k', 6: 'u', 7: 'u' }), 0, 'all complete: back to the first set');
  assert.equal(nextOpenSet([], {}), 0);
});

test('the row of sets at the end of a set counts the whole chapter, not the filtered practice', () => {
  const marks = {};
  for (let i = 0; i < 15; i++) marks[i] = i % 2 ? 'k' : 'u';        // set 1 complete
  marks[20] = 'k';                                                  // set 2 started
  const row = chapterSets(49, marks);
  assert.deepEqual(row.map(s => s.done), [true, false, false], '49 questions: 15, 15, 19');
  assert.deepEqual(row.map(s => s.next), [false, true, false], 'the next one is the first that is not complete');
  marks[20] = '';
  assert.deepEqual(chapterSets(49, marks).map(s => s.next), [false, true, false]);
  assert.deepEqual(chapterSets(7, {}), [{ done: false, next: true }]);
  assert.deepEqual(chapterSets(0, {}), []);
  const all = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [i, 'k']));
  assert.deepEqual(chapterSets(30, all), [{ done: true, next: false }, { done: true, next: false }], 'a finished chapter has no next set');
});

test('undo: a mark made in this visit gives the question back the mark it had before', () => {
  const stack = [];
  undoPush(stack, 3, undefined);      // question 3 had no mark
  undoPush(stack, 4, 'u');            // question 4 was "did not know" from an earlier visit
  undoPush(stack, 5, '');
  assert.deepEqual(undoTake(stack, 5), { i: 5, prev: '' });
  assert.deepEqual(undoTake(stack, 4), { i: 4, prev: 'u' }, 'the earlier mark comes back, it is not deleted');
  assert.equal(undoTake(stack, 9), null, 'a question that was not marked in this visit has nothing to undo');
  assert.deepEqual(stack, [{ i: 3, prev: '' }], 'the rest of the stack is untouched');
});

test('undo: looked up by question, and the last mark of a question is the one undone', () => {
  const stack = [];
  undoPush(stack, 1, '');
  undoPush(stack, 2, '');
  undoPush(stack, 1, 'k');            // she jumped back to question 1 and marked it again
  assert.deepEqual(undoTake(stack, 1), { i: 1, prev: 'k' });
  assert.deepEqual(undoTake(stack, 1), { i: 1, prev: '' });
  assert.equal(undoTake(stack, 1), null);
  assert.deepEqual(stack, [{ i: 2, prev: '' }]);
});

test('the ring at the end of a set: green then red from the top, drawn as svg attributes only', () => {
  const arcs = html => [...html.matchAll(/class="(val|miss)"[^>]*stroke-dasharray="([\d.]+) ([\d.]+)" stroke-dashoffset="([\d.-]+)"/g)].map(m => [m[1], +m[2], +m[4]]);
  const both = arcs(scoreRing({ k: 11, u: 4, total: 15 }));
  assert.equal(both.length, 2);
  assert.ok(both[0][0] === 'val' && both[1][0] === 'miss');
  assert.ok(both[0][1] + both[1][1] < 100 && both[0][1] > both[1][1], 'the arcs are a little short of their share, so they do not touch');
  assert.ok(Math.abs((25 - both[1][2]) - (11 / 15 * 100 + 1.9)) < 0.01, 'the red arc starts where the green one ends');
  assert.deepEqual(arcs(scoreRing({ k: 15, u: 0, total: 15 })), [['val', 100, 25]], 'all known: a whole ring');
  assert.deepEqual(arcs(scoreRing({ k: 0, u: 0, total: 15 })), [], 'nothing marked: the empty track');
  assert.ok(!/style=/.test(scoreRing({ k: 1, u: 1, total: 3 })));
});

test('she enters a set at its first question without a mark', () => {
  assert.equal(firstOpenAt([3, 4, 5], {}), 0);
  assert.equal(firstOpenAt([3, 4, 5], { 3: 'k', 4: 'u' }), 2);
  assert.equal(firstOpenAt([3, 4, 5], { 3: 'k', 4: '' }), 1, 'a cleared mark counts as no mark');
  assert.equal(firstOpenAt([3, 4, 5], { 3: 'k', 4: 'u', 5: 'k' }), 0, 'all marked: the first question');
  assert.equal(firstOpenAt(undefined, {}), 0);
});

test('random order keeps its place only while the sequence is in the middle', () => {
  const seq = { mixed: true, redo: null, sets: [[4, 1, 3]], pos: 1 };
  assert.equal(keepsPlace(seq), true);
  assert.equal(keepsPlace({ ...seq, pos: 0 }), true, 'also before the first mark: the order she saw stays');
  assert.equal(keepsPlace({ ...seq, pos: 3 }), false, 'a sequence that reached its end screen starts fresh');
  assert.equal(keepsPlace({ ...seq, redo: [1] }), false, 'a repeat of mistakes is not kept');
  assert.equal(keepsPlace({ ...seq, mixed: false, sets: [[0, 1, 2]] }), false, 'ordered sets start again from the marks');
  assert.equal(keepsPlace({ ...seq, sets: [] }), false, 'an empty filter has nothing to keep');
});

test('a new random sequence: the questions without a mark come first, each group shuffled by the random source', () => {
  const list = Array.from({ length: 12 }, (_, i) => i), marks = { 0: 'k', 1: 'u', 5: 'k', 7: '', 9: 'u' };       // 7 was cleared: no mark
  const seq = newSequence(list, marks, dice(3));
  assert.deepEqual([...seq].sort((a, b) => a - b), list, 'every question is there once');
  assert.deepEqual([...seq.slice(0, 8)].sort((a, b) => a - b), [2, 3, 4, 6, 7, 8, 10, 11], 'the eight without a mark come first');
  assert.deepEqual([...seq.slice(8)].sort((a, b) => a - b), [0, 1, 5, 9], 'the four marked ones come after them');
  assert.notDeepEqual(seq.slice(0, 8), [2, 3, 4, 6, 7, 8, 10, 11], 'the first group is shuffled');
  assert.deepEqual(seq, newSequence(list, marks, dice(3)), 'the same source gives the same order');
  assert.notDeepEqual(seq, newSequence(list, marks, dice(4)));
  assert.deepEqual(newSequence(list, {}, dice(3)), shuffleList(list, dice(3)), 'nothing marked: a plain shuffle');
  const all = Object.fromEntries(list.map(i => [i, 'k']));
  assert.deepEqual(newSequence(list, all, dice(3)), shuffleList(list, dice(3)), 'everything marked: a plain shuffle');
  assert.deepEqual(newSequence([], {}, dice(3)), []);
});
