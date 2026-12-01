/* Questions screen. It opens on a short page (filter, set, "start"), then practice runs on a card that turns:
   show the answer, mark "knew it" or "did not know". */
import { A, ui, app, qa, ensure, score, save, render, chById, registerScreen, clearChapter } from './core.js';
import { esc, nf, navbar, syncNotice, waitView, chapterHead, editBtn, editForm, figsHtml, md, doneBox, button, roundBtn, tag, strip,
  flipCard, turnCard, flipHint, extraBox, choiceList, replyBox, markBtns, stepRow, dock, setResult, selectMenu, confirmBox } from './ui.js';

const FILTERS = [['all', 'כל השאלות'], ['open', 'שלא סימנתי'], ['u', 'שלא ידעתי'], ['k', 'שידעתי']];
const MARK_NAME = { k: 'ידעתי', u: 'לא ידעתי' };
const SET_SIZE = 15;
const SHORT_TAIL = 5;          // a last set shorter than this joins the set before it
const BIG = { kind: 'milk', big: true, wide: true, trail: true };       // the one large action at the bottom

/* View state only, nothing here is saved. */
let filter = null;             // the filter chosen on this visit; null until the learner chooses one
const shown = {};              // question key -> the learner turned the card to the answer (true) or back (false)
ui.pick = {};                  // question key -> the option chosen in a multiple-choice question
ui.sess = {};                  // chapter -> the practice session: its sets, the place in them, and whether it is running

const quizKeyOf = (num, i) => num + ':' + i;
/* a marked question opens with its answer showing, until the learner turns it back */
const quizIsOpen = (num, i) => shown[quizKeyOf(num, i)] ?? !!A(num)[i];
const quizFocus = selector => app.querySelector(selector)?.focus({ preventScroll: true });
const quizScrollTop = () => window.scrollTo(0, 0);
const quizRedoText = n => n === 1 ? 'חזרה על שאלה אחת שלא ידעתי' : `חזרה על ${nf.format(n)} שלא ידעתי`;

/* ---------- sets and the session ---------- */

/* Practice runs in sets of about 15 questions. */
export function chunkSets(list){
  const sets = [];
  for (let i = 0; i < list.length; i += SET_SIZE) sets.push(list.slice(i, i + SET_SIZE));
  if (sets.length > 1 && sets[sets.length - 1].length < SHORT_TAIL) sets[sets.length - 2].push(...sets.pop());
  return sets;
}

function quizMatchesFilter(mark, by){
  if (by === 'all') return true;
  if (by === 'open') return !mark;
  return mark === by;
}

/* A set's questions are fixed when the session starts: marking a question under a filter
   must not pull it out from under the learner. A session that was started is kept until she picks another filter. */
function quizSession(c){
  const old = ui.sess[c.num];
  if (old && (filter == null || old.filter === filter)) return old;
  const by = filter || 'all', marks = A(c.num);
  const list = qa(c.num).map((_, i) => i).filter(i => quizMatchesFilter(marks[i], by));
  const s = { filter: by, sets: chunkSets(list), si: 0, pos: 0, redo: null, run: false, started: false };
  const firstOpen = by === 'all' ? list.find(i => !marks[i]) : null;
  if (firstOpen != null) {
    s.si = s.sets.findIndex(set => set.includes(firstOpen));
    s.pos = s.sets[s.si].indexOf(firstOpen);
  }
  ui.sess[c.num] = s;
  return s;
}

/* the questions on the table now: the mistakes being repeated, or the current set */
function quizCurrent(s){ return s.redo || s.sets[s.si] || []; }

/* everything the parts of the screen need. The place is kept in range here, once;
   pos === cur.length means the end of the set */
function quizViewState(c){
  const s = quizSession(c), cur = quizCurrent(s);
  s.pos = Math.max(0, Math.min(s.pos, cur.length));
  if (!cur.length) s.run = false;
  return { c, s, cur, marks: A(c.num), questions: qa(c.num), sc: score(c.num) };
}

function quizCount(cur, marks){
  const k = cur.filter(i => marks[i] === 'k').length;
  const u = cur.filter(i => marks[i] === 'u').length;
  return { k, u, open: cur.length - k - u };
}

