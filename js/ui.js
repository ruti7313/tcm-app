/* Shared pieces of the interface. Every component is built here, once: screens call these and do not build their own. */
import { B, state, ui, app, loading, isAdmin, score, syncNote } from './core.js';

export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export const nf = new Intl.NumberFormat('he-IL');
export const pf = new Intl.NumberFormat('he-IL', { style: 'percent' });

/* ---------- icons ---------- */
export const CHEV = `<svg class="chev" width="8" height="14" viewBox="0 0 8 14" aria-hidden="true"><path d="M7 1 1 7l6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const CHECK = `<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="m2.5 7.5 3 3 6-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const GEAR = `<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/></svg>`;
export const PENCIL = `<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4"/></svg>`;

/* ---------- navigation bar, progress, chapter marks ---------- */
export function navbar(c, cur){
  if (!c) return `<header class="bar"><div class="bar-in"><span class="bar-t">${esc(B.title || 'יסודות הרפואה הסינית')}</span><span class="bar-sp"></span>${isAdmin() ? `<a class="btn tint sm" href="#admin">ניהול</a>` : ''}<a class="gear" href="#settings" aria-label="הגדרות ועדכונים">${GEAR}</a></div></header>${syncNotice()}`;
  return `<header class="bar"><div class="bar-in"><a class="back" href="#home">${CHEV}<span>כל הפרקים</span></a><span class="bar-t">${c.label === 'מבוא' ? 'מבוא' : 'פרק ' + c.num}</span><span class="bar-sp"></span></div>
  <nav class="seg" aria-label="מצב לימוד"><a href="#summary-${c.num}" ${cur==='summary'?'aria-current="page"':''}>תקציר</a><a href="#quiz-${c.num}" ${cur==='quiz'?'aria-current="page"':''}>שאלות</a></nav>${pline(c)}</header>${syncNotice()}`;
}
/* a message that must be seen on every screen */
export function syncNotice(){ return syncNote ? `<div class="notice"><p class="banner" role="status">${esc(syncNote)} <button class="btn tint" data-relogin="1">יש לי קוד חדש</button></p></div>` : ''; }
export function pline(c){
  const s = score(c.num);
  return s.total ? `<div class="pline" role="img" aria-label="ידעתי ${s.k}, לא ידעתי ${s.u}, מתוך ${s.total} שאלות בפרק"><i class="k" style="width:${100 * s.k / s.total}%"></i><i class="u" style="width:${100 * s.u / s.total}%"></i></div>` : '';
}
export function ring(v, max, size, label){
  const r = 15.9155, p = max ? Math.min(100, 100 * v / max) : 0;
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 36 36" role="img" aria-label="${label}"><circle class="trk" cx="18" cy="18" r="${r}"/>${p > 0 ? `<circle class="val" cx="18" cy="18" r="${r}" stroke-dasharray="${p} ${100 - p}" stroke-dashoffset="25"/>` : ''}</svg>`;
}
export function check(c){ const done = !!state.learned[c.num]; return `<span class="ck"><input type="checkbox" id="l-${c.num}" data-learn="${c.num}" ${done?'checked':''} aria-label="למדתי: ${esc(c.he)}"><span class="box" aria-hidden="true">${CHECK}</span></span>`; }
export function doneBox(c){ return `<div class="donebox"><label class="done-l">${check(c)}<span>סיימתי ללמוד את הפרק</span></label><a class="btn tint" href="#home">חזרה לכל הפרקים</a></div>`; }
export function chLabel(c){ return c.label === 'מבוא' ? `חלק ${c.part.num} · מבוא` : `חלק ${c.part.num} · פרק ${c.num}`; }
export function waitView(c, cur){ const err = loading[c.num] === 'err'; return navbar(c, cur) + `<main id="main" class="wrap" tabindex="-1"><p class="eyebrow">${chLabel(c)}</p><h1 class="large">${esc(c.he)}</h1><p class="card empty" aria-live="polite">${err ? 'לא הצלחתי לטעון את הפרק. אפשר לנסות לטעון שוב את קובץ התוכן בעמוד ההגדרות.' : 'טוען את הפרק…'}</p></main>`; }

/* ---------- figures ---------- */
export function figsHtml(fs){ return `<div class="figs">${fs.map(g => { const isFig = /^איור/.test(g.cap); const alt = isFig ? `${g.cap} מהספר` : g.cap; return `<figure${g.w > 900 && fs.length === 1 ? ' class="wide"' : ''}><button class="fig" data-fig="${esc(g.f)}" aria-label="הגדלה: ${esc(alt)}"><img src="${esc(g.d || 'figs/' + g.f)}" alt="${esc(alt)}" width="${Number(g.w) || ''}" height="${Number(g.h) || ''}" loading="lazy" decoding="async"></button><figcaption>${esc(g.cap)}</figcaption></figure>`; }).join('')}</div>`; }

