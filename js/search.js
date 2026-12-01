/* Search screen: finds what is typed in every summary and every question that is on the device.
   The matching itself is in js/find.js; here are the list that is searched (built once, in memory, from the
   chapters as they are stored), the screen, and the way from a result to its place. */
import { B, ALL, chById, ui, A, nextUp, chapterText, textRev, render, parse, registerScreen } from './core.js';
import { esc, nf, button, message, noteBox, searchBar, tabRow, hitText, sectionHead, termPills, foundGroup, hitRow, lineRow, moreRow, termCard, noHits } from './ui.js';
import { findBuild, findAddNames, findSearch, findSuggest, findNear, findClosest, findSnippet, findUnitParts, findQuestionParts } from './find.js';
import { startFound } from './quiz.js';

const FIRST = 3;               // results of each kind that "all" shows
const PAGE = 30;               // results that a kind shows at first, and that "more" adds
const RECENT_KEY = 'tcm-recent';
const RECENT_MAX = 10;

/* View state only. The typed text and the place in the results stay while the app is open, so coming back from a
   result finds the results as they were. Only the recent searches are kept on the device (never sent anywhere). */
let typed = '';                // what is in the field
let tab = 'all';               // all / u (summaries) / q (questions)
let shownOf = { u: PAGE, q: PAGE };
let backTo = '#home';          // where the way out of the search leads
let lastHash = location.hash;
let arriving = location.hash === '#search';          // the screen was opened just now: the field takes the focus
let scrollBack = null;         // the place in the results to return to, after a result was opened

/* ---------- the list that is searched ---------- */
let index = null, indexRev = -1, building = null, failed = false, last = null;
const termCount = new Map();   // term -> in how many chapters a search for it finds it

function searchIndex(){
  if (index && indexRev === textRev) return index;
  if (!building) {
    const rev = textRev;
    failed = false;
    building = Promise.all(ALL.map(async c => ({ num: c.num, ...(await chapterText(c.num)) })))
      .then(chapters => { index = findBuild(chapters); findAddNames(index, B.names); indexRev = rev; last = null; termCount.clear(); })
      .catch(() => { failed = true; })
      .finally(() => { building = null; if (parse().view === 'search') render(true); });
  }
  return null;
}
function searchRun(ix){
  if (!last || last.text !== typed) last = { text: typed, r: findSearch(ix, typed) };
  return last.r;
}
function searchTermChapters(ix, term){
  if (!termCount.has(term.he)) termCount.set(term.he, findSearch(ix, term.he).chapters);
  return termCount.get(term.he);
}

/* ---------- recent searches ---------- */
function searchRecent(){
  try { const list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); return Array.isArray(list) ? list.filter(x => typeof x === 'string').slice(0, RECENT_MAX) : []; } catch (e) { return []; }
}
function searchRemember(text){
  const t = String(text || '').trim();
  if (t.length < 2) return;
  const list = [t, ...searchRecent().filter(x => x.toLowerCase() !== t.toLowerCase())].slice(0, RECENT_MAX);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)); } catch (e) {}
}
function searchForget(){ try { localStorage.removeItem(RECENT_KEY); } catch (e) {} }

/* ---------- the parts of the screen ---------- */
const count = (n, one, many) => (n === 1 ? one : `${nf.format(n)} ${many}`);
const chapterName = c => (c.label === 'מבוא' ? c.he : `פרק ${c.num} · ${c.he}`);