/* ---------- the opening state: the chapter, the filter, the set, and "start" ---------- */

const QUIZ_HINT = `<p class="foot qz-hint">במקלדת: רווח הופך את הקלף, 1 ידעתי, 2 לא ידעתי `
  + `(בשאלות בחירה: 1–4 בוחרים תשובה), חיצים למעבר בין שאלות, Esc יוצא מהתרגול.</p>`;
const RESET_ROW = `<div class="qz-reset" id="resetRow">${button('איפוס הסימונים בפרק', { kind: 'ghost', sm: true, attrs: { 'data-reset': 'ask' } })}</div>`;
const RESET_CONFIRM = confirmBox({ text: 'למחוק את כל הסימונים בפרק הזה?',
  yes: { label: 'כן, לאפס', attrs: { 'data-reset': 'yes' } }, no: { label: 'ביטול', attrs: { 'data-reset': 'no' } } });

function quizFilterSelect({ s, sc }){
  const counts = { all: sc.total, open: sc.open, u: sc.u, k: sc.k };
  const options = FILTERS.map(([value, name]) => [value, `${name} (${nf.format(counts[value])})`]);
  return selectMenu({ name: 'filter', label: 'סינון שאלות', options, value: s.filter });
}

function quizSetSelect(s){
  const n = s.sets.length;
  if (n < 2) return '';
  const options = s.sets.map((_, j) => [j, `מנה ${nf.format(j + 1)} מתוך ${nf.format(n)}`]);
  return selectMenu({ name: 'set', label: 'בחירת מנה', options, value: s.si });
}

/* "continue" when a set is in the middle: one she started, or one that already has marks before the first open question */
function quizStart({ s, cur }){
  if (!cur.length) return `<p class="card empty">אין שאלות בסינון הזה. אפשר לבחור סינון אחר.</p>`;
  const going = s.started || s.pos > 0;
  const at = s.pos >= cur.length ? 'סיכום המנה' : `שאלה ${nf.format(s.pos + 1)} מתוך ${nf.format(cur.length)}`;
  const place = going ? `<p class="sub num">ממשיכים מכאן: ${at}</p>` : '';
  return place + button(going ? 'להמשיך' : 'להתחיל', { ...BIG, orb: 'go', attrs: { 'data-sess': 'start' } });
}

function quizOpening(v){
  const { c, s, questions } = v;
  if (!questions.length) return `<p class="card empty">אין עדיין שאלות בפרק הזה.</p>${doneBox(c)}`;
  const redo = s.redo ? tag(quizRedoText(s.redo.length), 'on-bg') : '';
  return `<section class="qz-open" aria-label="תרגול שאלות"><div class="acts">${quizFilterSelect(v)}${quizSetSelect(s)}</div>${redo}${quizStart(v)}</section>
  ${doneBox(c)}${RESET_ROW}${QUIZ_HINT}`;
}

/* ---------- practice: the top of the screen ---------- */

function quizPlace({ s, cur }){
  const n = s.sets.length;
  if (s.redo) return quizRedoText(cur.length);
  if (n > 1) return `מנה ${nf.format(s.si + 1)} מתוך ${nf.format(n)}`;
  return cur.length === 1 ? 'שאלה אחת' : `${nf.format(cur.length)} שאלות`;
}

/* one segment per question of the set (a press jumps to it), the way out, the chapter and the set */
function quizTop(v){
  const { c, s, cur, marks } = v;
  return `<header class="qz-top">${strip(cur.map(i => marks[i] || ''), s.pos, { jump: true })}
  ${roundBtn('x', 'יציאה מהתרגול', { kind: 'orb', attrs: { 'data-sess': 'close' } })}
  <div class="qz-name"><h1>${esc(c.he)}</h1><p class="num">${quizPlace(v)}</p></div></header>`;
}

/* ---------- practice: the question card ---------- */

function quizQuestionState({ c, s, cur, marks, questions }){
  const i = cur[s.pos], q = questions[i];
  const mark = marks[i] || '', mcq = !!q.o, pick = ui.pick[quizKeyOf(c.num, i)];
  const picked = mcq && pick != null;
  return { i, q, mark, mcq, pick, picked, done: picked || quizIsOpen(c.num, i) };
}