/* ---------- light markdown for answers and summaries: paragraphs, "- " bullets, "1. " numbered, **bold** ---------- */
export function inl(t){ return esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); }
export function md(t){
  const lines = String(t || '').replace(/\r/g, '').split('\n'); let h = '', list = null, para = [];
  const flushP = () => { if (para.length) { h += `<p>${inl(para.join(' '))}</p>`; para = []; } };
  const flushL = () => { if (list) { h += `<${list.t}>${list.items.map(x => `<li>${inl(x)}</li>`).join('')}</${list.t}>`; list = null; } };
  for (const raw of lines) {
    const l = raw.trim(), b = l.match(/^[-•*]\s+(.*)/), n = l.match(/^\d+[.)]\s+(.*)/);
    if (b || n) { flushP(); const t = b ? 'ul' : 'ol'; if (!list || list.t !== t) { flushL(); list = { t, items: [] }; } list.items.push((b || n)[1]); }
    else if (!l) { flushP(); flushL(); }
    else { if (list && /^\s{2,}/.test(raw)) { list.items[list.items.length - 1] += ' ' + l; continue; } flushL(); para.push(l); }
  }
  flushP(); flushL(); return h;
}

/* ---------- wording fixes (admin only) ---------- */
const EF = { q: [['q', 'שאלה'], ['a', 'תשובה'], ['m', 'הסבר מורחב']], u: [['title_he', 'כותרת'], ['summary_he', 'תקציר']] };
export function editBtn(kind, id){ return isAdmin() ? `<button class="edit-b" data-edit="${kind}" data-eid="${esc(id)}" aria-label="עריכת הניסוח">${PENCIL}</button>` : ''; }
export function editForm(kind, id, obj, num){
  if (!ui.edit || ui.edit.kind !== kind || ui.edit.id !== id) return '';
  return `<form class="edit-f" data-kind="${kind}" data-eid="${esc(id)}" data-num="${esc(num)}">${EF[kind].map(([f, l]) => (f === 'm' && !obj.m && !obj.a) ? '' : `<label class="lbl">${l}</label><textarea class="inp ta" name="${f}" rows="${f === 'q' || f === 'title_he' ? 2 : 6}">${esc(obj[f] || '')}</textarea>`).join('')}
  <p class="muted">לרשימה: כל פריט בשורה נפרדת שמתחילה ב-"- " או "1. ". התיקון מגיע לכל הלומדות בפתיחה הבאה של האפליקציה.</p>
  <div class="acts"><button class="btn fill" type="submit">שמירה</button><button class="btn tint" type="button" data-edit="cancel">ביטול</button></div><p class="status" aria-live="polite"></p></form>`;
}

/* ---------- after every render: page title, focus, and the title that fades into the bar ---------- */
let lastSig = '';
export function afterRender(r){
  document.title = r.view === 'home' ? (B.title || 'יסודות הרפואה הסינית') : r.view === 'settings' ? 'הגדרות ועדכונים' : r.view === 'admin' ? 'ניהול' : `פרק ${r.c.num}: ${r.c.he} · ${r.view === 'quiz' ? 'שאלות' : 'תקציר'}`;
  const sig = r.view + (r.c ? r.c.num : '');
  if (lastSig && sig !== lastSig) document.getElementById('main')?.focus({ preventScroll: true });
  lastSig = sig;
  ui.io?.disconnect();
  const h1 = app.querySelector('h1.large');
  if (h1 && 'IntersectionObserver' in window) { ui.io = new IntersectionObserver(([en]) => document.documentElement.classList.toggle('scrolled', !en.isIntersecting), { rootMargin: '-60px 0px 0px 0px' }); ui.io.observe(h1); }
}

/* ---------- once, when the app starts: the figure lightbox and the skip link ---------- */
export function initUi(){
  (function lightbox(){
    const lb = document.getElementById('lb');
    lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-modal', 'true'); lb.setAttribute('aria-label', 'איור מוגדל');
    const x = document.createElement('button'); x.className = 'lb-x'; x.setAttribute('aria-label', 'סגירת האיור'); x.textContent = '×'; lb.prepend(x);
    let opener = null;
    new MutationObserver(() => { if (lb.hidden) { opener?.focus(); } else { x.focus(); } }).observe(lb, { attributes: true, attributeFilter: ['hidden'] });
    const big = lb.querySelector('img'), scroller = document.createElement('div');
    scroller.className = 'lb-scroll'; big.replaceWith(scroller); scroller.append(big);
    const zoom = on => { lb.classList.toggle('zoomed', on); scroller.scrollTo(0, 0); };       // full size: scroll inside the frame to move around
    ui.openFig = (btn) => { opener = btn; const im = btn.querySelector('img'); big.src = im.src; big.alt = im.alt; zoom(false); lb.hidden = false; };
    lb.addEventListener('click', e => { if (e.target === big) zoom(!lb.classList.contains('zoomed')); else lb.hidden = true; });
  })();
  document.querySelector('[data-skip]').addEventListener('click', e => { e.preventDefault(); document.getElementById('main')?.focus(); });
}
