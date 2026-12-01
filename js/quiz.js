/* Questions screen. It opens straight on a card: a press turns it, "knew it" and "did not know" (or a swipe
   to the right or to the left) mark it and move on. The questions come as one random sequence of the whole chapter;
   the practice options (which questions, ordered sets instead, reset) wait in a sheet at the bottom. */
import { B, A, ui, app, chById, qa, ensure, score, save, render, parse, registerScreen, clearChapter } from './core.js';
import { Store } from './store.js';
import { esc, nf, navbar, syncNotice, waitView, chapterHead, practiceBar, editBtn, editForm, figsHtml, md, doneBox, button, roundBtn, tag, strip, scoreBar,
  flipCard, turnCard, flipHint, extraBox, choiceList, replyBox, markBtns, dock, setResult, chapterTally, confirmBox,
  sheet, trapTab, pickGrid, ctlRow, switchRow } from './ui.js';

const FILTERS = [['all', 'כל השאלות'], ['open', 'שלא סימנתי'], ['u', 'שלא ידעתי'], ['k', 'שידעתי']];
const MARK_NAME = { k: 'ידעתי', u: 'לא ידעתי' };
const SET_SIZE = 15;
const SHORT_TAIL = 5;          // a last set shorter than this joins the set before it
const STRIP_MAX = SET_SIZE + SHORT_TAIL - 1;      // the largest set there can be. Up to it the top shows a segment for each question; a longer sequence (random order) gets one continuous line
const SWIPE_LOCK = 10;         // pixels a finger moves before a drag is read as sideways (a swipe) or up and down (scrolling)
const SWIPE_MARK = 80;         // pixels sideways from which letting go marks the question; below it the card springs back
const BIG = { kind: 'milk', big: true, wide: true, trail: true };       // the one large action

/* View state only, nothing here is saved. */
let filter = 'all';            // which questions, chosen in the options sheet; back to "all" on leaving the screen
let mixed = true;              // random order, the default: the whole chapter as one shuffled sequence. Off gives ordered sets; the choice is kept while the app is open
let sheetOpen = false;         // the options sheet is showing
let sheetRises = false;        // the sheet was opened just now: this once it is drawn coming up
let resetAsked = false;        // the sheet is asking before it clears the chapter's marks
let randomSource = null;       // a stand-in for Math.random, for tests
const shown = {};              // question key -> the learner turned the card to the answer (true) or back (false)
ui.pick = {};                  // question key -> the option chosen in a multiple-choice question
ui.sess = {};                  // chapter -> the practice session of this visit: its sets, the place in them, what can be undone

const quizKeyOf = (num, i) => num + ':' + i;
/* the focus goes to the first of these that is there and enabled. Inside the sheet the focused control is also scrolled into sight */
const quizFocus = (...selectors) => { for (const sel of selectors) { const el = app.querySelector(sel); if (el && !el.disabled) { el.focus({ preventScroll: !el.closest('.sheet') }); return; } } };
const quizScrollTop = () => window.scrollTo(0, 0);
const quizRandom = () => (randomSource || Math.random)();
export function setQuizRandom(fn){ randomSource = fn; }

/* ---------- sets, order and undo: plain functions over lists ---------- */

/* Practice runs in sets of about 15 questions. */
export function chunkSets(list){
  const sets = [];
  for (let i = 0; i < list.length; i += SET_SIZE) sets.push(list.slice(i, i + SET_SIZE));
  if (sets.length > 1 && sets[sets.length - 1].length < SHORT_TAIL) sets[sets.length - 2].push(...sets.pop());
  return sets;
}

