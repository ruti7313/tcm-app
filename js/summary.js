/* Chapter summary screen: the study units of one chapter. */
import { B, app, ui, ensure, isAdmin, registerScreen } from './core.js';
import { findQuery } from './find.js';
import { navbar, chapterHead, waitView, editBtn, editForm, unitCard, prose, pointList, noteBox, clinicBox, dataTable, figsHtml, quoteBox, wordTags, pointBox, unitList, doneBox, markHits } from './ui.js';

const has = list => !!(list && list.length);

/* "לזכור" is a note; a unit that has only key points shows them as a plain list under a small heading. */
function keyPointsHtml(u){
  if (has(u.remember_he)) return noteBox(u.remember_he);
  return has(u.key_points_he) ? `<h3>נקודות מפתח</h3>${pointList(u.key_points_he)}` : '';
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
  return unitCard({ i, total, title: u.title_he, body, page: u.pages, ref: isAdmin() ? u.id : '', edit: editBtn('u', u.id), form: editForm('u', u.id, u, num) });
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

/* a unit that was opened from a search result: the page goes to it, and the found words are marked in it */
function showFound(){
  const f = ui.found, card = f && document.getElementById('u' + f.i);
  ui.found = null;
  if (!card) return;
  const first = markHits(card, findQuery(f.text), f.loose);
  (first || card).scrollIntoView({ block: first ? 'center' : 'start' });
}

function summary(c){
  if (!ensure(c)) return waitView(c, 'summary');
  if (ui.found && ui.found.num === c.num) queueMicrotask(showFound);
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
