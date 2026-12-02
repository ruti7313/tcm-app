/* Home screen: where to continue, overall progress, and the chapters by part. */
import { B, state, user, syncNote, isAdmin, totals, nextUp, score, level, remoteUpd, contentUpdate, installedMsg, registerScreen } from './core.js';
import { esc, navbar, button, tag, message, stackCard, chapterNums, meters, partBox, chapterItem } from './ui.js';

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
/* New content comes down and is installed by itself; the learner only sees that it is happening, and afterwards
   that it happened. Only when it failed is there a button, to try again. */
function updateBanner(){
  const done = installedMsg && installedMsg.was ? message({ kind: 'ok', text: `התוכן עודכן לגרסה של ${installedMsg.date}. הסימונים שלך נשארו.` }) : '';
  if (!remoteUpd) return done;
  if (contentUpdate.state === 'err') {
    const again = button('לנסות שוב', { sm: true, attrs: { 'data-set': 'remote' } });
    return message({ kind: 'err', title: 'עדכון התוכן לא ירד', text: 'התוכן הקודם נשאר במכשיר, ואפשר להמשיך ללמוד.', action: again, status: 'packStatus' });
  }
  const what = [remoteUpd.date, remoteUpd.notes].filter(Boolean).join(' · ');
  return message({ kind: 'wait', title: 'תוכן חדש יורד למכשיר', text: `${what ? what + '. ' : ''}הסימונים שלך נשארים, ואפשר להמשיך ללמוד בינתיים.`, status: 'packStatus', said: contentUpdate.said });
}
/* the card of the chapter to continue from; the two cards behind it carry the numbers of the chapters after it */
function continueCard(nx){
  if (!nx) return stackCard({ title: 'סיימת את כל הפרקים', id: 'next-h' });
  const acts = nx.ready
    ? button('לקרוא את התקציר', { orb: 'go', href: `#summary-${nx.num}` }) + button('שאלות לתרגול', { kind: 'tint', href: `#quiz-${nx.num}` })
    : tag('התקציר של הפרק הזה בהכנה', 'dash');
  return stackCard({ ...chapterNums(nx), eyebrow: 'ממשיכים מכאן', title: nx.he, id: 'next-h', body: `<div class="acts">${acts}</div>` });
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
