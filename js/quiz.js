/* Questions screen: practice in sets, show the answer, mark "knew it" or "did not know". */
import { A, ui, app, qa, ensure, score, save, render, registerScreen, clearChapter } from './core.js';
import { esc, nf, navbar, waitView, chLabel, editBtn, editForm, figsHtml, md, doneBox, CHEV } from './ui.js';

const FILTERS = [['all', 'כל השאלות'], ['open', 'שלא סימנתי'], ['u', 'שלא ידעתי'], ['k', 'שידעתי']];
const MARK_NAME = { k: 'ידעתי', u: 'לא ידעתי' };
const OPTION_LETTERS = 'אבגדהו';
const SET_SIZE = 15;
const SHORT_TAIL = 5;          // a last set shorter than this joins the set before it

/* View state only, nothing here is saved. */
let filter = 'all';
const shown = {};              // question key -> the learner opened (true) or hid (false) the answer
ui.pick = {};                  // question key -> the option chosen in a multiple-choice question
ui.sess = {};                  // chapter -> the practice session: its sets and the place in them

const quizKeyOf = (num, i) => num + ':' + i;
/* a marked question opens with its answer showing, until the learner hides it */
const quizIsOpen = (num, i) => shown[quizKeyOf(num, i)] ?? !!A(num)[i];
const quizFocus = selector => app.querySelector(selector)?.focus({ preventScroll: true });
const quizScrollTop = () => window.scrollTo(0, 0);

/* ---------- sets and the session ---------- */

/* Practice runs in sets of about 15 questions. */
export function chunkSets(list){
  const sets = [];
  for (let i = 0; i < list.length; i += SET_SIZE) sets.push(list.slice(i, i + SET_SIZE));
  if (sets.length > 1 && sets[sets.length - 1].length < SHORT_TAIL) sets[sets.length - 2].push(...sets.pop());
  return sets;
}

function quizMatchesFilter(mark){
  if (filter === 'all') return true;
  if (filter === 'open') return !mark;
  return mark === filter;
}

/* A set's questions are fixed when the session starts: marking a question under a filter
   must not pull it out from under the learner. */