/* the row at the top of a card face: what the face is, the mark the question has, and the face's own buttons */
function quizFaceTop(kind, { q, mark }, tools = ''){
  const was = mark ? tag(`סימנת: ${MARK_NAME[mark]}`, mark) : '';
  return `<div class="flip-h"><span class="qz-tags">${tag(kind)}${was}</span><span class="qz-tools">${tools}${editBtn('q', q.id)}</span></div>`;
}

function quizMore(q){
  const figs = q.mfigs && q.mfigs.length ? figsHtml(q.mfigs) : '';
  return q.m || figs ? extraBox(md(q.m) + figs) : '';
}

/* an open question: the question on the front, the answer on the back */
function quizOpenCard({ s, cur }, st){
  const { i, q, done } = st;
  const turnBack = roundBtn('flip', 'חזרה לשאלה', { kind: '', attrs: { 'data-reveal': i } });
  const front = `${quizFaceTop('שאלה', st)}<p class="flip-q">${esc(q.q)}</p>${q.figs ? figsHtml(q.figs) : ''}${flipHint()}`;
  const back = `${quizFaceTop('תשובה', st, turnBack)}<p class="flip-r">${esc(q.q)}</p><div class="prose">${md(q.a)}</div>${quizMore(q)}`;
  return flipCard({ front, back, on: done, label: `שאלה ${s.pos + 1} מתוך ${cur.length}` });
}

/* a choice marks the question by itself, so these two only correct the mark */
function quizFixMark({ i, mark }){
  const one = v => button(MARK_NAME[v], { kind: mark === v ? 'fill' : 'tint', sm: true, attrs: { 'data-mark': i, 'data-v': v, 'aria-pressed': String(mark === v) } });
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
  return flipCard({ front, back: '', label: `שאלה ${s.pos + 1} מתוך ${cur.length}` });
}

/* the admin's wording form takes the place of the card, and the bottom buttons step aside for the keyboard */
function quizEditCard({ c }, { q }){
  return `<section class="card" aria-label="עריכת הניסוח">${tag('עריכת הניסוח')}${editForm('q', q.id, q, c.num)}</section>`;
}

/* the thumb action: turn the card, then mark it; after a choice the question is already marked, so move on */
function quizQuestionDock({ s, cur, marks }, st){
  if (st.picked) return dock(button(s.pos >= cur.length - 1 ? 'לסיכום המנה' : 'השאלה הבאה', { ...BIG, orb: 'go', attrs: { 'data-step': 1 } }));
  if (st.done) {
    const { k, u } = quizCount(cur, marks);
    return dock(markBtns(st), { two: true, note: `במנה עד עכשיו: ידעתי ${nf.format(k)} · לא ידעתי ${nf.format(u)}` });
  }
  if (st.mcq) return dock(button('להציג את התשובה בלי לבחור', { kind: 'ghost', wide: true, attrs: { 'data-reveal': st.i } }));
  return dock(button('להפוך לתשובה', { ...BIG, orb: 'flip', attrs: { 'data-reveal': st.i } }));
}

function quizQuestion(v, st){
  const { s, cur } = v;
  if (ui.edit) return quizEditCard(v, st);
  return (st.mcq ? quizChoiceCard(v, st) : quizOpenCard(v, st)) + stepRow({ pos: s.pos, total: cur.length }) + quizQuestionDock(v, st);
}

/* ---------- practice: the end of a set ---------- */

function quizEndTitle(s){
  const n = s.sets.length;
  if (s.redo) return 'סוף החזרה';
  return n > 1 ? `סוף מנה ${nf.format(s.si + 1)} מתוך ${nf.format(n)}` : 'סוף השאלות';
}

