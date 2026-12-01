// Search: folding of spelling differences, matching, ranking, other names of a term, snippets.
// The sample text here is invented for the tests; no text of the book is in this file.
// Run: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { foldText, findKey, findQuery, findRanges, findBuild, findAddNames, findSearch, findSuggest, findNear, findDistance, findClosest, findSnippet } from '../js/find.js';

const marked = (raw, text, opt) => findRanges(raw, findQuery(text), opt).map(([a, b]) => raw.slice(a, b));
const whole = (raw, text) => findRanges(raw, findQuery(text, { whole: true })).map(([a, b]) => raw.slice(a, b));

test('folding: niqqud, tone marks, dashes, quotes, case', () => {
  assert.equal(foldText('דָּם'), 'דם');
  assert.equal(foldText('Xuè Yū'), 'xue yu');
  assert.equal(foldText('יין–יאנג, יין-יאנג; יין־יאנג'), 'יין יאנג יין יאנג יין יאנג');
  assert.equal(foldText('צ׳י צ’י צ\'י'), "צ'י צ'י צ'י");
  assert.equal(findKey('סטגנציית דם'), findKey('סטגנצית דם'));
  assert.equal(foldText('  LU-7  (Lieque) '), 'lu 7 lieque');
  assert.equal(foldText('רמב"ם'), 'רמבם');
});
test('folding keeps the place of every character', () => {
  const raw = 'א–בָּ  ג', { t, at } = foldText(raw, true);
  assert.equal(t, 'א ב ג');
  assert.deepEqual(at.map(i => raw[i]), ['א', '–', 'ב', ' ', 'ג']);
});

test('a word is found at the start of a word, after prefix letters, never in the middle', () => {
  assert.deepEqual(marked('הדם, בדם ומהדם. קודם אדם קדמי.', 'דם'), ['דם', 'דם', 'דם']);
  assert.deepEqual(marked('כבד, הכבד, כבדה', 'כבד'), ['כבד', 'כבד', 'כבד']);
});
test('a typed final letter ends the word; a regular last letter also finds the final form and longer words', () => {
  assert.deepEqual(marked('דם דמי דמים', 'דם'), ['דם']);
  assert.deepEqual(marked('דם דמי', 'דמ'), ['דם', 'דמ']);
  assert.deepEqual(marked('סטגנציית דם', 'סטגנ'), ['סטגנ']);
});
test('full and short spelling: a yod or vav inside the word matches one or two; at the start of the word it is as typed', () => {
  assert.deepEqual(marked('סטגנציית וגם סטגנצית', 'סטגנצית'), ['סטגנציית', 'סטגנצית']);
  assert.deepEqual(marked('סטגנציית וגם סטגנצית', 'סטגנציית'), ['סטגנציית', 'סטגנצית']);
  assert.deepEqual(marked('כיוון וכוון', 'כיון'), ['כיוון']);
  assert.deepEqual(whole('יין, ביין והיין. בין המינים להבין.', 'יין'), ['יין', 'יין', 'יין']);
});
test('a whole word: common endings count, other words that only start the same do not', () => {
  assert.deepEqual(whole('אש, האש ובאש. אשר, כאשר, מאשר, אשנב.', 'אש'), ['אש', 'אש', 'אש']);
  assert.deepEqual(whole('לב, הלב, בלב. לבן, בלבד, לבין, לבעיות.', 'לב'), ['לב', 'לב', 'לב']);
  assert.deepEqual(whole('כבד, כבדה, כבדות, מרידיאנים', 'כבד'), ['כבד', 'כבדה', 'כבדות']);
  assert.deepEqual(whole('מרידיאן, מרידיאנים, מרידיאני', 'מרידיאן'), ['מרידיאן']);
  assert.deepEqual(whole('מרידיאן, מרידיאנים, מרידיאני', 'מרידיאנ'), ['מרידיאן', 'מרידיאנים', 'מרידיאני']);
  assert.deepEqual(whole("צ'י בציפוי", 'צי'), ["צ'י"]);
});
test('geresh: typed, it is required; not typed, the letter matches with or without it', () => {
  assert.deepEqual(marked("צ'י בציפוי", "צ'י"), ["צ'י"]);
  assert.deepEqual(marked("צ'י בציפוי", 'צי'), ["צ'י", 'צי']);
});
test('words in a row: across any dash, with a prefix letter on a later word, across bold marks', () => {
  assert.deepEqual(marked('יין–יאנג וגם יין ויאנג', 'יין יאנג'), ['יין–יאנג', 'יין ויאנג']);
  assert.deepEqual(marked('זו **סטגנציית** דם ברורה', 'סטגנציית דם'), ['סטגנציית** דם']);
  assert.deepEqual(marked('סטגנציית צ\'י ולא דם', 'סטגנציית דם'), []);
  assert.deepEqual(marked('סטגנציית צ\'י ולא דם', 'סטגנציית דם', { loose: true }), ['סטגנציית', 'דם']);
});
test('Latin: case and tone marks do not matter', () => {
  assert.deepEqual(marked('Blood stasis (xuè yū)', 'blood STASIS'), ['Blood stasis']);
  assert.deepEqual(marked('Blood stasis (xuè yū)', 'xue yu'), ['xuè yū']);
});

