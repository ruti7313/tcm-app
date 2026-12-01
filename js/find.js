/* Search over the content that is on the device: plain functions over text, with no page and no storage.
   Both what was typed and the text are "folded" the same way before they are compared, so differences of spelling
   do not matter: niqqud and tone marks go, any kind of dash or punctuation is a space, Latin letters are lower case.
   Final letters, the geresh and doubled yod or vav stay in the text; the typed word decides how they match. */

const FINAL_OF = { 'כ': 'ך', 'מ': 'ם', 'נ': 'ן', 'פ': 'ף', 'צ': 'ץ' };
const IS_FINAL = 'ךםןףץ';
const GERESH = "'׳’`‘";
const TAKES_GERESH = 'גזצתחע';
const PREFIX = '[והבלמשכ]{0,3}';           // the letters that join the start of a Hebrew word
const SUFFIX = '(?:ים|ות|יות|יים|ית|ה|י|ו)?';      // the endings a whole Hebrew word may carry (plural, feminine, construct)
const WORD = "a-z0-9א-ת一-鿿'";

const findIsLetter = c => (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || (c >= 'א' && c <= 'ת') || (c >= '一' && c <= '鿿');

/* The folded text. With map, also where every folded character came from in the original: at[i] is the place of
   the i-th folded character, so a match found in the folded text can be shown in the original. */
export function foldText(raw, map){
  const s = String(raw ?? '');
  let out = '', last = '';
  const at = map ? [] : null;
  for (let i = 0; i < s.length; i++) {
    let c = s[i];
    if (c > '\u007f' && !(c >= 'א' && c <= 'ת')) {
      if (c === '־' || c === '׀' || c === '׃' || c === '׆') c = ' ';        // maqaf and the other Hebrew punctuation marks
      else if (c >= '֑' && c <= 'ׇ') continue;                // niqqud and cantillation
      else if (c >= '̀' && c <= 'ͯ') continue;                // a combining mark that stands alone
      else if (c === '״' || c === '“' || c === '”') continue;                   // gershayim and curly quotes
      else if (GERESH.includes(c)) c = "'";
      else if (!(c >= '一' && c <= '鿿')) c = c.normalize('NFD')[0].toLowerCase();       // a letter with a tone mark: the letter
    } else if (c >= 'A' && c <= 'Z') c = c.toLowerCase();
    else if (c === '`') c = "'";
    else if (c === '"') continue;
    if (c === "'") { if (!findIsLetter(last)) continue; }               // a geresh counts only right after a letter
    else if (!findIsLetter(c)) c = ' ';
    if (c === ' ' && (last === ' ' || last === '')) continue;
    out += c; last = c;
    if (at) at.push(i);
  }
  if (last === ' ') { out = out.slice(0, -1); if (at) at.pop(); }
  return map ? { t: out, at } : out;
}

/* One typed word as a pattern. how:
     'whole' - the word ends where the typed word ends (every word but the last);
     'word'  - the same, and a Hebrew word may carry a common ending (the last word, tried first);
     'open'  - the word may go on with any letters (the last word while it is still being typed).
   A typed final letter always ends the word; a regular last letter also matches its final form.
   A letter that takes a geresh matches with or without it, unless the geresh was typed.
   A yod or a vav inside the word matches one or two of them (full and short spelling); at the start of the word
   it is taken as typed, so "יין" does not become "ין". */
function findWordSrc(w, how){
  const hebrew = findHasHebrew(w), stop = `(?![${WORD}])`, parts = [];
  for (let i = 0; i < w.length; i++) {
    const c = w[i];
    if (c === "'") { parts.push({ c, src: "'" }); continue; }
    if ((c === 'י' || c === 'ו') && i > 0) {
      while (w[i + 1] === c) i++;
      parts.push({ c, src: `${c}{1,2}` });
      continue;
    }
    parts.push({ c, src: c + (TAKES_GERESH.includes(c) && w[i + 1] !== "'" ? "'?" : '') });
  }
  const last = parts.pop(), head = parts.map(x => x.src).join('');
  if (IS_FINAL.includes(last.c)) return head + last.c + stop;
  const final = FINAL_OF[last.c];
  if (how === 'open') return head + (final ? `(?:${last.src}|${final}${stop})` : last.src);
  const tail = how === 'word' && hebrew ? SUFFIX : '';
  return head + (final ? `(?:${final}|${last.src}${tail})` : last.src + tail) + stop;
}
const findHasHebrew = w => /[א-ת]/.test(w);

/* the same text for comparing names: also without the difference between one and two yods or vavs */
export function findKey(text){ return foldText(text).replace(/י+/g, 'י').replace(/ו+/g, 'ו'); }

/* what was typed, ready to match: its folded words, a pattern for the words in a row, and one pattern per word.
   whole: the last word is a whole word (see findWordSrc); without it, the last word may go on.
   Every pattern has two groups before the match itself: the space before the word, and its prefix letters. */
export function findQuery(text, { whole } = {}){
  const words = foldText(text).split(' ').filter(Boolean);
  if (!words.length) return null;
  const pre = w => (findHasHebrew(w) ? PREFIX : '');
  const how = i => (i < words.length - 1 ? 'whole' : whole ? 'word' : 'open');
  const row = words.map((w, i) => (i ? pre(w) : '') + findWordSrc(w, how(i))).join(' ');
  return {
    words, folded: words.join(' '), key: findKey(text),
    row: new RegExp(`(^| )(${pre(words[0])})(${row})`, 'g'),
    each: words.map((w, i) => new RegExp(`(^| )(${pre(w)})(${findWordSrc(w, how(i))})`, 'g')),
  };
}
const findTest = (re, t) => { re.lastIndex = 0; return re.test(t); };

/* where the typed words are in a piece of original text: [[from, to], ...], in order and without overlaps */
export function findRanges(raw, query, { loose } = {}){
  if (!query) return [];
  const { t, at } = foldText(raw, true), out = [];
  for (const re of loose ? query.each : [query.row]) {
    re.lastIndex = 0;
    for (let m; (m = re.exec(t));) {
      const from = m.index + m[1].length + m[2].length, to = m.index + m[0].length;
      if (to > from) out.push([at[from], at[to - 1] + 1]);
      re.lastIndex = Math.max(to, m.index + 1);
    }
  }
  out.sort((a, b) => a[0] - b[0]);
  return out.filter((r, i) => !i || r[0] >= out[i - 1][1]);
}

/* ---------- the list that is searched ---------- */

const findFlat = x => typeof x === 'string' ? x : Array.isArray(x) ? x.map(findFlat).join(' \n ') : x && typeof x === 'object' ? Object.values(x).map(findFlat).join(' \n ') : '';
/* the pieces of a unit that hold text, in the order a snippet is looked for in them */
export function findUnitParts(u){
  return [u.summary_he, findFlat(u.key_points_he), findFlat(u.remember_he), u.clinical_he, findFlat(u.point), findFlat(u.table),
    findFlat((u.figs || []).map(f => f.cap)), findFlat(u.quote), findFlat(u.terms)].filter(Boolean);
}
export function findQuestionParts(q){ return [q.a, findFlat(q.o), q.m].filter(Boolean); }

/* chapters: [{ num, units, qa }] in the order of the book. Every unit and every question becomes one record:
   its title (or question) folded, and everything else in it folded. src is the unit or the question itself. */
export function findBuild(chapters){
  const recs = [], terms = new Map();
  for (const c of chapters) {
    (c.units || []).forEach((u, i) => {
      recs.push({ k: 'u', num: c.num, i, src: u, head: foldText(u.title_he), body: foldText(findUnitParts(u).join(' \n ')) });
      const here = (u.terms || []).filter(t => t && t.he);
      for (const t of here) {
        let e = terms.get(t.he);
        if (!e) terms.set(t.he, e = { he: t.he, en: '', pinyin: '', zh: '', fold: foldText(t.he), key: findKey(t.he), units: 0, chapters: new Set(), near: new Map() });
        for (const f of ['en', 'pinyin', 'zh']) if (t[f] && !e[f]) e[f] = t[f];
        e.units++; e.chapters.add(c.num);
        for (const o of here) if (o.he !== t.he) e.near.set(o.he, (e.near.get(o.he) || 0) + 1);
      }
    });
    (c.qa || []).forEach((q, i) => {
      recs.push({ k: 'q', num: c.num, i, src: q, head: foldText(q.q), body: foldText(findQuestionParts(q).join(' \n ')) });
    });
  }
  /* every way a term can be typed -> the term. The Hebrew name wins over another term's English or pinyin */
  const alias = new Map();
  const list = [...terms.values()].sort((a, b) => b.units - a.units);
  for (const f of ['he', 'en', 'pinyin', 'zh']) for (const e of list) { const key = findKey(e[f]); if (key && !alias.has(key)) alias.set(key, e); }
  return { recs, terms, alias, list, old: new Map() };
}

/* old or other names of a term, from the content file: [[other name, the term's Hebrew name], ...] */
/* An old name leads to the name that is used now only when the old name itself is nowhere in the content: a word
   that is still in use (in another sense) is searched for as it is. The name used now does not have to be a term. */
export function findAddNames(index, pairs){
  for (const pair of pairs || []) {
    if (!Array.isArray(pair) || typeof pair[0] !== 'string' || typeof pair[1] !== 'string') continue;
    const key = findKey(pair[0]), he = pair[1].trim();
    if (key && he && key !== findKey(he) && !index.alias.has(key) && !index.old.has(key)) index.old.set(key, he);
  }
}

/* ---------- searching ---------- */

/* The results of one search. First the units and questions that hold the typed words in a row: a match in the title
   (or in the question) before a match in the rest, each in the order of the book. The last word is looked for as a
   whole word; only when no place has it so (the word is still being typed) as the start of a word. When nothing
   holds the words in a row, the places that hold all of them anywhere (loose: true).
   When what was typed is another name of a term (English, pinyin, Chinese, an old name), the search is made for the
   name that is used now: `from` says what was typed, and `to` what was searched for instead. */
export function findSearch(index, text){
  let typed = text, query = findQuery(typed, { whole: true });
  const empty = { query, term: null, from: '', loose: false, units: [], questions: [], chapters: 0 };
  if (!query) return empty;
  let term = index.alias.get(query.key) || null, from = '';
  if (term && term.key !== query.key) { from = String(text).trim(); typed = term.he; query = findQuery(typed, { whole: true }); }
  const hits = pick => {
    const top = [], rest = [];
    for (const r of index.recs) { if (pick(r.head)) top.push(r); else if (pick(r.body)) rest.push(r); }
    return top.concat(rest);
  };
  let found = hits(t => findTest(query.row, t)), loose = false;
  const now = !term && !found.length ? index.old.get(query.key) : '';
  if (now) {                              // an old name that is not in the content: the search is for the name used now
    from = String(text).trim(); typed = now; query = findQuery(typed, { whole: true });
    term = index.alias.get(query.key) || null;
    found = hits(t => findTest(query.row, t));
  }
  if (!found.length) { query = findQuery(typed); found = hits(t => findTest(query.row, t)); }
  if (!found.length && query.words.length > 1) {
    found = index.recs.filter(r => query.each.every(re => findTest(re, r.head) || findTest(re, r.body)));
    loose = found.length > 0;
  }
  return { query, term, from, to: from ? typed : '', loose, units: found.filter(r => r.k === 'u'), questions: found.filter(r => r.k === 'q'), chapters: new Set(found.map(r => r.num)).size };
}

/* terms to offer while typing: the ones with a word that starts with what was typed (in any of their names),
   the most common first */
export function findSuggest(index, text, max = 3){
  const query = findQuery(text);
  if (!query) return [];
  const out = [];
  for (const e of index.list) {
    if ([e.fold, foldText(e.en), foldText(e.pinyin)].some(t => t && findTest(query.row, t))) { out.push(e); if (out.length === max) break; }
  }
  return out;
}

/* the terms that appear in the same units as this one, the most frequent first */
export function findNear(index, term, max = 7){
  if (!term) return [];
  return [...term.near].sort((a, b) => b[1] - a[1]).slice(0, max).map(([he]) => index.terms.get(he)).filter(Boolean);
}

/* how many single changes (a letter added, dropped, replaced, or two neighbours swapped) turn a into b; stops counting above max */
export function findDistance(a, b, max = 2){
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = null, prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (same ? 0 : 1));
      if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v); if (v < low) low = v;
    }
    if (low > max) return max + 1;
    prev2 = prev; prev = cur;
  }
  return prev[b.length];
}