/* nothing typed yet: the recent searches, and terms of the chapter she is learning */
function searchStart(ix){
  const recent = searchRecent();
  const recents = recent.length ? sectionHead('חיפושים אחרונים', button('לנקות', { kind: 'link', attrs: { 'data-forget': 1 } }))
    + foundGroup({ rows: recent.map(text => lineRow({ ic: 'clock', html: `<bdi>${esc(text)}</bdi>`, attrs: { 'data-term': text } })).join('') }) : '';
  const c = nextUp(), seen = new Set();
  if (c) for (const r of ix.recs) if (r.k === 'u' && r.num === c.num) for (const t of r.src.terms || []) if (t && t.he && seen.size < 6) seen.add(t.he);
  const terms = seen.size ? sectionHead('מהפרק שאת לומדת', `<small class="num">${esc(c.he)}</small>`) + termPills([...seen].map(he => ({ text: he, attrs: { 'data-term': he } }))) : '';
  return recents + terms + noteBox(['בעברית, באנגלית או בפיניין.', 'גם בלי ניקוד, בלי גרש ובכל כתיב.', 'החיפוש עובד גם בלי אינטרנט.'], 'אפשר לחפש בכל שפה', { solo: true, ic: 'search' });
}

function searchUnitRow(r, res){
  const u = r.src, c = chById[r.num], opt = { loose: res.loose };
  const part = findUnitParts(u).find(p => findSnippet(p, res.query, opt).found) || u.summary_he || '';
  return hitRow({ title: hitText(findSnippet(u.title_he, res.query, { ...opt, before: 400, length: 400 }).parts),
    where: chapterName(c), page: u.pages || '', snippet: hitText(findSnippet(part, res.query, opt).parts), attrs: { 'data-unit': `${r.num}:${r.i}` } });
}
/* at: the question's place in the list of found questions */
function searchQuestionRow(r, res, at){
  const q = r.src, c = chById[r.num], opt = { loose: res.loose };
  const inQuestion = findSnippet(q.q, res.query, { ...opt, before: 400, length: 400 });
  const part = inQuestion.found ? '' : findQuestionParts(q).find(p => findSnippet(p, res.query, opt).found) || '';
  return hitRow({ title: hitText(inQuestion.parts), where: chapterName(c), snippet: part ? hitText(findSnippet(part, res.query, opt).parts) : '', mark: A(r.num)[r.i] || '', attrs: { 'data-ask': at } });
}

function searchUnits(res, n){
  const all = res.units.length, rows = res.units.slice(0, n).map(r => searchUnitRow(r, res)).join('');
  const more = all <= n ? '' : tab === 'all' ? moreRow(`כל ${nf.format(all)} התוצאות בתקצירים`, { 'data-tab': 'u' }) : moreRow('עוד תוצאות', { 'data-more': 'u' });
  return all ? foundGroup({ ic: 'book', title: 'בתקצירים', count: all, rows: rows + more }) : '';
}
function searchQuestions(res, n){
  const all = res.questions.length, rows = res.questions.slice(0, n).map((r, at) => searchQuestionRow(r, res, at)).join('');
  const more = all <= n ? '' : tab === 'all' ? moreRow(`כל ${nf.format(all)} השאלות`, { 'data-tab': 'q' }) : moreRow('עוד שאלות', { 'data-more': 'q' });
  const practise = button(all === 1 ? 'לתרגל את השאלה הזו' : `לתרגל את ${nf.format(all)} השאלות האלה`, { wide: true, orb: 'go', attrs: { 'data-practise': 1 } });
  return all ? foundGroup({ ic: 'cards', title: 'בשאלות ותשובות', count: all, rows: rows + more, after: practise }) : '';
}

/* above the results: the term that was searched for in all its names; without one, terms that fit what is typed */
function searchTerms(ix, res){
  if (res.term) {
    const t = res.term;
    return termCard({ he: t.he, en: t.en, zh: t.zh, pinyin: t.pinyin,
      facts: [count(res.chapters, 'פרק אחד', 'פרקים'), count(res.units.length, 'יחידה אחת בתקצירים', 'יחידות בתקצירים'), count(res.questions.length, 'שאלה אחת', 'שאלות')] });
  }
  const offer = findSuggest(ix, typed);
  if (!offer.length) return '';
  return sectionHead('מונחים') + foundGroup({ rows: offer.map(t => lineRow({ ic: 'search', html: hitText(findSnippet(t.he, res.query, { before: 400, length: 400 }).parts),
    end: count(searchTermChapters(ix, t), 'פרק אחד', 'פרקים'), attrs: { 'data-term': t.he } })).join('') });
}

