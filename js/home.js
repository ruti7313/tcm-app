/* Home screen: overall progress, where to continue, and the list of chapters by part. */
import { B, state, totals, nextUp, score, level, remoteUpd, registerScreen } from './core.js';
import { esc, nf, pf, ring, navbar, check, CHEV } from './ui.js';

const isIntro = c => c.label === 'מבוא';

/* ---------- which parts are open ----------
   The screen is rebuilt after every change, so the open parts are remembered here.
   The part of the "continue from here" chapter opens by itself, once each time it changes. */
const openParts = new Set();
let continuePart = null;
function rememberOpenParts(nx){
  const shown = [...document.querySelectorAll('details.home-part')];
  if (shown.length) {
    openParts.clear();
    shown.filter(d => d.open).forEach(d => openParts.add(d.dataset.part));
  }
  const part = nx ? String(nx.part.num) : null;
  if (part && (part !== continuePart || !shown.length)) openParts.add(part);
  continuePart = part;
}
document.addEventListener('toggle', e => {
  const part = e.target.matches?.('details.home-part') && e.target.dataset.part;
  if (!part) return;
  if (e.target.open) openParts.add(part); else openParts.delete(part);
}, true);
/* a chip jumps to a part: the part opens, and the shared code scrolls to it */
function openJumpTarget(t){
  const part = t.dataset.goto && document.querySelector(`#${t.dataset.goto} details.home-part`);
  if (part) part.open = true;
  return false;
}

/* ---------- the top of the screen ---------- */
function updateBanner(){
  if (!remoteUpd) return '';
  const notes = remoteUpd.notes ? `: ${esc(remoteUpd.notes)}` : '';
  return `<p class="banner" role="status">יש עדכון תוכן חדש (${esc(remoteUpd.date || '')})${notes}. <button class="btn tint sm" data-set="remote">להתקין עכשיו</button><span class="status" id="packStatus" aria-live="polite"></span></p>`;
}
function continueHtml(nx){
  if (!nx) return `<div><h2 id="hero-h">סיימת את כל הפרקים</h2></div>`;
  const acts = nx.ready
    ? `<a class="btn fill" href="#summary-${nx.num}">לקרוא את התקציר</a><a class="btn tint" href="#quiz-${nx.num}">שאלות לתרגול</a>`
    : `<span class="soon">התקציר של הפרק הזה בהכנה</span>`;
  return `<div><span class="eyebrow">ממשיכים מכאן</span><h2 id="hero-h">${isIntro(nx) ? '' : 'פרק ' + nx.num + ': '}${esc(nx.he)}</h2></div>
    <div class="acts">${acts}</div>`;
}
function heroHtml(T, nx){
  return `<section class="hero" aria-labelledby="hero-h">
    <div class="hero-ring">${ring(T.learned, T.chapters, 92, `${T.learned} מתוך ${T.chapters} פרקים נלמדו`)}<span class="hero-n num"><b>${nf.format(T.learned)}</b><small>מתוך ${nf.format(T.chapters)}</small></span></div>
    ${continueHtml(nx)}
    <p class="hero-q"><span>שאלות שידעתי</span><b class="num">${nf.format(T.qK)} <small>מתוך ${nf.format(T.qT)}</small></b></p>
  </section>`;
}
function partChips(){
  return `<nav class="chips" aria-label="מעבר לחלק בספר">${B.parts.map(p => `<a href="#home" data-goto="part-${p.num}"><span class="num">${p.num}</span> ${esc(p.he)}</a>`).join('')}</nav>`;
}

/* ---------- the chapters ---------- */
function subsHtml(c){
  if (!c.subs.length) return '';
  const top = c.subs.filter(s => s[0] === 1).length;
  return `<details class="subs" data-ch="${c.num}"><summary>${top} כותרות משנה</summary><ul>${c.subs.map(s => `<li class="l${s[0]}">${esc(s[1])}</li>`).join('')}</ul></details>`;
}
function chapterRow(c){
  const lv = level(c.num);
  const pill = lv && lv !== 'none' ? `<span class="pill ${lv}">ידעתי ${pf.format(score(c.num).pct / 100)}</span>` : '';
  const inner = `<span class="n num${isIntro(c) ? ' intro' : ''}">${isIntro(c) ? 'מבוא' : c.num}</span>
    <span class="row-tx"><span class="t">${esc(c.he)}</span><span class="m"><span class="en" translate="no" lang="en" dir="ltr">${esc(c.en)}</span><span class="row-pg">· עמ' <span class="num" dir="ltr">${c.pages[0]}–${c.pages[1]}</span></span></span></span>
    ${pill}`;
  const link = c.ready
    ? `<a class="row-link" href="#summary-${c.num}">${inner}${CHEV}</a>`
    : `<div class="row-link">${inner}<span class="soon">בהכנה</span></div>`;
  return `<li class="row${state.learned[c.num] ? ' done' : ''}${c.ready ? '' : ' idle'}"><div class="row-main">${check(c)}${link}</div>${subsHtml(c)}</li>`;
}
function partSection(p){
  const learned = p.chapters.filter(c => state.learned[c.num]).length;
  return `<section class="grp" id="part-${p.num}" aria-labelledby="ph-${p.num}"><details class="home-part" data-part="${p.num}"${openParts.has(String(p.num)) ? ' open' : ''}>
    <summary class="grp-h"><h2 id="ph-${p.num}">חלק ${p.num}: ${esc(p.he)}</h2><span class="num">${nf.format(learned)}/${nf.format(p.chapters.length)}</span></summary>
    <ul class="list">${p.chapters.map(chapterRow).join('')}</ul>
  </details></section>`;
}

function home(){
  const nx = nextUp();
  rememberOpenParts(nx);
  return navbar() + `<main id="main" class="wrap home" tabindex="-1">
  <div class="home-head"><h1 class="large">${esc(B.title || 'יסודות הרפואה הסינית')}</h1>
  <p class="sub">${esc(B.subtitle || '')}</p>
  ${updateBanner()}</div>
  <div class="home-side">${heroHtml(totals(), nx)}${partChips()}</div>
  <div class="home-parts">${B.parts.map(partSection).join('')}</div>
</main>`;
}

registerScreen('home', { view: home, click: openJumpTarget });