/* the figures, "repeat the ones I did not know", and the next set. After the last set: "I finished the chapter" */
function quizEnd({ c, s, cur, marks }){
  const { k, u, open } = quizCount(cur, marks);
  const redoLabel = u === 1 ? 'לחזור על השאלה שלא ידעתי' : `לחזור על ${nf.format(u)} שלא ידעתי`;
  const action = u ? button(redoLabel, { kind: 'milk', wide: true, orb: 'redo', trail: true, attrs: { 'data-sess': 'redo' } }) : '';
  const back = `<div class="qz-back">${button('חזרה לשאלות', { kind: 'ghost', sm: true, ic: 'back', attrs: { 'data-step': -1 } })}</div>`;
  const hasNextSet = s.si < s.sets.length - 1;
  const onward = hasNextSet ? dock(button('המנה הבאה', { ...BIG, orb: 'go', attrs: { 'data-sess': 'next' } })) : doneBox(c);
  return setResult({ title: quizEndTitle(s), k, u, open, total: cur.length, action }) + back + onward + RESET_ROW;
}

/* ---------- the screen ---------- */

function quizPractice(v){
  const { s, cur } = v;
  if (s.pos >= cur.length) return `<main id="main" class="wrap qz run" tabindex="-1">${quizTop(v)}${quizEnd(v)}</main>`;
  const st = quizQuestionState(v);
  const mode = ui.edit ? '' : st.mcq ? ' fit' : ' fit tap';         // fit: the card fills the window; tap: a press on it turns it
  return `<main id="main" class="wrap qz run${mode}" tabindex="-1">${quizTop(v)}${quizQuestion(v, st)}</main>`;
}

function quiz(c){
  if (!ensure(c)) return waitView(c, 'quiz');
  const v = quizViewState(c);
  const shownId = v.s.run ? qa(c.num)[v.cur[v.s.pos]]?.id : null;
  if (ui.edit && !(ui.edit.kind === 'q' && ui.edit.id === shownId)) ui.edit = null;       // the form belongs to another question or screen
  if (v.s.run) return syncNotice() + quizPractice(v);
  return navbar(c, 'quiz') + `<main id="main" class="wrap qz" tabindex="-1">${chapterHead(c, 'quiz')}${quizOpening(v)}</main>`;
}

/* ---------- clicks: one handler per kind of button, each gets (button, session, chapter number) ---------- */