function searchNone(ix){
  const near = findClosest(ix, typed);
  const offer = near ? message({ ic: 'search', title: near.he, text: 'אולי התכוונת למונח הזה', action: button('לחפש', { sm: true, attrs: { 'data-term': near.he } }) }) : '';
  return noHits({ title: `לא מצאתי "${typed.trim()}"`, text: 'חיפשתי בכל התקצירים והשאלות שבמכשיר.' }) + offer
    + noteBox(['מילה אחת במקום משפט שלם', 'המונח באנגלית או בפיניין', 'נקודת דיקור לפי הקוד שלה, למשל LU-7'], 'מה אפשר לנסות', { solo: true, ic: 'search' });
}

function searchResults(ix){
  const res = searchRun(ix), nu = res.units.length, nq = res.questions.length;
  if (!nu && !nq) return searchNone(ix);
  if (tab !== 'all' && !res[tab === 'u' ? 'units' : 'questions'].length) tab = 'all';
  const tabs = tabRow({ name: 'tab', label: 'אילו תוצאות', value: tab, options: [{ value: 'all', text: 'הכול', count: nu + nq }, { value: 'u', text: 'תקצירים', count: nu }, { value: 'q', text: 'שאלות', count: nq }] });
  const said = `<p class="vh" role="status">נמצאו ${nf.format(nu + nq)} תוצאות</p>`;
  const other = res.from ? `<p class="sec-n">מציגה תוצאות של <b>${esc(res.term.he)}</b>, המונח שבו האפליקציה משתמשת ל-<bdi>${esc(res.from)}</bdi>.</p>` : '';
  const loose = res.loose ? `<p class="sec-n">לא מצאתי את המילים האלה ברצף. אלה המקומות שבהם כולן מופיעות.</p>` : '';
  if (tab === 'u') return tabs + said + other + loose + searchUnits(res, shownOf.u);
  if (tab === 'q') return tabs + said + other + loose + searchQuestions(res, shownOf.q);
  const near = res.term ? findNear(ix, res.term) : [];
  const related = near.length ? sectionHead('מונחים קשורים', `<small>מופיעים יחד עם ${esc(res.term.he)}</small>`) + termPills(near.map(t => ({ text: t.he, attrs: { 'data-term': t.he } }))) : '';
  return tabs + said + other + loose + searchTerms(ix, res) + searchUnits(res, FIRST) + searchQuestions(res, FIRST) + related;
}

function searchBody(){
  const ix = searchIndex();
  if (!ix) return message(failed ? { kind: 'err', text: 'לא הצלחתי לקרוא את התוכן שבמכשיר. אפשר לנסות לסגור את האפליקציה ולפתוח אותה שוב.' } : { kind: 'wait', text: 'מכינה את החיפוש…' });
  return typed.trim() ? searchResults(ix) : searchStart(ix);
}

/* ---------- the screen ---------- */

/* The page is drawn again from outside too (progress that arrived from the server, a wording fix). The field then
   keeps its focus and the place of the cursor. On arriving, the field takes the focus; on coming back from a result
   the page returns to where it was instead. */
function searchKeepField(){
  const el = document.activeElement, had = el && el.id === 'q' ? [el.selectionStart, el.selectionEnd] : null;
  const first = arriving, y = scrollBack;
  arriving = false; scrollBack = null;
  queueMicrotask(() => {
    const field = document.getElementById('q');
    if (!field) return;
    if (y != null) { window.scrollTo(0, y); return; }
    if (had || first) { field.focus({ preventScroll: true }); const at = had || [field.value.length, field.value.length]; try { field.setSelectionRange(at[0], at[1]); } catch (e) {} }
  });
}
function searchView(){
  searchKeepField();
  return searchBar({ value: typed, back: backTo }) + `<main id="main" class="wrap find" tabindex="-1"><h1 class="vh">חיפוש בתקצירים ובשאלות</h1><div id="found">${searchBody()}</div></main>`;
}
/* the results change under the field, which stays as it is */
function searchRefresh({ top } = {}){
  const box = document.getElementById('found'), clear = document.querySelector('.sfield-x');
  if (box) box.innerHTML = searchBody();
  if (clear) clear.hidden = !typed;
  if (top) window.scrollTo(0, 0);
}
function searchSet(text, { keep } = {}){
  typed = text; tab = 'all'; shownOf = { u: PAGE, q: PAGE };
  const field = document.getElementById('q');
  if (field && field.value !== text) field.value = text;
  if (keep) searchRemember(text);
  searchRefresh({ top: true });
}

