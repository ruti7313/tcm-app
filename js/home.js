/* Home screen: overall progress, where to continue, and the list of chapters by part. */
import { B, state, totals, nextUp, score, level, remoteUpd, registerScreen } from './core.js';
import { esc, nf, pf, ring, navbar, check, CHEV } from './ui.js';

function pages(c){ return `<span class="num" dir="ltr">${c.pages[0]}–${c.pages[1]}</span>`; }
function subsList(c){ return `<ul>${c.subs.map(s => `<li class="l${s[0]}">${esc(s[1])}</li>`).join('')}</ul>`; }
function subsCount(c){ return c.subs.filter(s => s[0] === 1).length; }
function home(){
  const T = totals(), nx = nextUp();
  let h = navbar() + `<main id="main" class="wrap" tabindex="-1">
  <h1 class="large">${esc(B.title || 'יסודות הרפואה הסינית')}</h1>
  <p class="sub">${esc(B.subtitle || '')}</p>
  ${remoteUpd ? `<p class="banner" role="status">יש עדכון תוכן חדש (${esc(remoteUpd.date || '')})${remoteUpd.notes ? `: ${esc(remoteUpd.notes)}` : ''}. <button class="btn tint sm" data-set="remote">להתקין עכשיו</button><span class="status" id="packStatus" aria-live="polite"></span></p>` : ''}
  <section class="hero" aria-labelledby="hero-h">
    <div class="hero-ring">${ring(T.learned, T.chapters, 92, `${T.learned} מתוך ${T.chapters} פרקים נלמדו`)}<span class="hero-n num"><b>${nf.format(T.learned)}</b><small>מתוך ${nf.format(T.chapters)}</small></span></div>
    <div class="hero-tx">${nx ? `<span class="eyebrow">ממשיכים מכאן</span><h2 id="hero-h">${nx.label === 'מבוא' ? '' : 'פרק ' + nx.num + ': '}${esc(nx.he)}</h2>
      <div class="acts">${nx.ready ? `<a class="btn fill" href="#summary-${nx.num}">לקרוא את התקציר</a><a class="btn tint" href="#quiz-${nx.num}">שאלות לתרגול</a>` : `<span class="soon">התקציר של הפרק הזה בהכנה</span>`}</div>`
      : `<h2 id="hero-h">סיימת את כל הפרקים</h2>`}</div>
  </section>
  <div class="stats"><div class="stat"><span class="sl">פרקים שלמדתי</span><b class="num">${nf.format(T.learned)} <small>מתוך ${nf.format(T.chapters)}</small></b></div><div class="stat"><span class="sl">שאלות שידעתי</span><b class="num">${nf.format(T.qK)} <small>מתוך ${nf.format(T.qT)}</small></b></div></div>
  <nav class="chips" aria-label="מעבר לחלק בספר">${B.parts.map(p => `<a href="#home" data-goto="part-${p.num}"><span class="num">${p.num}</span> ${esc(p.he)}</a>`).join('')}</nav>`;
  B.parts.forEach(p => {
    const pl = p.chapters.filter(c => state.learned[c.num]).length;
    h += `<section class="grp" id="part-${p.num}" aria-labelledby="ph-${p.num}"><div class="grp-h"><h2 id="ph-${p.num}">חלק ${p.num}: ${esc(p.he)}</h2><span class="num">${nf.format(pl)}/${nf.format(p.chapters.length)}</span></div><ul class="list">`;
    p.chapters.forEach(c => {
      const s = score(c.num), lv = level(c.num), done = !!state.learned[c.num];
      h += `<li class="row${done?' done':''}${c.ready?'':' idle'}">
        <div class="row-main">${check(c)}
          ${c.ready ? `<a class="row-link" href="#summary-${c.num}">` : `<div class="row-link">`}
            <span class="n num${c.label === 'מבוא' ? ' intro' : ''}">${c.label === 'מבוא' ? 'מבוא' : c.num}</span>
            <span class="row-tx"><span class="t">${esc(c.he)}</span><span class="m"><span class="en" translate="no" lang="en">${esc(c.en)}</span> · עמ' ${pages(c)}</span></span>
            ${lv && lv !== 'none' ? `<span class="pill ${lv}">ידעתי ${pf.format(s.pct/100)}</span>` : ''}
            ${c.ready ? `${CHEV}</a>` : `<span class="soon">בהכנה</span></div>`}
        </div>
        ${c.subs.length ? `<details class="subs" data-ch="${c.num}"><summary>${subsCount(c)} כותרות משנה</summary>${subsList(c)}</details>` : ''}
      </li>`;
    });
    h += `</ul></section>`;
  });
  return h + `</main>`;
}

registerScreen('home', { view: () => home() });