function quizSession(c){
  const old = ui.sess[c.num];
  if (old && old.filter === filter) return old;
  const marks = A(c.num);
  const list = qa(c.num).map((_, i) => i).filter(i => quizMatchesFilter(marks[i]));
  const s = { filter, sets: chunkSets(list), si: 0, pos: 0, redo: null };
  const firstOpen = filter === 'all' ? list.find(i => !marks[i]) : null;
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
   pos === cur.length means the end-of-set card */
function quizViewState(c){
  const s = quizSession(c), cur = quizCurrent(s);
  s.pos = Math.max(0, Math.min(s.pos, cur.length));
  return { c, s, cur, marks: A(c.num), questions: qa(c.num), sc: score(c.num) };
}

/* ---------- the top of the screen ---------- */

function quizHeader({ c, sc }){
  return `<div class="qz-title"><p class="eyebrow">${chLabel(c)}</p><h1 class="qz-t">${esc(c.he)}</h1></div>
  <p class="qz-sum num">ידעתי ${nf.format(sc.k)} · לא ידעתי ${nf.format(sc.u)} · לא סימנתי ${nf.format(sc.open)}</p>`;
}

function quizSelect(name, label, options){
  return `<label class="sel"><span class="vh">${label}</span><select data-sel="${name}">${options.join('')}</select></label>`;
}

function quizFilterSelect(sc){
  const counts = { all: sc.total, open: sc.open, u: sc.u, k: sc.k };
  const options = FILTERS.map(([value, name]) =>
    `<option value="${value}" ${filter === value ? 'selected' : ''}>${name} (${nf.format(counts[value])})</option>`);
  return quizSelect('filter', 'סינון שאלות', options);
}

function quizSetSelect(s){
  const n = s.sets.length;
  if (n < 2) return '';
  const options = s.sets.map((_, j) =>
    `<option value="${j}" ${j === s.si ? 'selected' : ''}>מנה ${nf.format(j + 1)} מתוך ${nf.format(n)}</option>`);
  return quizSelect('set', 'בחירת מנה', options);
}

function quizControls({ s, cur, sc }){
  const second = s.redo ? `<span class="qz-redo">חזרה על ${nf.format(cur.length)} שלא ידעתי</span>` : quizSetSelect(s);
  return `<div class="qz-ctl">${quizFilterSelect(sc)}${second}</div>`;
}

function quizDots({ s, cur, marks }){
  const dot = (i, j) => {
    const mark = marks[i] || '';
    const label = `שאלה ${i + 1}${mark ? ', ' + MARK_NAME[mark] : ''}`;
    return `<button class="${mark}" data-jump="${j}" aria-current="${j === s.pos}" aria-label="${label}"></button>`;
  };
  return `<div class="dots" role="group" aria-label="מעבר לשאלה במנה">${cur.map(dot).join('')}</div>`;
}

/* ---------- the question card ---------- */

function quizQuestionState({ c, s, cur, marks, questions }){
  const i = cur[s.pos], q = questions[i];
  const mark = marks[i] || '', mcq = !!q.o, pick = ui.pick[quizKeyOf(c.num, i)];
  const picked = mcq && pick != null;
  return { i, q, mark, mcq, pick, picked, done: picked || quizIsOpen(c.num, i) };
}

function quizMarkButtons({ i, mark }){
  const button = v => `<button class="mk ${v}" data-mark="${i}" data-v="${v}" aria-pressed="${mark === v}">${MARK_NAME[v]}</button>`;
  return button('k') + button('u');
}

function quizCardTop({ s, cur }, { i, q, mark, mcq }){
  const was = mark ? ` · <b class="was ${mark}">סימנת: ${MARK_NAME[mark]}</b>` : '';
  const title = `שאלה ${nf.format(i + 1)}${mcq ? ' · בחירה מרובה' : ''}${was}`;
  const place = `<span class="num">${nf.format(s.pos + 1)} מתוך ${nf.format(cur.length)}</span>`;
  return `<div class="qn"><span>${title}</span><span class="qn-e">${place}${editBtn('q', q.id)}</span></div>`;
}

function quizOption(st, text, j){
  const { i, q, pick, done } = st;
  const result = !done ? '' : j === q.c ? 'ok' : j === pick ? 'bad' : '';
  const spoken = { ok: '<span class="vh">, התשובה הנכונה</span>', bad: '<span class="vh">, הבחירה שלך</span>' }[result] || '';
  const letter = `<span class="ol" aria-hidden="true">${OPTION_LETTERS[j] || j + 1}</span>`;
  const attrs = `class="opt${result && ' ' + result}" data-opt="${j}" data-i="${i}" ${done ? 'aria-disabled="true"' : ''}`;
  return `<button ${attrs}>${letter}<span>${esc(text)}</span>${spoken}</button>`;
}

function quizOptions(st){
  return `<div class="opts" role="group" aria-label="תשובות אפשריות">${st.q.o.map((text, j) => quizOption(st, text, j)).join('')}</div>`;
}

function quizMore(q){
  const figs = q.mfigs && q.mfigs.length ? figsHtml(q.mfigs) : '';
  if (!q.m && !figs) return '';
  return `<div class="more"><span class="al">הסבר מורחב</span>${md(q.m)}${figs}</div>`;
}

function quizAnswer({ q, mcq, pick }){
  const title = !mcq ? 'תשובה' : pick == null ? 'התשובה' : pick === q.c ? 'נכון' : 'לא נכון';
  return `<div class="ans"><span class="al">${title}</span>${q.a ? md(q.a) : ''}</div>${quizMore(q)}`;
}

/* under the answer: a choice marks the question by itself, so the marks here only correct it */
function quizCardFoot(st){
  if (st.picked) return `<div class="marks">${quizMarkButtons(st)}</div>`;
  if (st.done) return `<button class="reveal plain" data-reveal="${st.i}">הסתרת התשובה</button>`;
  return '';
}

function quizQuestionCard(v, st){
  const { i, q, mcq, done } = st;
  return `<section class="card qcard" aria-live="polite" aria-label="שאלה ${i + 1}">${quizCardTop(v, st)}
  <p class="qt">${esc(q.q)}</p>${editForm('q', q.id, q, v.c.num)}${q.figs ? figsHtml(q.figs) : ''}
  ${mcq ? quizOptions(st) : ''}${done ? quizAnswer(st) : ''}${quizCardFoot(st)}</section>`;
}

/* the thumb action: show the answer, then mark it; after a choice the question is already marked, so move on */
function quizQuestionAction({ s, cur }, st){
  if (!st.done) {
    const label = st.mcq ? 'להציג את התשובה בלי לבחור' : 'הצגת התשובה';
    return `<button class="reveal btn ${st.mcq ? 'tint' : 'fill'}" data-reveal="${st.i}">${label}</button>`;
  }
  if (st.picked) return `<button class="btn fill" data-step="1">${s.pos >= cur.length - 1 ? 'לסיכום המנה' : 'השאלה הבאה'}</button>`;
  return quizMarkButtons(st);
}

/* ---------- the end of a set ---------- */

function quizEndTitle(s){
  const n = s.sets.length;
  if (s.redo) return 'סוף החזרה';
  return n > 1 ? `סוף מנה ${nf.format(s.si + 1)} מתוך ${nf.format(n)}` : 'סוף השאלות';
}

function quizEndCard({ s, cur, marks }){
  const k = cur.filter(i => marks[i] === 'k').length;
  const u = cur.filter(i => marks[i] === 'u').length;
  const open = cur.length - k - u;
  const rest = (u ? ` · ${nf.format(u)} שלא ידעתי` : '') + (open ? ` · ${nf.format(open)} שלא סימנתי` : '');
  const redoLabel = u === 1 ? 'לחזור על השאלה שלא ידעתי' : `לחזור על ${nf.format(u)} שלא ידעתי`;
  return `<section class="card qcard qend" aria-live="polite"><p class="qn"><span>${quizEndTitle(s)}</span></p>
  <p class="qend-n num"><b>${nf.format(k)}</b> מתוך ${nf.format(cur.length)}</p>
  <p class="qend-l">שאלות שידעתי${rest}</p>
  ${u ? `<button class="btn tint" data-sess="redo">${redoLabel}</button>` : ''}</section>`;
}

function quizEndAction(s){
  const hasNextSet = s.si < s.sets.length - 1;
  return hasNextSet ? `<button class="btn fill" data-sess="next">המנה הבאה</button>` : `<a class="btn fill" href="#home">חזרה לכל הפרקים</a>`;
}

/* ---------- the bottom bar ---------- */

/* hidden while the admin edits wording, so it never covers the text box above the keyboard */
function quizBar({ s, cur }, action){
  if (ui.edit) return '';
  const prev = `<button class="qb-nav prev" data-step="-1" aria-label="השאלה הקודמת" ${s.pos === 0 ? 'disabled' : ''}>${CHEV}</button>`;
  const next = `<button class="qb-nav" data-step="1" aria-label="השאלה הבאה" ${s.pos >= cur.length ? 'disabled' : ''}>${CHEV}</button>`;
  return `<div class="qbar"><div class="qbar-in">${prev}<div class="qb-main">${action}</div>${next}</div></div>`;
}

/* ---------- the screen ----------
   Three blocks: the head (header, menus, dots), the card with its bar, and the foot.
   On a wide screen the head and the foot stand in a column beside the card. */

const QUIZ_HINT = `<p class="hint">במקלדת: רווח מציג את התשובה, 1 ידעתי, 2 לא ידעתי `
  + `(בשאלות בחירה: 1–4 בוחרים תשובה), חיצים למעבר בין שאלות.</p>`;
const RESET_ROW = `<div class="reset" id="resetRow"><button data-reset="ask">איפוס הסימונים בפרק</button></div>`;
const RESET_CONFIRM = `<span>למחוק את כל הסימונים בפרק הזה?</span>`
  + `<button class="yes" data-reset="yes">כן, לאפס</button><button data-reset="no">ביטול</button>`;

/* the card and the bar that acts on it */
function quizPractice(v){
  const { s, cur } = v;
  if (!cur.length) return `<p class="card empty">אין שאלות בסינון הזה. אפשר לבחור סינון אחר למעלה.</p>`;
  if (s.pos >= cur.length) return quizEndCard(v) + quizBar(v, quizEndAction(s));
  const st = quizQuestionState(v);
  return quizQuestionCard(v, st) + quizBar(v, quizQuestionAction(v, st));
}

function quiz(c){
  if (!ensure(c)) return waitView(c, 'quiz');
  const v = quizViewState(c);
  const shownId = qa(c.num)[v.cur[v.s.pos]]?.id;
  if (ui.edit && !(ui.edit.kind === 'q' && ui.edit.id === shownId)) ui.edit = null;       // the form belongs to another question or screen
  return navbar(c, 'quiz') + `<main id="main" class="wrap qz" tabindex="-1">
  <div class="qz-head">${quizHeader(v)}${quizControls(v)}${v.cur.length ? quizDots(v) : ''}</div>
  ${quizPractice(v)}
  <div class="qz-foot">${QUIZ_HINT}${doneBox(c)}${RESET_ROW}</div></main>`;
}

/* ---------- clicks: one handler per kind of button, each gets (button, session, chapter number) ---------- */

function quizPickOption(t, s, num){
  if (t.getAttribute('aria-disabled') === 'true') return;
  const i = t.dataset.i, choice = +t.dataset.opt;
  ui.pick[quizKeyOf(num, i)] = choice;
  A(num)[i] = choice === qa(num)[i].c ? 'k' : 'u';
  save();
  render(true);
  quizFocus('.qb-main [data-step]');
}

function quizJump(t, s){
  s.pos = +t.dataset.jump;
  render(true);
  quizFocus('.dots [aria-current="true"]');
}

function quizStep(t, s){
  s.pos += +t.dataset.step;
  render(true);
  quizScrollTop();
}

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

function quizToggleAnswer(t, s, num){
  const i = t.dataset.reveal, open = !quizIsOpen(num, i);
  shown[quizKeyOf(num, i)] = open;
  render(true);
  quizFocus(open ? '.mk.k' : '.reveal');
}

/* at the end of a set: repeat the questions marked "did not know", or go to the next set */
function quizAfterSet(t, s, num){
  if (t.dataset.sess === 'redo') {
    const marks = A(num);
    s.redo = quizCurrent(s).filter(i => marks[i] === 'u');
    s.redo.forEach(i => { const key = quizKeyOf(num, i); shown[key] = false; delete ui.pick[key]; });
  } else {
    s.redo = null;
    s.si++;
  }
  s.pos = 0;
  render(true);
  quizScrollTop();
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

/* resetting asks first, in place */
function quizReset(t, s, num){
  const step = t.dataset.reset;
  if (step === 'ask') {
    document.getElementById('resetRow').innerHTML = RESET_CONFIRM;
    quizFocus('[data-reset="no"]');
    return;
  }
  if (step === 'yes') quizForgetChapter(num);
  render(true);
  quizFocus('[data-reset="ask"]');
}

const QUIZ_CLICKS = { opt: quizPickOption, jump: quizJump, step: quizStep, mark: quizMark, reveal: quizToggleAnswer, sess: quizAfterSet, reset: quizReset };

function quizClick(t, r){
  const s = ui.sess[r.c.num];
  const kind = s && Object.keys(QUIZ_CLICKS).find(k => t.dataset[k] != null);
  if (!kind) return false;
  QUIZ_CLICKS[kind](t, s, r.c.num);
  return true;
}

/* ---------- keyboard and the two menus ---------- */

function quizKey(e, r){
  if (r.view !== 'quiz' || e.target.closest('input,textarea,select') || e.altKey || e.ctrlKey || e.metaKey) return;
  const press = selector => {
    const button = app.querySelector(selector);
    if (!button || button.disabled) return;
    e.preventDefault();
    button.click();
  };
  const onControl = e.target.tagName === 'BUTTON' || e.target.tagName === 'A';
  if (e.key === ' ' || e.key === 'Enter') { if (!onControl) press('.reveal'); }
  else if (e.key === 'ArrowLeft') press('[data-step="1"]');
  else if (e.key === 'ArrowRight') press('[data-step="-1"]');
  else if (/^[1-6]$/.test(e.key) && app.querySelector('.opt:not([aria-disabled])')) press(`.opt[data-opt="${+e.key - 1}"]`);
  else if (e.key === '1') press('.mk.k');
  else if (e.key === '2') press('.mk.u');
}

function quizChange(e, r){
  const menu = e.target.dataset.sel;
  if (!menu) return;
  const s = ui.sess[r.c.num];
  if (menu === 'filter') { filter = e.target.value; delete ui.sess[r.c.num]; }
  else if (s) { s.si = +e.target.value; s.pos = 0; s.redo = null; }
  render(true);
  quizFocus(`[data-sel="${menu}"]`);
}

registerScreen('quiz', { view: r => quiz(r.c), click: quizClick, key: quizKey, change: quizChange, route(){ filter = 'all'; } });