function searchInput(e){
  if (e.target.id !== 'q') return;
  typed = e.target.value; tab = 'all'; shownOf = { u: PAGE, q: PAGE };
  searchRefresh({ top: true });
}

/* the text that was really searched for: the term's name, when another name of it was typed */
function searchWords(res){ return res.from ? res.term.he : typed; }

function searchOpenUnit(t){
  const [num, i] = t.dataset.unit.split(':'), res = searchRun(index);
  searchRemember(typed);
  scrollBack = window.scrollY;
  ui.from = { num };
  ui.found = { num, i: +i, text: searchWords(res), loose: res.loose };
  location.hash = `#summary-${num}`;
}
/* the found questions become one practice. at: the question that was pressed, shown first; without it, from the start */
function searchPractise(at){
  const res = searchRun(index);
  searchRemember(typed);
  scrollBack = window.scrollY;
  startFound({ title: `חיפוש: ${searchWords(res).trim()}`, items: res.questions.map(r => ({ num: r.num, i: r.i, q: r.src })), at });
}

function searchClick(t){
  const d = t.dataset;
  if (!index) return false;
  if (d.clear != null) { searchSet(''); document.getElementById('q')?.focus(); return true; }
  if (d.term != null) { searchSet(d.term, { keep: true }); return true; }
  if (d.forget != null) { searchForget(); searchRefresh(); return true; }
  if (d.tab != null) { tab = d.tab; shownOf = { u: PAGE, q: PAGE }; searchRefresh({ top: true }); document.querySelector(`[data-tab="${tab}"]`)?.focus({ preventScroll: true }); return true; }
  if (d.more != null) { shownOf[d.more] += PAGE; searchRefresh(); return true; }
  if (d.unit != null) { searchOpenUnit(t); return true; }
  if (d.ask != null) { searchPractise(+d.ask); return true; }
  if (d.practise != null) { searchPractise(null); return true; }
  return false;
}

/* Enter closes the keyboard and keeps the search among the recent ones; Escape empties the field, then leaves */
function searchKey(e, r){
  if (r.view !== 'search' || e.altKey || e.ctrlKey || e.metaKey) return;
  const inField = e.target.id === 'q';
  if (e.key === 'Enter' && inField) { e.preventDefault(); searchRemember(typed); e.target.blur(); }
  else if (e.key === 'Escape') { e.preventDefault(); if (typed && inField) searchSet(''); else location.hash = backTo; }
}

/* every change of address passes here. The way out of the search leads to where it was opened from; a chapter or a
   practice that was opened from a result does not count as that place. */
function searchRoute(){
  const from = lastHash, to = location.hash;
  lastHash = to;
  const view = parse().view;
  if (view === 'home') ui.from = null;
  /* the way out of the search was taken (and not a result opened): a chapter reached this way has its usual way back */
  if (from === '#search' && to === backTo && !ui.found) ui.from = null;
  if (to !== '#search') return;
  const fromResult = from === '#quiz-find' || (ui.from && from === `#summary-${ui.from.num}`) || (ui.from && from === `#quiz-${ui.from.num}`);
  if (!fromResult) { backTo = from && from !== '#search' ? from : '#home'; scrollBack = null; arriving = true; }
}

registerScreen('search', { view: searchView, click: searchClick, input: searchInput, key: searchKey, route: searchRoute });