function quizPickOption(t, s, num){
  if (t.getAttribute('aria-disabled') === 'true') return;
  const i = t.dataset.i, choice = +t.dataset.opt;
  ui.pick[quizKeyOf(num, i)] = choice;
  A(num)[i] = choice === qa(num)[i].c ? 'k' : 'u';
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

function quizStep(t, s){ quizMove(s, +t.dataset.step); }

/* pressing the mark that is already set clears it; when repeating mistakes it confirms it and moves on */
function quizMark(t, s, num){
  const i = t.dataset.mark, v = t.dataset.v, marks = A(num);
  const clear = marks[i] === v && !s.redo;
  if (clear) delete marks[i];
  else {
    marks[i] = v;
    s.pos++;
  }
  save();
  render(true);
  if (!clear) quizScrollTop();
}

/* An open question turns in place, so the card is seen turning, and only the bottom buttons are drawn again.
   A multiple-choice question has one face: showing its answer draws the card again. */
function quizToggleAnswer(t, s, num){
  const i = t.dataset.reveal, open = !quizIsOpen(num, i);
  shown[quizKeyOf(num, i)] = open;
  const v = quizViewState(chById[num]), st = quizQuestionState(v);
  if (st.mcq) render(true);
  else {
    turnCard(app.querySelector('.flip'), open);
    app.querySelector('.dock').outerHTML = quizQuestionDock(v, st);
  }
  quizFocus(open ? '[data-mark][data-v="k"]' : '.dock [data-reveal]');
}

/* the steps of a session: start or continue it, leave it for the opening state,
   repeat the questions marked "did not know", go to the next set */
const QUIZ_SESSION = {
  start(s){ s.run = s.started = true; },
  close(s){ s.run = false; },
  redo(s, num){
    const marks = A(num);
    s.redo = quizCurrent(s).filter(i => marks[i] === 'u');
    s.redo.forEach(i => { const key = quizKeyOf(num, i); shown[key] = false; delete ui.pick[key]; });
    s.pos = 0;
  },
  next(s){
    s.redo = null;
    s.si++;
    s.pos = 0;
  },
};

function quizSessionStep(t, s, num){
  const step = t.dataset.sess;
  QUIZ_SESSION[step](s, num);
  render(true);
  quizScrollTop();
  quizFocus(step === 'close' ? '[data-sess="start"]' : '#main');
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

/* resetting asks first, in place. After a reset the screen is back at its opening state */
function quizReset(t, s, num){
  const step = t.dataset.reset;
  if (step === 'ask') {
    document.getElementById('resetRow').innerHTML = RESET_CONFIRM;
    quizFocus('[data-reset="no"]');
    return;
  }
  if (step === 'yes') quizForgetChapter(num);
  render(true);
  if (step === 'yes') quizScrollTop();
  quizFocus('[data-reset="ask"]');
}

const QUIZ_CLICKS = { opt: quizPickOption, jump: quizJump, step: quizStep, mark: quizMark, reveal: quizToggleAnswer, sess: quizSessionStep, reset: quizReset };

function quizClick(t, r){
  const s = ui.sess[r.c.num];
  const kind = s && Object.keys(QUIZ_CLICKS).find(k => t.dataset[k] != null);
  if (!kind) return false;
  QUIZ_CLICKS[kind](t, s, r.c.num);
  return true;
}

/* A press anywhere on the card of an open question turns it, like the button. The router hands over presses on
   buttons and links only, so the card listens by itself. A press on a control inside the card, on the longer
   explanation, or one that ends a text selection, is not a turn. */
function quizCardTap(e){
  if (!e.target.closest?.('.qz.tap .flip') || e.target.closest('button,a,details,input,textarea,select,label')) return;
  if (String(window.getSelection())) return;
  app.querySelector('[data-reveal]')?.click();
}
app.addEventListener('click', quizCardTap);

/* ---------- keyboard and the two menus ---------- */

function quizKey(e, r){
  if (r.view !== 'quiz' || e.target.closest('input,textarea,select') || e.altKey || e.ctrlKey || e.metaKey) return;
  const figure = document.getElementById('lb');
  if (figure && !figure.hidden) return;                 // an enlarged figure is open: the keys are its own
  const s = ui.sess[r.c.num];
  const press = selector => {
    const button = app.querySelector(selector);
    if (!button || button.disabled) return;
    e.preventDefault();
    button.click();
  };
  /* the arrows also reach the end of the set from its last question */
  const move = by => {
    if (!s || !s.run || ui.edit) return;
    e.preventDefault();
    quizMove(s, by);
  };
  const onControl = ['BUTTON', 'A', 'SUMMARY'].includes(e.target.tagName);
  if (e.key === ' ' || e.key === 'Enter') { if (!onControl) press('[data-reveal],[data-sess="start"]'); }
  else if (e.key === 'ArrowLeft') move(1);
  else if (e.key === 'ArrowRight') move(-1);
  else if (e.key === 'Escape') press('[data-sess="close"]');
  else if (/^[1-6]$/.test(e.key) && app.querySelector('.choice:not([aria-disabled])')) press(`.choice[data-opt="${+e.key - 1}"]`);
  else if (e.key === '1') press('[data-mark][data-v="k"]');
  else if (e.key === '2') press('[data-mark][data-v="u"]');
}

function quizChange(e, r){
  const menu = e.target.dataset.sel;
  if (!menu) return;
  const s = ui.sess[r.c.num];
  if (menu === 'filter') { filter = e.target.value; delete ui.sess[r.c.num]; }
  else if (s) { s.si = +e.target.value; s.pos = 0; s.redo = null; s.started = false; }
  render(true);
  quizFocus(`[data-sel="${menu}"]`);
}

/* On leaving the page practice stops. A session she started waits for her ("continue"), unless it reached the
   end of its last set; one she never started is built again next time, from the marks as they are then. */
function quizLeave(){
  filter = null;
  for (const num in ui.sess) {
    const s = ui.sess[num];
    const over = s.si >= s.sets.length - 1 && s.pos >= quizCurrent(s).length;
    if (!s.started || over) delete ui.sess[num];
    else s.run = false;
  }
}

registerScreen('quiz', { view: r => quiz(r.c), click: quizClick, key: quizKey, change: quizChange, route: quizLeave });
