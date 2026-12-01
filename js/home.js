/* Home screen: where to continue, overall progress, and the chapters by part. */
import { B, ALL, state, user, syncNote, isAdmin, totals, nextUp, score, level, remoteUpd, registerScreen } from './core.js';
import { esc, navbar, button, tag, message, stackCard, meters, partBox, chapterItem } from './ui.js';

const isIntro = c => c.label === 'מבוא';

/* ---------- which parts are open ----------
   The screen is rebuilt after every change, so the open parts are remembered here.
   The part of the "continue from here" chapter opens by itself, once each time it changes. */
const openParts = new Set();
let continuePart = null;
function rememberOpenParts(nx){
  const shown = [...document.querySelectorAll('details.part')];
  if (shown.length) {
    openParts.clear();
    shown.filter(d => d.open).forEach(d => openParts.add(d.dataset.part));
  }
  const part = nx ? String(nx.part.num) : null;
  if (part && (part !== continuePart || !shown.length)) openParts.add(part);
  continuePart = part;
}
document.addEventListener('toggle', e => {
  const part = e.target.matches?.('details.part') && e.target.dataset.part;
  if (!part) return;
  if (e.target.open) openParts.add(part); else openParts.delete(part);
}, true);

/* ---------- the top of the screen ---------- */
function updateBanner(){
  if (!remoteUpd) return '';
  const text = [remoteUpd.date, remoteUpd.notes].filter(Boolean).join(' · ');
  const install = button('להתקין', { sm: true, attrs: { 'data-set': 'remote' } });
  return `<div class="home-upd">${message({ title: 'יש עדכון תוכן חדש', text, action: install })}<p class="status" id="packStatus" aria-live="polite"></p></div>`;
}
/* the card of the chapter to continue from; the two cards behind it carry the numbers of the chapters after it */
function continueCard(nx){
  if (!nx) return stackCard({ title: 'סיימת את כל הפרקים', id: 'next-h' });
  const after = ALL.slice(ALL.indexOf(nx) + 1, ALL.indexOf(nx) + 3).map(c => isIntro(c) ? null : c.num);
  const acts = nx.ready
    ? button('לקרוא את התקציר', { orb: 'go', href: `#summary-${nx.num}` }) + button('שאלות לתרגול', { kind: 'tint', href: `#quiz-${nx.num}` })
    : tag('התקציר של הפרק הזה בהכנה', 'dash');
  return stackCard({ n: isIntro(nx) ? '' : nx.num, behind: after, eyebrow: 'ממשיכים מכאן', title: nx.he, id: 'next-h', body: `<div class="acts">${acts}</div>` });
}
function progressMeters(T){
  return meters([{ label: 'פרקים שלמדתי', value: T.learned, max: T.chapters }, { label: 'שאלות שידעתי', value: T.qK, max: T.qT }]);
}

/* ---------- the chapters ---------- */
function chapterRow(c, nx){
  const lv = level(c.num), marked = ['hi', 'mid', 'lo'].includes(lv);
  return chapterItem(c, { done: !!state.learned[c.num], next: c === nx, pct: marked ? score(c.num).pct : null, lv: marked ? lv : '' });
}
function partSection(p, nx){
  const learned = p.chapters.filter(c => state.learned[c.num]).length;
  return partBox(p, { learned, total: p.chapters.length, open: openParts.has(String(p.num)), rows: p.chapters.map(c => chapterRow(c, nx)).join('') });
}

/* ---------- the end of the screen ---------- */
function footLine(){
  const hello = user && user.name ? `שלום ${esc(user.name)}. ` : '';
  const sent = isAdmin() ? 'ונשלחת לגיליון' : 'ונשלחת לרותי';
  const kept = user && !syncNote ? `ההתקדמות נשמרת במכשיר ${sent} כשיש אינטרנט.` : 'ההתקדמות נשמרת במכשיר הזה.';
  return `<p class="foot">${hello}${kept} <a href="#settings">גרסת תוכן <span class="num">${esc(B.date || '')}</span> · עדכון וגיבוי</a></p>`;
}

function home(){
  const nx = nextUp();
  rememberOpenParts(nx);
  return navbar() + `<main id="main" class="wrap home" tabindex="-1">
  <h1 class="large">${esc(B.title || 'יסודות הרפואה הסינית')}</h1>
  <p class="sub">${esc(B.subtitle || '')}</p>
  ${updateBanner()}
  ${continueCard(nx)}
  ${progressMeters(totals())}
  <div class="home-parts">${B.parts.map(p => partSection(p, nx)).join('')}</div>
  ${footLine()}
</main>`;
}

registerScreen('home', { view: home });