const book = findBuild([
  { num: '1', units: [
    { id: 'A-1', title_he: 'מהו נהר', summary_he: 'נהר זורם אל הים. **סלע אדום** עומד בדרכו.', key_points_he: ['סלע אדום הוא קשה'], terms: [{ he: 'סלע אדום', en: 'Red rock', pinyin: 'Hóng shí', zh: '紅石' }, { he: 'נהר', en: 'River' }] },
    { id: 'A-2', title_he: 'סלע אדום בהרים', summary_he: 'בהרים יש שלג.', terms: [{ he: 'סלע אדום', en: 'Red rock' }, { he: 'שלג', en: 'Snow' }] },
  ], qa: [{ id: 'q1', q: 'מה עומד בדרכו של הנהר?', a: 'סלע אדום.', u: 'A-1' }, { id: 'q2', q: 'מהו סלע אדום?', a: 'סלע קשה.' }] },
  { num: '2', units: [{ id: 'B-1', title_he: 'ים ושלג', summary_he: 'האדום של השקיעה, ולידו סלע.', terms: [{ he: 'שלג', en: 'Snow' }] }], qa: [{ id: 'q3', q: 'איפה יש שלג?', a: 'בהרים.', o: ['בים', 'בהרים'], c: 1 }] },
]);

test('results: a match in the title or in the question comes first, then by the order of the book; one list gives every count', () => {
  const r = findSearch(book, 'סלע אדום');
  assert.deepEqual(r.units.map(x => x.src.id), ['A-2', 'A-1']);
  assert.deepEqual(r.questions.map(x => x.src.id), ['q2', 'q1']);
  assert.equal(r.chapters, 1);
  assert.equal(r.loose, false);
  assert.equal(r.term.he, 'סלע אדום');
});
test('results: a whole word first; the start of a word only when no place has the whole word', () => {
  const b = findBuild([{ num: '1', units: [{ id: 'u1', title_he: 'הלב', summary_he: 'לבן כשלג.' }, { id: 'u2', title_he: 'צבעים', summary_he: 'לבן ושחור.' }], qa: [] }]);
  assert.deepEqual(findSearch(b, 'לב').units.map(x => x.src.id), ['u1']);
  assert.deepEqual(findSearch(b, 'לבנ').units.map(x => x.src.id), ['u1', 'u2']);
  assert.deepEqual(findSearch(b, 'שחו').units.map(x => x.src.id), ['u2'], 'a word that is still being typed');
});
test('results: when no place holds the words in a row, the places that hold all of them', () => {
  const r = findSearch(book, 'אדום שקיעה');
  assert.equal(r.loose, true);
  assert.deepEqual(r.units.map(x => x.src.id), ['B-1']);
  assert.deepEqual(findSearch(book, 'אין דבר כזה').units, []);
});
test('another name of a term (English, pinyin without tones, Chinese, an old name) searches for the term', () => {
  for (const typed of ['red rock', 'hong shi', '紅石']) {
    const r = findSearch(book, typed);
    assert.equal(r.term.he, 'סלע אדום', typed);
    assert.equal(r.from, typed);
    assert.equal(r.units.length, 2);
    assert.equal(r.questions.length, 2, 'the questions hold no English, and are found through the term');
  }
  assert.equal(findSearch(book, 'אבן אדומה').units.length, 0);
  findAddNames(book, [['אבן אדומה', 'סלע אדום'], ['מפל', 'נהר זורם'], ['שלג', 'נהר'], ['שם ישן', 'מונח שלא קיים'], 'not a pair']);
  const old = findSearch(book, 'אבן אדומה');
  assert.deepEqual([old.term.he, old.from, old.to, old.units.length, old.questions.length], ['סלע אדום', 'אבן אדומה', 'סלע אדום', 2, 2]);
  const phrase = findSearch(book, 'מפל');
  assert.deepEqual([phrase.term, phrase.to, phrase.units.map(x => x.src.id)], [null, 'נהר זורם', ['A-1']], 'the name used now does not have to be a term');
  assert.equal(findSearch(book, 'שלג').from, '', 'an old name that is still in the content is searched for as it is');
  assert.equal(findSearch(book, 'שם ישן').units.length, 0);
  assert.equal(findSearch(book, 'סלע אדום').from, '', 'the term itself is not "another name"');
});
test('terms: offered while typing, terms that appear together, and the closest term to a typing mistake', () => {
  assert.deepEqual(findSuggest(book, 'של').map(t => t.he), ['שלג']);
  assert.deepEqual(findSuggest(book, 'riv').map(t => t.he), ['נהר']);
  assert.deepEqual(findNear(book, book.terms.get('סלע אדום')).map(t => t.he).sort(), ['נהר', 'שלג']);
  assert.equal(book.terms.get('סלע אדום').chapters.size, 1);
  assert.equal(findDistance('סלע', 'סעל'), 1);
  assert.equal(findDistance('סלע', 'שלג'), 2);
  assert.equal(findClosest(book, 'סעל אדום').he, 'סלע אדום');
  assert.equal(findClosest(book, 'משהו אחר לגמרי'), null);
});
test('a snippet: around the first match, cut at spaces, without the markdown marks', () => {
  const long = 'מילה '.repeat(20) + 'ואז **סלע אדום** מופיע ' + 'ועוד '.repeat(40);
  const s = findSnippet(long, findQuery('סלע אדום'));
  assert.equal(s.found, true);
  assert.deepEqual(s.parts.filter(p => p.hit).map(p => p.text), ['סלע אדום']);
  assert.equal(s.parts[0].text, '…');
  assert.equal(s.parts.at(-1).text, '…');
  assert.ok(!s.parts.some(p => p.text.includes('*')));
  const none = findSnippet('טקסט קצר', findQuery('סלע'));
  assert.equal(none.found, false);
  assert.deepEqual(none.parts, [{ text: 'טקסט קצר', hit: false }]);
});
