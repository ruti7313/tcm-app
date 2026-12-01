/* Chapter summary screen: the study units of one chapter. */
import { B, app, ensure, isAdmin, registerScreen } from './core.js';
import { navbar, chapterHead, waitView, editBtn, editForm, unitCard, prose, pointList, noteBox, clinicBox, dataTable, figsHtml, quoteBox, wordTags, pointBox, unitList, doneBox } from './ui.js';

const has = list => !!(list && list.length);

/* "לזכור" is a note; a unit that has only key points shows them as a plain list under a small heading. */
function keyPointsHtml(u){
  if (has(u.remember_he)) return noteBox(u.remember_he);
  return has(u.key_points_he) ? `<h3>נקודות מפתח</h3>${pointList(u.key_points_he)}` : '';
}

/* The small grey line at the end of a unit: the page in the book, and for the admin also the unit id.
   Both read left to right inside the Hebrew line (a range of pages is "44–45"), so each sits in a
   left-to-right isolate: the characters U+2066 and U+2069. */
const ltr = text => `\u2066${text}\u2069`;
function unitRef(u){
  return isAdmin() ? `${ltr(u.pages)} · ${ltr(u.id)}` : ltr(u.pages);
}

function unitHtml(u, i, total, num){
  let body = u.summary_he ? prose(u.summary_he) : '';
  if (u.point) body += pointBox(u.point);
  body += keyPointsHtml(u);
  if (u.table) body += dataTable(u.table);
  if (has(u.figs)) body += figsHtml(u.figs);
  if (u.clinical_he) body += clinicBox(u.clinical_he);
  if (u.quote) body += quoteBox(u.quote);
  if (has(u.terms)) body += wordTags(u.terms);
  return unitCard({ i, total, title: u.title_he, body, page: unitRef(u), edit: editBtn('u', u.id), form: editForm('u', u.id, u, num) });
}

/* ---------- the unit being read: marked in the list of units ---------- */
const reading = { num: null, i: 0 };
/* the last unit whose top has passed under the floating bar */
function unitAtTop(){
  const line = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--barh')) + 40;
  let at = 0;
  app.querySelectorAll('.ucard').forEach((card, i) => { if (card.getBoundingClientRect().top <= line) at = i; });
  return at;
}
let queued = false;
function markReading(){
  queued = false;
  if (document.documentElement.dataset.view !== 'summary') return;
  const at = unitAtTop();
  if (at === reading.i) return;
  reading.i = at;
  app.querySelectorAll('.ulist a').forEach(a => {
    if (a.dataset.goto === 'u' + at) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
  });
}
window.addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(markReading); } }, { passive: true });

function summary(c){
  if (!ensure(c)) return waitView(c, 'summary');
  const units = B.content[c.num].units;
  if (reading.num !== c.num) { reading.num = c.num; reading.i = 0; }
  /* drawing the page again (a wording fix, "I finished") keeps the folded list as the learner left it */
  const open = !!app.querySelector(`details.ulist[open] a[href="#summary-${c.num}"]`);
  return navbar(c, 'summary') + `<main id="main" class="wrap rd" tabindex="-1"><div class="col">
  ${chapterHead(c, 'summary')}${unitList(units, c.num, { open, cur: reading.i })}
  ${units.map((u, i) => unitHtml(u, i, units.length, c.num)).join('')}${doneBox(c)}</div>${unitList(units, c.num, { side: true, cur: reading.i })}</main>`;
}

/* a new address starts at the top of the page, so the first unit is the one being read */
registerScreen('summary', { view: r => summary(r.c), route(){ reading.i = 0; } });