/* a shuffled copy. rand: a function like Math.random */
export function shuffleList(list, rand = Math.random){
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/* The order of a new random sequence: first the questions that have no mark, shuffled among themselves, and after
   them the ones already marked, shuffled among themselves. This is the one place that decides the order */
export function newSequence(list, marks, rand = Math.random){
  const open = list.filter(i => !marks[i]), marked = list.filter(i => !!marks[i]);
  return [...shuffleList(open, rand), ...shuffleList(marked, rand)];
}

/* the first set that still has a question without a mark; the first set when all of them are complete */
export function nextOpenSet(sets, marks){
  const at = sets.findIndex(set => set.some(i => !marks[i]));
  return at < 0 ? 0 : at;
}

/* where she enters a set: its first question without a mark; its first question when all of them are marked */
export function firstOpenAt(set, marks){
  const at = (set || []).findIndex(i => !marks[i]);
  return at < 0 ? 0 : at;
}

/* the sets of the whole chapter, whatever filter or order the practice runs in: which are complete, and which is next */
export function chapterSets(total, marks){
  const sets = chunkSets(Array.from({ length: total }, (_, i) => i)).map(set => ({ done: set.every(i => !!marks[i]), next: false }));
  const next = sets.find(set => !set.done);
  if (next) next.next = true;
  return sets;
}

/* A random sequence that is in the middle keeps its place when she leaves practice, as long as the app stays open.
   One that reached its end, a repeat of mistakes, and ordered sets do not: those start again from the marks */
export function keepsPlace(s){
  return !!s.mixed && !s.redo && s.sets.length === 1 && s.pos < s.sets[0].length;
}

/* What the back arrow can undo: the marks made in this visit, each with the mark the question had before it.
   Looked up by question, because the strip lets her move around the set in any order. */
export function undoPush(stack, i, prev){ stack.push({ i, prev: prev || '' }); }
export function undoTake(stack, i){
  for (let at = stack.length - 1; at >= 0; at--) if (stack[at].i === i) return stack.splice(at, 1)[0];
  return null;
}

function quizMatchesFilter(mark, by){
  if (by === 'all') return true;
  if (by === 'open') return !mark;
  return mark === by;
}

/* ---------- the session ---------- */

/* A set's questions are fixed when the session is built: marking a question under a filter must not pull it out
   from under the learner. The session lives for one visit, and is built again when she picks another filter or order.
   It opens on the first card of the first set that is not complete. */
function quizSession(c){
  const old = ui.sess[c.num];
  if (old && old.kept) {               // a random sequence that waited while she was away: it goes on, with the filter it was made with
    old.kept = false;
    if (old.mixed === mixed) filter = old.filter;
  }
  if (old && old.filter === filter && old.mixed === mixed) return old;
  const marks = A(c.num);
  const list = qa(c.num).map((_, i) => i).filter(i => quizMatchesFilter(marks[i], filter));
  const sets = mixed ? (list.length ? [newSequence(list, marks, quizRandom)] : []) : chunkSets(list);
  const si = nextOpenSet(sets, marks);
  const s = { filter, mixed, sets, si, pos: firstOpenAt(sets[si], marks), redo: null, undo: [] };
  ui.sess[c.num] = s;
  return s;
}

/* the questions on the table now: the mistakes being repeated, or the current set */
function quizCurrent(s){ return s.redo || s.sets[s.si] || []; }

/* everything the parts of the screen need. The place is kept in range here, once;
   pos === cur.length means the end of the set.
   An open question that she arrives at always shows its question, also when she turned it earlier in the visit:
   the turn is forgotten when the place changes (s.at is the question that was showing last) */
function quizViewState(c){
  const s = quizSession(c), cur = quizCurrent(s), questions = qa(c.num);
  s.pos = Math.max(0, Math.min(s.pos, cur.length));
  const i = cur[s.pos];
  if (s.at !== i) {
    if (i != null && !questions[i].o) delete shown[quizKeyOf(c.num, i)];
    s.at = i;
  }
  return { c, s, cur, marks: A(c.num), questions, sc: score(c.num) };
}

function quizCount(cur, marks){
  const k = cur.filter(i => marks[i] === 'k').length;
  const u = cur.filter(i => marks[i] === 'u').length;
  return { k, u, open: cur.length - k - u };
}

/* ---------- the top of the screen ---------- */

/* the progress of the questions on the table: a segment for each (a press jumps to it); for a long sequence, one line */
function quizProgress({ s, cur, marks }){
  if (cur.length <= STRIP_MAX) return strip(cur.map(i => marks[i] || ''), s.pos, { jump: true });
  const { k, u } = quizCount(cur, marks);
  return scoreBar({ k, u, total: cur.length }, { onBg: true, of: 'שאלות' });
}

/* under the place: the chapter, and the set, the repeat or the random order */
function quizPlace({ c, s }){
  if (s.redo) return `${c.he} · חזרה`;
  if (s.mixed) return `${c.he} · סדר אקראי`;
  return s.sets.length > 1 ? `${c.he} · מנה ${nf.format(s.si + 1)}` : c.he;
}

/* where leaving practice leads: the chapter, or the search results when the questions came from a search */
const quizHome = c => (c.found ? '#search' : `#summary-${c.num}`);
const quizExit = c => roundBtn('x', 'יציאה מהתרגול', { href: quizHome(c) });
const quizBackBtn = off => roundBtn('undo', 'חזרה לשאלה הקודמת', { attrs: { 'data-back': 1, disabled: off } });
const quizOptionsBtn = () => roundBtn('sliders', 'אפשרויות תרגול', { attrs: { 'data-opts': 1, 'aria-haspopup': 'dialog' } });

/* a question: the way out, "3 of 15", back to the question before (it undoes the mark made on it), and the options */
function quizTop(v){
  const { c, s, cur } = v;
  return practiceBar({ top: quizProgress(v), start: quizExit(c), end: quizBackBtn(s.pos <= 0) + quizOptionsBtn(),
    spoken: 'שאלה', title: nf.format(s.pos + 1), small: `מתוך ${nf.format(cur.length)}`, sub: quizPlace(v) });
}

/* the end of a set: the way out, which set it was, and back to its last question (it undoes the mark made on it) */
function quizEndTop(v){
  const { c, s } = v, n = s.sets.length;
  const start = quizExit(c), top = quizProgress(v), end = quizBackBtn(false);
  if (!s.redo && !s.mixed && n > 1) return practiceBar({ top, start, end, title: `מנה ${nf.format(s.si + 1)}`, small: `מתוך ${nf.format(n)}` });
  return practiceBar({ top, start, end, title: c.he, sub: s.redo ? 'חזרה' : s.mixed ? 'סדר אקראי' : '' });
}

/* ---------- the question card ---------- */

/* An open question always opens on its question face. A multiple-choice question that has a mark opens with its
   answer showing, as before. */
function quizQuestionState({ c, s, cur, marks, questions }){
  const i = cur[s.pos], q = questions[i], key = quizKeyOf(c.num, i);
  const mark = marks[i] || '', mcq = !!q.o, pick = ui.pick[key];
  const picked = mcq && pick != null;
  return { i, q, mark, mcq, pick, picked, done: picked || (shown[key] ?? (mcq && !!mark)) };
}

/* the row at the top of a card face: what the face is, the mark the question has, and the face's own buttons */
function quizFaceTop(kind, { q, mark }, tools = ''){
  const was = mark ? tag(`סימנת: ${MARK_NAME[mark]}`, mark) : '';
  const fix = found ? '' : editBtn('q', q.id);            // wording is fixed from the question's own chapter
  return `<div class="flip-h"><span class="qz-tags">${tag(kind)}${was}</span><span class="qz-tools">${tools}${fix}</span></div>`;
}

function quizMore(q){
  const figs = q.mfigs && q.mfigs.length ? figsHtml(q.mfigs) : '';
  return q.m || figs ? extraBox(md(q.m) + figs) : '';
}

/* an open question: the question on the front, the answer on the back. A press anywhere on the card turns it;
   the strip at the bottom of the question and the round button on the answer are the real buttons for it */
function quizOpenCard({ s, cur }, st){
  const { i, q, done } = st;
  const turnBack = roundBtn('flip', 'חזרה לשאלה', { kind: 'soft', attrs: { 'data-reveal': i } });
  const front = `${quizFaceTop('שאלה', st)}<p class="flip-q">${esc(q.q)}</p>${q.figs ? figsHtml(q.figs) : ''}${flipHint(undefined, { 'data-reveal': i })}`;
  const back = `${quizFaceTop('תשובה', st, turnBack)}<div class="prose">${md(q.a)}</div>${quizMore(q)}`;
  return flipCard({ front, back, on: done, fit: true, tap: true, swipe: true, label: `שאלה ${s.pos + 1} מתוך ${cur.length}` });
}

/* a choice marks the question by itself, so these two only correct the mark */
function quizFixMark({ i, mark }){
  const one = v => button(MARK_NAME[v], { kind: mark === v ? 'fill' : 'tint', sm: true, attrs: { 'data-fix': i, 'data-v': v, 'aria-pressed': String(mark === v) } });
  return `<div class="acts qz-fix"><span class="muted">הסימון שלך:</span>${one('k')}${one('u')}</div>`;
}

/* under the options, once the answer is showing: the explanation. Correcting the mark is rare, so it waits at the
   end of the explanation; without an explanation it stands under the options. Hiding the answer is always in sight */
function quizChoiceAfter(st){
  const { i, q, pick, picked } = st;
  const verdict = pick == null ? { label: 'התשובה' } : pick === q.c ? { label: 'נכון', kind: 'ok' } : { label: 'לא נכון', kind: 'bad' };
  const figs = q.mfigs && q.mfigs.length ? figsHtml(q.mfigs) : '';
  const text = (q.a ? replyBox({ ...verdict, html: md(q.a) }) : '') + md(q.m) + figs;
  const fix = picked ? quizFixMark(st) : '';
  const hide = picked ? '' : `<div class="acts qz-fix">${button('להסתיר את התשובה', { kind: 'tint', sm: true, attrs: { 'data-reveal': i } })}</div>`;
  return (text ? extraBox(text + fix, 'הסבר') : fix) + hide;
}

/* a multiple-choice question has one face: the options answer it */
function quizChoiceCard({ s, cur }, st){
  const { i, q, pick, done } = st;
  const front = `${quizFaceTop('בחירה מרובה', st)}<p class="flip-q sm">${esc(q.q)}</p>${q.figs ? figsHtml(q.figs) : ''}
  ${choiceList({ i, options: q.o, correct: q.c, pick, done })}${done ? quizChoiceAfter(st) : ''}`;
  return flipCard({ front, fit: true, label: `שאלה ${s.pos + 1} מתוך ${cur.length}` });
}

/* the admin's wording form takes the place of the card, and the bottom buttons step aside for the keyboard */
function quizEditCard({ c }, { q }){
  return `<section class="card" aria-label="עריכת הניסוח">${tag('עריכת הניסוח')}${editForm('q', q.id, q, c.num)}</section>`;
}

/* the thumb action. An open question: "knew it" and "did not know", before the card is turned and after it.
   Multiple choice: show the answer without choosing (then mark), or skip it with no mark; after a choice the
   question is marked, so move on */
function quizQuestionDock({ s, cur }, st){
  if (st.picked) return dock(button(s.pos >= cur.length - 1 ? 'לסיכום המנה' : 'השאלה הבאה', { ...BIG, orb: 'go', attrs: { 'data-step': 1 } }));
  if (st.mcq && !st.done) return dock(button('להציג את התשובה בלי לבחור', { kind: 'ghost', attrs: { 'data-reveal': st.i } })
    + button('לדלג', { kind: 'ghost', attrs: { 'data-step': 1 } }), { duo: true });
  return dock(markBtns(st), { two: true });
}

function quizQuestion(v, st){
  if (ui.edit) return quizEditCard(v, st);
  return (st.mcq ? quizChoiceCard(v, st) : quizOpenCard(v, st)) + quizQuestionDock(v, st);
}

/* ---------- the end of a set ---------- */

function quizEndTitle(s){
  if (s.redo) return 'סיימת את החזרה';
  return !s.mixed && s.sets.length > 1 ? `סיימת את מנה ${nf.format(s.si + 1)}` : 'סיימת את השאלות';
}

/* how many she knew of the set, the whole chapter with its sets, then: repeat the ones she did not know, the next
   set, back to the chapter. After the last set: "I finished the chapter" */
function quizEnd({ c, s, cur, marks, questions, sc }){
  const { k, u, open } = quizCount(cur, marks);
  const redoLabel = u === 1 ? 'לחזור על השאלה שלא ידעתי' : `לחזור על ${nf.format(u)} שלא ידעתי`;
  const redo = u ? button(redoLabel, { ...BIG, orb: 'redo', attrs: { 'data-sess': 'redo' } }) : '';
  const hasNextSet = !s.mixed && s.si < s.sets.length - 1;
  const onward = hasNextSet ? button(`למנה ${nf.format(s.si + 2)}`, { kind: 'ghost', wide: true, attrs: { 'data-sess': 'next' } }) : c.found ? '' : doneBox(c);
  const toChapter = button(c.found ? 'חזרה לתוצאות החיפוש' : 'חזרה לפרק', { kind: 'link', wide: true, href: quizHome(c) });
  return setResult({ title: quizEndTitle(s), sub: c.he, k, u, open, total: cur.length })
    + chapterTally(sc, chapterSets(questions.length, marks), c.found ? 'בכל השאלות שנמצאו' : undefined) + `<div class="qz-acts">${redo}${onward}${toChapter}</div>`;
}

/* ---------- the options sheet ---------- */

const RESET_CONFIRM = confirmBox({ text: 'למחוק את כל הסימונים בפרק הזה?',
  yes: { label: 'כן, לאפס', attrs: { 'data-reset': 'yes' } }, no: { label: 'ביטול', attrs: { 'data-reset': 'no' } } });

/* which questions, which set (in ordered practice), random order, and clearing the chapter's marks */
function quizSheet({ c, s, sc }){
  const counts = { all: sc.total, open: sc.open, u: sc.u, k: sc.k };
  const which = pickGrid({ name: 'filter', label: 'אילו שאלות', value: s.filter, options: FILTERS.map(([value, text]) => ({ value, text, count: counts[value] })) });
  const n = s.sets.length;
  const stepper = roundBtn('back', 'המנה הקודמת', { kind: 'soft', attrs: { 'data-setstep': -1, disabled: s.si <= 0 } })
    + roundBtn('next', 'המנה הבאה', { kind: 'soft', attrs: { 'data-setstep': 1, disabled: s.si >= n - 1 } });
  const sets = !s.mixed && n > 1 ? `<h3>מנה</h3>${ctlRow(`מנה ${nf.format(s.si + 1)} מתוך ${nf.format(n)}`, stepper)}` : '';
  const reset = c.found ? '' : resetAsked ? RESET_CONFIRM : button('איפוס הסימונים בפרק', { kind: 'link danger', wide: true, attrs: { 'data-reset': 'ask' } });
  return sheet({ title: 'אפשרויות תרגול', close: { 'data-sheet': 'close' }, rise: sheetRises,
    body: `<h3>אילו שאלות</h3>${which}${sets}<h3>סדר</h3>${switchRow('סדר אקראי', s.mixed, { 'data-shuffle': 1 })}${reset}` });
}

/* ---------- the screen ---------- */

/* ---------- practising the questions that a search found ----------
   The list is practised as if it were a chapter: FOUND stands in the chapter's place (chById, B.content), so the
   screen works on it as it is. It is not a chapter of the book: it is in no list of chapters, its marks are kept
   under each question's own chapter (core: foundMarks), and it has no summary, no "I finished" and no reset.
   The figures of a question are brought when the question comes up. */
const FOUND = 'find';
let found = false;             // the practice on the screen is of found questions
let firstAt = null;            // the found question to open on, until the practice is drawn

/* items: [{ num, i, q }] (the chapter, the place in it, the question). at: the place in items of the question to
   show first; without it the practice starts like any other */
export function startFound({ title, items, at }){
  chById[FOUND] = { num: FOUND, label: '', he: title, en: '', ready: true, found: true, nq: items.length, part: { num: '', he: '' } };
  B.content[FOUND] = { units: [], qa: items.map(x => x.q), map: items.map(x => ({ num: x.num, i: x.i })) };
  delete ui.sess[FOUND];
  filter = 'all';
  firstAt = at ?? null;
  if (location.hash === `#quiz-${FOUND}`) render(); else location.hash = `#quiz-${FOUND}`;
}
/* the figures of the question on the screen. Returns false while they are on their way (the screen is drawn again when they arrive) */
const filled = new WeakSet();
function quizFoundFigs(q){
  if (!q || filled.has(q) || !((q.figs && q.figs.length) || (q.mfigs && q.mfigs.length))) return true;
  filled.add(q);
  Store.fill(q).then(() => render(true)).catch(() => {});
  return false;
}

function quiz(c){
  found = !!c.found;
  if (found && !B.content[c.num]) return `<main id="main" class="wrap qz" tabindex="-1"><p class="card empty">התרגול הזה נסגר.</p>${button('חזרה לחיפוש', { kind: 'ghost', wide: true, href: '#search' })}</main>`;
  if (!ensure(c)) return waitView(c, 'quiz');
  if (!qa(c.num).length) return navbar(c, 'quiz') + `<main id="main" class="wrap qz" tabindex="-1">${chapterHead(c, 'quiz')}<p class="card empty">אין עדיין שאלות בפרק הזה.</p>${doneBox(c)}</main>`;
  if (found && firstAt != null) {            // opened from one result: that question comes first
    const s0 = quizSession(c), at = firstAt;
    firstAt = null;
    if (s0.mixed) { s0.sets[0] = [at, ...s0.sets[0].filter(i => i !== at)]; s0.si = 0; s0.pos = 0; }
    else { s0.si = Math.max(0, s0.sets.findIndex(set => set.includes(at))); s0.pos = Math.max(0, s0.sets[s0.si].indexOf(at)); }
  }
  const v = quizViewState(c), { s, cur } = v;
  const atEnd = cur.length > 0 && s.pos >= cur.length;
  const shownId = cur.length && !atEnd ? v.questions[cur[s.pos]].id : null;
  if (found && cur.length && !atEnd) quizFoundFigs(v.questions[cur[s.pos]]);
  if (ui.edit && !(ui.edit.kind === 'q' && ui.edit.id === shownId)) ui.edit = null;       // the form belongs to another question or screen
  if (atEnd) sheetOpen = false;
  const body = atEnd ? quizEndTop(v) + quizEnd(v)
    : cur.length ? quizTop(v) + quizQuestion(v, quizQuestionState(v))
    : practiceBar({ start: quizExit(c), end: quizOptionsBtn(), title: c.he }) + `<p class="card empty">אין שאלות בסינון הזה. אפשר לבחור סינון אחר באפשרויות התרגול.</p>`;
  /* while the sheet is open, everything behind it is out of reach */
  return `<div${sheetOpen ? ' inert' : ''}>${syncNotice()}<main id="main" class="wrap qz run${atEnd ? ' end' : ''}" tabindex="-1">${body}</main></div>${sheetOpen ? quizSheet(v) : ''}`;
}

/* ---------- marking, turning, moving ---------- */

/* marks a question and moves to the next one: the buttons, the keys 1 and 2, and a swipe all come here */
function quizSetMark(s, num, i, v){
  const marks = A(num);
  undoPush(s.undo, +i, marks[i]);
  marks[i] = v;
  s.pos++;
  save();
  render(true);
  quizScrollTop();
  quizFocus('.flip-f [data-reveal]', '.choice', '#main');
}

function quizMark(t, s, num){ quizSetMark(s, num, t.dataset.mark, t.dataset.v); }

/* correcting the mark of a multiple-choice question, in place */
function quizFix(t, s, num){
  A(num)[t.dataset.fix] = t.dataset.v;
  save();
  render(true);
  quizFocus(`[data-fix][data-v="${t.dataset.v}"]`);
}

function quizPickOption(t, s, num){
  if (t.getAttribute('aria-disabled') === 'true') return;
  const i = t.dataset.i, choice = +t.dataset.opt, marks = A(num);
  undoPush(s.undo, +i, marks[i]);
  ui.pick[quizKeyOf(num, i)] = choice;
  marks[i] = choice === qa(num)[i].c ? 'k' : 'u';
  save();
  render(true);
  quizFocus('.dock [data-step]');
}

function quizJump(t, s){
  s.pos = +t.dataset.jump;
  render(true);
  quizFocus('.strip [aria-current="true"]');
}

function quizMove(s, by){
  s.pos += by;
  render(true);
  quizScrollTop();
}

function quizStep(t, s){
  quizMove(s, +t.dataset.step);
  quizFocus('.flip-f [data-reveal]', '.choice', '#main');
}

/* back to the question before. A mark made on it in this visit is undone: the question gets back the mark it had
   before (or none), and opens on its question again. A mark from an earlier visit is left as it is */
function quizBack(t, s, num){
  if (s.pos <= 0) return;
  s.pos--;
  const i = quizCurrent(s)[s.pos], was = undoTake(s.undo, i);
  if (was) {
    const marks = A(num), key = quizKeyOf(num, i);
    if (was.prev) marks[i] = was.prev; else delete marks[i];          // deleting empties the mark, so the change also reaches her other devices
    shown[key] = false;
    delete ui.pick[key];
    save();
  }
  render(true);
  quizScrollTop();
  quizFocus('[data-back]', '#main');
}

/* An open question turns in place, so the card is seen turning. A multiple-choice question has one face:
   showing its answer draws the card again. */
function quizToggleAnswer(t, s, num){
  const i = quizCurrent(s)[s.pos], key = quizKeyOf(num, i), q = qa(num)[i];
  if (!q) return;
  const open = !(ui.pick[key] != null || (shown[key] ?? (!!q.o && !!A(num)[i])));
  shown[key] = open;
  if (q.o) {
    render(true);
    quizFocus(open ? '[data-mark][data-v="k"]' : '.dock [data-reveal]');
    return;
  }
  turnCard(app.querySelector('.flip'), open);
  quizFocus(open ? '.flip-b [data-reveal]' : '.flip-f [data-reveal]');
}

/* the steps at the end of a set: repeat the questions marked "did not know", go to the next set */
const QUIZ_SESSION = {
  redo(s, num){
    const marks = A(num);
    s.redo = quizCurrent(s).filter(i => marks[i] === 'u');
    s.redo.forEach(i => { const key = quizKeyOf(num, i); shown[key] = false; delete ui.pick[key]; });
  },
  next(s){
    s.redo = null;
    s.si++;
  },
};

function quizSessionStep(t, s, num){
  QUIZ_SESSION[t.dataset.sess](s, num);
  s.pos = 0;
  s.undo = [];
  render(true);
  quizScrollTop();
  quizFocus('#main');
}

/* ---------- the options sheet: opening, closing, and its controls ---------- */

function quizOpenSheet(){
  sheetOpen = sheetRises = true;
  resetAsked = false;
  render(true);
  sheetRises = false;
  quizFocus('.sheet h2');
}

/* closing gives the focus back to the button that opened the sheet */
function quizCloseSheet(){
  sheetOpen = resetAsked = false;
  render(true);
  quizFocus('[data-opts]', '#main');
}

/* another filter or order builds the session again (quizSession) */
function quizPickFilter(t){
  filter = t.dataset.filter;
  render(true);
  quizFocus(`[data-filter="${filter}"]`);
}

function quizShuffle(){
  mixed = !mixed;
  render(true);
  quizFocus('[data-shuffle]');
}

function quizSetStep(t, s){
  const by = +t.dataset.setstep;
  s.si = Math.max(0, Math.min(s.si + by, s.sets.length - 1));
  s.pos = 0;
  s.redo = null;
  s.undo = [];
  render(true);
  quizFocus(`[data-setstep="${by}"]`, `[data-setstep="${-by}"]`);
}

function quizForgetChapter(num){
  const prefix = quizKeyOf(num, '');
  clearChapter(num);          // the marks are emptied, not removed, so the reset also reaches her other devices
  delete ui.sess[num];
  for (const store of [shown, ui.pick]) {
    for (const key in store) if (key.startsWith(prefix)) delete store[key];
  }
  save();
}

/* resetting asks first, in the sheet. After a reset the sheet closes and practice starts from the first question */
function quizReset(t, s, num){
  const step = t.dataset.reset;
  if (step === 'yes') {
    quizForgetChapter(num);
    filter = 'all';
    quizCloseSheet();
    quizScrollTop();
    return;
  }
  resetAsked = step === 'ask';
  render(true);
  quizFocus(resetAsked ? '[data-reset="no"]' : '[data-reset="ask"]');
}

/* ---------- clicks: one handler per kind of button, each gets (button, session, chapter number) ---------- */

const QUIZ_CLICKS = { opt: quizPickOption, jump: quizJump, step: quizStep, mark: quizMark, fix: quizFix, reveal: quizToggleAnswer, back: quizBack,
  sess: quizSessionStep, opts: quizOpenSheet, sheet: quizCloseSheet, filter: quizPickFilter, shuffle: quizShuffle, setstep: quizSetStep, reset: quizReset };

function quizClick(t, r){
  const s = ui.sess[r.c.num];
  const kind = s && Object.keys(QUIZ_CLICKS).find(k => t.dataset[k] != null);
  if (!kind) return false;
  QUIZ_CLICKS[kind](t, s, r.c.num);
  return true;
}

/* A press that is not on a button. On the dimmed page behind the sheet it closes the sheet. Anywhere on the card of
   an open question it turns the card; a press on the longer explanation, on a form control, or one that ends a text
   selection, is not a turn. (Buttons, links and figures go to quizClick and to the figure's own handler.) */
function quizPress(e, r){
  const s = ui.sess[r.c.num];
  if (!s || !e.target.closest) return;
  if (e.target.closest('.scrim')) { quizCloseSheet(); return; }
  if (!e.target.closest('.flip.tap') || e.target.closest('details,input,textarea,select,label')) return;
  if (String(window.getSelection())) return;
  quizToggleAnswer(null, s, r.c.num);
}

/* ---------- swiping the card: to the right "knew it", to the left "did not know" ----------
   A shortcut for a finger (or a pen); the two buttons stay. The first movement decides: up or down is scrolling
   inside the card and is left alone, sideways is a swipe. While it lasts the card follows the finger: the only thing
   set here is the number --drag on the card, and the classes; how the card looks from it is in css/components.css. */
let swipe = null, swiped = false;

function quizSwipeStart(e){
  swipe = null;
  if (!e.isPrimary || e.pointerType === 'mouse' || parse().view !== 'quiz') return;
  const card = e.target.closest?.('.flip.swipe');
  if (!card || e.target.closest('input,textarea,select')) return;
  swipe = { card, id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, on: false };
}

function quizSwipeMove(e){
  if (!swipe || e.pointerId !== swipe.id) return;
  const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y, { card } = swipe;
  if (!swipe.on) {
    if (Math.hypot(dx, dy) < SWIPE_LOCK) return;
    if (Math.abs(dx) <= Math.abs(dy)) { swipe = null; return; }
    swipe.on = true;
    card.classList.add('drag');
  }
  swipe.dx = dx;
  card.style.setProperty('--drag', String(Math.round(dx)));
  card.classList.toggle('to-k', dx >= SWIPE_MARK);
  card.classList.toggle('to-u', dx <= -SWIPE_MARK);
}

/* letting go: far enough marks the question, like the button; less than that and the card springs back */
function quizSwipeEnd(e){
  if (!swipe || e.pointerId !== swipe.id) return;
  const { card, dx, on } = swipe;
  swipe = null;
  if (!on) return;
  swiped = true;                      // the click of this same press, if the browser sends one, comes before any timer
  setTimeout(() => { swiped = false; }, 0);
  card.classList.remove('drag', 'to-k', 'to-u');
  card.style.removeProperty('--drag');
  const r = parse(), s = r.c && ui.sess[r.c.num];
  if (e.type !== 'pointerup' || Math.abs(dx) < SWIPE_MARK || !s || !card.isConnected) return;
  quizSetMark(s, r.c.num, quizCurrent(s)[s.pos], dx > 0 ? 'k' : 'u');
}

/* a swipe is not also a press: the click that may follow it does not turn the card and does not reach a button */
function quizSwipeClick(e){
  if (!swiped) return;
  swiped = false;
  e.stopPropagation();
  e.preventDefault();
}

app.addEventListener('pointerdown', quizSwipeStart);
app.addEventListener('pointermove', quizSwipeMove);
app.addEventListener('pointerup', quizSwipeEnd);
app.addEventListener('pointercancel', quizSwipeEnd);
app.addEventListener('click', quizSwipeClick, true);

/* ---------- keyboard ----------
   Space or Enter turn the card, 1 and 2 mark it (in multiple choice 1–6 choose an option). The right arrow is the
   back button; the left arrow goes on to the next question without marking. Esc closes the sheet, or leaves practice */
function quizKey(e, r){
  if (r.view !== 'quiz' || e.altKey || e.ctrlKey || e.metaKey) return;
  const figure = document.getElementById('lb');
  if (figure && !figure.hidden) return;                 // an enlarged figure is open: the keys are its own
  const s = ui.sess[r.c.num];
  if (!s) return;
  const box = app.querySelector('.sheet');
  if (box) {                                            // the sheet is open: the keys are its own
    if (e.key === 'Escape') { e.preventDefault(); quizCloseSheet(); }
    else trapTab(e, box);
    return;
  }
  if (e.target.closest('input,textarea,select')) return;
  const press = selector => {
    const button = app.querySelector(selector);
    if (!button || button.disabled) return;
    e.preventDefault();
    button.click();
  };
  const onControl = ['BUTTON', 'A', 'SUMMARY'].includes(e.target.tagName);
  if (e.key === 'Escape') location.hash = quizHome(r.c);
  else if (e.key === ' ' || e.key === 'Enter') { if (!onControl) press('[data-reveal]'); }
  else if (e.key === 'ArrowRight') press('[data-back]');
  else if (e.key === 'ArrowLeft') { if (!ui.edit && s.pos < quizCurrent(s).length) { e.preventDefault(); quizMove(s, 1); } }
  else if (/^[1-6]$/.test(e.key) && app.querySelector('.choice:not([aria-disabled])')) press(`.choice[data-opt="${+e.key - 1}"]`);
  else if (e.key === '1') press('[data-mark][data-v="k"]');
  else if (e.key === '2') press('[data-mark][data-v="u"]');
}

/* On leaving the page the visit is over: the next one starts from the marks as they are then, with all the
   questions and with nothing to undo. What stays until the app is closed: the choice of random order, and a random
   sequence that is in the middle. That one waits with its order and its place (and nothing to undo), so coming back
   to the chapter goes on from the same question */
function quizLeave(){
  filter = 'all';
  sheetOpen = resetAsked = false;
  for (const num in ui.sess) {
    const s = ui.sess[num];
    if (!keepsPlace(s)) { delete ui.sess[num]; continue; }
    s.kept = true;
    s.undo = [];
    s.at = null;
  }
  for (const store of [shown, ui.pick]) {
    for (const key in store) delete store[key];
  }
}

registerScreen('quiz', { view: r => quiz(r.c), click: quizClick, press: quizPress, key: quizKey, route: quizLeave });