/* "did you mean": the term closest to what was typed, when it is close enough */
export function findClosest(index, text){
  const typed = findKey(text);
  if (typed.length < 3) return null;
  const max = typed.length < 6 ? 1 : 2;
  let best = null, bestD = max + 1;
  for (const e of index.list) {
    for (const name of [e.key, findKey(e.en), findKey(e.pinyin)]) {
      if (!name) continue;
      const d = findDistance(typed, name, max);
      if (d < bestD) { best = e; bestD = d; }
    }
    if (bestD === 1) break;
  }
  return bestD <= max ? best : null;
}

/* a short piece of the original text around its first match: [{ text, hit }], with "…" where it was cut.
   The light markdown (**bold**, list marks) is taken out first. Without a match: the start of the text. */
export function findSnippet(raw, query, { loose, before = 36, length = 120 } = {}){
  const text = String(raw || '').replace(/\*\*/g, '').replace(/^\s*(?:[-•*]|\d+[.)])\s+/gm, '').replace(/\s+/g, ' ').trim();
  const ranges = findRanges(text, query, { loose });
  let from = ranges.length ? Math.max(0, ranges[0][0] - before) : 0;
  if (from > 0) { const sp = text.indexOf(' ', from); if (sp >= 0 && sp < ranges[0][0]) from = sp + 1; }
  let to = Math.min(text.length, from + length);
  if (to < text.length) { const sp = text.lastIndexOf(' ', to); if (sp > from + length / 2) to = sp; }
  const out = []; let at = from;
  if (from > 0) out.push({ text: '…', hit: false });
  for (const [a, b] of ranges) {
    if (a >= to) break;
    if (a < at) continue;
    if (a > at) out.push({ text: text.slice(at, a), hit: false });
    out.push({ text: text.slice(a, Math.min(b, to)), hit: true });
    at = Math.min(b, to);
  }
  if (at < to) out.push({ text: text.slice(at, to), hit: false });
  if (to < text.length) out.push({ text: '…', hit: false });
  return { parts: out, found: ranges.length > 0 };
}
