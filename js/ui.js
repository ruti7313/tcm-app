/* Shared pieces of the interface. Every component is built here, once: screens call these and do not build their own.
   The class names these functions produce are listed at the top of css/components.css; together they are the contract.
   Most functions here only turn the values they get into markup. The few that read the app's state say so. */
import { B, ALL, state, ui, app, loading, isAdmin, score, syncNote } from './core.js';

export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export const nf = new Intl.NumberFormat('he-IL');
export const pf = new Intl.NumberFormat('he-IL', { style: 'percent' });
/* { href: '#home', disabled: true, 'data-x': 1 } -> ' href="#home" disabled data-x="1"' */
const attrsOf = o => Object.entries(o || {}).map(([k, v]) => (v === false || v == null) ? '' : v === true ? ` ${k}` : ` ${k}="${esc(v)}"`).join('');
const share = (v, max) => max ? Math.min(100, 100 * v / max) : 0;

/* ---------- icons ---------- */
export const CHEV = `<svg class="chev" width="8" height="14" viewBox="0 0 8 14" aria-hidden="true"><path d="M7 1 1 7l6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const CHECK = `<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="m2.5 7.5 3 3 6-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const PENCIL = `<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4"/></svg>`;
/* line icons on a 24 grid. The page reads right to left: "back" points right, "go" and "next" point left */
const ICONS = {
  back: '<path d="m9 18 6-6-6-6"/>',
  next: '<path d="m15 18-6-6 6-6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  go: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  redo: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5"/>',
  flip: '<path d="M21 12a9 9 0 0 0-15-6.7L3 8M3 3v5h5M3 12a9 9 0 0 0 15 6.7l3-2.7M21 21v-5h-5"/>',
  pin: '<path d="M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
  clinic: '<path d="M11 2v2M5 2v2M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1M8 15a6 6 0 0 0 12 0v-3"/><circle cx="20" cy="10" r="2"/>',
  zoom: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
  pencil: '<path d="M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
  alert: '<path d="M12 8v5M12 16.5v.5"/><circle cx="12" cy="12" r="9"/>',
  info: '<path d="M12 11v6M12 7.5V7"/><circle cx="12" cy="12" r="9"/>',
  clock: '<path d="M12 7v5l3 2"/><circle cx="12" cy="12" r="9"/>',
  gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
};
export function icon(name){ return `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`; }

/* ---------- buttons and tags ---------- */
/* A pill button. kind: fill (primary) / tint (secondary) / milk / ghost / soft (grey, inside a card) / danger.
   orb: an icon in a gradient circle, at the start, or at the end with trail. A link when href is given, otherwise a button. */
export function button(label, { kind = 'fill', href, orb, trail, ic, sm, big, wide, attrs } = {}){
  const cls = ['btn', kind, sm && 'sm', big && 'big', wide && 'wide', orb && (trail ? 'trail' : 'lead')].filter(Boolean).join(' ');
  const circle = orb ? `<span class="orb${big ? '' : ' sm'}">${icon(orb)}</span>` : '';
  const inner = `${trail ? '' : circle}${ic && !trail ? icon(ic) : ''}<span>${esc(label)}</span>${ic && trail ? icon(ic) : ''}${trail ? circle : ''}`;
  return href ? `<a class="${cls}" href="${esc(href)}"${attrsOf(attrs)}>${inner}</a>` : `<button class="${cls}"${attrsOf({ type: 'button', ...attrs })}>${inner}</button>`;
}
/* A pill that opens the device's file chooser: the button, as a label that holds the file input */
export function fileBtn(label, { id, kind = 'fill', wide } = {}){
  return `<label class="btn ${kind}${wide ? ' wide' : ''} file"><span>${esc(label)}</span><input type="file" id="${esc(id)}"></label>`;
}
/* A round button that holds only an icon, so it always gets a spoken label. kind: glass / ink / orb / plain / '' (white) */
export function roundBtn(name, label, { kind = 'glass', href, cls = '', attrs } = {}){
  const c = ['rbtn', kind, cls].filter(Boolean).join(' ');
  return href ? `<a class="${c}" href="${esc(href)}" aria-label="${esc(label)}"${attrsOf(attrs)}>${icon(name)}</a>` : `<button class="${c}" aria-label="${esc(label)}"${attrsOf({ type: 'button', ...attrs })}>${icon(name)}</button>`;
}
/* kind: '' / dash / ink / on-bg / k / mid / u */
export function tag(text, kind = ''){ return `<span class="tag${kind ? ' ' + kind : ''}">${esc(text)}</span>`; }
/* "knew 92%" with a small ring. lv is the chapter's level from core: hi / mid / lo */
export function scoreTag(pct, lv){
  const kind = { hi: 'k', mid: 'mid', lo: 'u' }[lv] || 'mid';
  return `<span class="tag ${kind} num">${ring(pct, 100, 14, '', { thick: true })}ידעתי ${pf.format(pct / 100)}</span>`;
}

/* ---------- the floating bar, the view switch ---------- */
/* start and end are markup (buttons); title and sub are text; below is markup under the row (the view switch) */
export function topBar({ start = '', title = '', sub = '', end = '', below = '' } = {}){
  const name = title ? `<div class="bar-t"><b>${esc(title)}</b>${sub ? `<small class="num">${esc(sub)}</small>` : ''}</div>` : '';
  return `<header class="bar"><div class="bar-in"><div class="bar-r"><div class="bar-s">${start}</div>${name}<div class="bar-e">${end}</div></div>${below}</div></header>`;
}
export function backBtn(label = 'כל הפרקים', href = '#home'){
  return `<a class="back" href="${esc(href)}" aria-label="חזרה: ${esc(label)}"><span class="rbtn glass">${icon('back')}</span><span class="bar-l">${esc(label)}</span></a>`;
}
/* summary / questions. s (optional) is the chapter's score, drawn as a thin line under "questions" */
export function viewSwitch(num, cur, s){
  const mini = s && s.total ? scoreBar(s, { mini: true }) : '';
  const tab = (view, name, extra = '') => `<a href="#${view}-${esc(num)}"${cur === view ? ' aria-current="page"' : ''}><span>${name}</span>${extra}</a>`;
  return `<nav class="seg" aria-label="מצב לימוד">${tab('summary', 'תקציר')}${tab('quiz', 'שאלות', mini)}</nav>`;
}
/* reads the app's state. Without a chapter: the home bar. With one: back, the chapter's name and the view switch */
export function navbar(c, cur){
  if (!c) return topBar({ title: B.title || 'יסודות הרפואה הסינית', end: (isAdmin() ? button('ניהול', { kind: 'ghost', sm: true, href: '#admin' }) : '') + roundBtn('gear', 'הגדרות ועדכונים', { href: '#settings' }) }) + syncNotice();
  return topBar({ start: backBtn(), title: c.he, sub: c.label === 'מבוא' ? 'מבוא' : 'פרק ' + c.num, below: viewSwitch(c.num, cur, score(c.num)) }) + syncNotice();
}

/* ---------- the stacked card ---------- */
/* n: the large numeral. spoken: what a screen reader says in its place ("chapter 3"), read before the title.
   behind: the numerals on the two cards behind it. level: 1 on a chapter page, 2 on the home page.
   The card carries data-head: while it is on the screen the bar stays loose (see watchHead). */
export function stackCard({ n = '', spoken = '', behind = [], eyebrow = '', title, en = '', body = '', level = 2, id = 'stack-h' }){
  const backs = [1, 0].map(i => `<div class="stack-b glass">${behind[i] != null ? `<span class="num">${esc(behind[i])}</span>` : ''}</div>`).join('');
  const numeral = n !== '' ? `<span class="stack-n num"${spoken ? ' aria-hidden="true"' : ''}>${esc(n)}</span>` : '';
  const heading = `<h${level} id="${id}">${spoken ? `<span class="vh">${esc(spoken)}: </span>` : ''}${esc(title)}</h${level}>`;
  return `<section class="stack" data-head aria-labelledby="${id}"><div aria-hidden="true">${backs}</div>
    <div class="stack-c glass milk"><div class="stack-h">${numeral}<div>${eyebrow ? `<span class="eyebrow">${esc(eyebrow)}</span>` : ''}${heading}${en ? `<span class="en" translate="no" lang="en" dir="ltr">${esc(en)}</span>` : ''}</div></div>${body}</div>
  </section>`;
}
/* reads the app's state: what a chapter's stacked card shows besides its name. The numeral (an introduction has
   none), how it is spoken, and the numerals of the two chapters after it, for the cards behind */
export function chapterNums(c){
  const isIntro = x => x.label === 'מבוא', at = ALL.indexOf(c);
  return { n: isIntro(c) ? '' : c.num, spoken: isIntro(c) ? '' : `פרק ${c.num}`, behind: ALL.slice(at + 1, at + 3).map(x => isIntro(x) ? null : x.num) };
}
/* reads the app's state: the header of a chapter page, with its score and the view switch */
export function chapterHead(c, cur){
  return stackCard({ ...chapterNums(c), eyebrow: `חלק ${c.part.num}: ${c.part.he}`, title: c.he, en: c.en, level: 1, body: scoreBar(score(c.num), { labels: true }) + viewSwitch(c.num, cur) });
}
/* the top of practice, where there is no bar. top: markup across the top (the strip of the set). start: markup at the
   start of the row (the way out). title and sub are text */
export function practiceBar({ top = '', start = '', title, sub = '' }){
  return `<header class="pbar">${top}${start}<div class="pbar-t"><h1>${esc(title)}</h1>${sub ? `<p class="num">${esc(sub)}</p>` : ''}</div></header>`;
}

/* ---------- progress ---------- */
/* tracks with a knob, side by side on one glass. list: [{ label, value, max }] */
export function meters(list){
  const one = m => `<div class="meter"><div class="meter-l"><span>${esc(m.label)}</span><b class="num">${nf.format(m.value)} <small>מתוך ${nf.format(m.max)}</small></b></div>
    <div class="meter-t" role="img" aria-label="${esc(m.label)}: ${m.value} מתוך ${m.max}"><i style="width:${share(m.value, m.max)}%"></i></div></div>`;
  return `<div class="meters glass">${list.map(one).join('')}</div>`;
}
/* knew / did not know, in two colours. s: { k, u, total }. labels: the three figures above the line. mini: the thin line in the view switch */
export function scoreBar(s, { labels, mini } = {}){
  if (!s.total) return '';
  const open = s.total - s.k - s.u, part = n => pf.format(n / s.total);
  const line = `<div class="pline${mini ? ' mini' : ''}" role="img" aria-label="ידעתי ${s.k}, לא ידעתי ${s.u}, מתוך ${s.total} שאלות בפרק"><i class="k" style="width:${share(s.k, s.total)}%"></i><i class="u" style="width:${share(s.u, s.total)}%"></i></div>`;
  return labels ? `<div class="pline-l num" aria-hidden="true"><span class="k">ידעתי ${part(s.k)}</span><span class="u">לא ידעתי ${part(s.u)}</span><span class="o">לא סימנתי ${part(open)}</span></div>${line}` : line;
}
export function pline(c){ return scoreBar(score(c.num)); }             // reads the app's state
/* one segment per question of the set. marks: 'k' / 'u' / '' for each; pos: the current one.
   With jump the segments are buttons (data-jump), otherwise the strip is a picture with one spoken label. */
export function strip(marks, pos, { jump } = {}){
  const names = { k: ', ידעתי', u: ', לא ידעתי' };
  if (jump) return `<div class="strip" role="group" aria-label="מעבר לשאלה במנה">${marks.map((m, j) => `<button class="${m || ''}" data-jump="${j}" aria-current="${j === pos}" aria-label="שאלה ${j + 1}${names[m] || ''}"></button>`).join('')}</div>`;
  const k = marks.filter(m => m === 'k').length, u = marks.filter(m => m === 'u').length;
  return `<div class="strip" role="img" aria-label="שאלה ${pos + 1} מתוך ${marks.length}. ידעתי ${k}, לא ידעתי ${u}">${marks.map((m, j) => `<i class="${[m, j === pos && 'cur'].filter(Boolean).join(' ')}"></i>`).join('')}</div>`;
}
/* thick: the small ring inside a tag, drawn as a filled band so it reads at 14 pixels */
export function ring(v, max, size, label, { thick } = {}){
  const r = thick ? 13 : 15.9155, p = share(v, max);
  return `<svg class="ring${thick ? ' thick' : ''}" width="${size}" height="${size}" viewBox="0 0 36 36" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'}><circle class="trk" cx="18" cy="18" r="${r}"/>${p > 0 ? `<circle class="val" cx="18" cy="18" r="${r}" pathLength="100" stroke-dasharray="${p} ${100 - p}" stroke-dashoffset="25"/>` : ''}</svg>`;
}
/* a number with a progress ring around it */
export function ringNum(n, v, max, label){ return `<span class="ringed">${ring(v, max, 44, label)}<b class="num" aria-hidden="true">${esc(n)}</b></span>`; }

/* ---------- a part of the book and its chapters ---------- */
/* p: { num, he }. rows: the markup of its chapters (chapterItem). Closed it is a pill, open it holds the list */
export function partBox(p, { learned, total, open, rows }){
  return `<details class="part glass" id="part-${esc(p.num)}" data-part="${esc(p.num)}"${open ? ' open' : ''}>
    <summary class="part-h">${ringNum(p.num, learned, total, '')}<h2 class="part-t" id="ph-${esc(p.num)}"><span class="vh">חלק ${esc(p.num)}: </span>${esc(p.he)}</h2><span class="part-c num">${nf.format(learned)} מתוך ${nf.format(total)}</span>${icon('down')}</summary>
    <ul class="chaps" aria-labelledby="ph-${esc(p.num)}">${rows}</ul></details>`;
}
/* the round "I learned this chapter" checkbox. core saves the change of any input with data-learn */
export function checkMark({ num, done, label }){
  return `<span class="ck"><input type="checkbox" id="l-${esc(num)}" data-learn="${esc(num)}" ${done ? 'checked' : ''} aria-label="למדתי: ${esc(label)}"><span class="box" aria-hidden="true">${CHECK}</span></span>`;
}
export function check(c){ return checkMark({ num: c.num, done: !!state.learned[c.num], label: c.he }); }      // reads the app's state
/* c: a chapter from the index ({ num, he, en, pages, ready }). done: learned. next: "continue from here".
   pct and lv: the share of questions she knew and its level (hi / mid / lo), when she answered any */
export function chapterItem(c, { done, next, pct, lv } = {}){
  const facts = `<span class="chap-f">${pct != null && lv ? scoreTag(pct, lv) : ''}<span class="pg">עמ' <span class="num" dir="ltr">${esc(c.pages[0])}–${esc(c.pages[1])}</span></span></span>`;
  const text = `<span class="chap-tx"><b>${esc(c.he)}</b>${next ? `<span class="chap-next">ממשיכים מכאן</span>` : ''}<span class="en" translate="no" lang="en" dir="ltr">${esc(c.en)}</span>${facts}</span>`;
  const body = c.ready
    ? `<a class="chap-link" href="#summary-${esc(c.num)}">${text}<span class="rbtn orb" aria-hidden="true">${icon('go')}</span></a>`
    : `<div class="chap-link">${text}${tag('בהכנה', 'dash')}</div>`;
  return `<li class="chap${next ? ' next' : ''}${c.ready ? '' : ' idle'}">${checkMark({ num: c.num, done, label: c.he })}${body}</li>`;
}
export function chLabel(c){ return c.label === 'מבוא' ? `חלק ${c.part.num} · מבוא` : `חלק ${c.part.num} · פרק ${c.num}`; }
/* reads the app's state: shown while a chapter is loading, or when it failed to load */
export function waitView(c, cur){ const err = loading[c.num] === 'err'; return navbar(c, cur) + `<main id="main" class="wrap" tabindex="-1"><p class="eyebrow">${chLabel(c)}</p><h1 class="large">${esc(c.he)}</h1><p class="card empty" aria-live="polite">${err ? 'לא הצלחתי לטעון את הפרק. אפשר לנסות לטעון שוב את קובץ התוכן בעמוד ההגדרות.' : 'טוען את הפרק…'}</p></main>`; }

/* ---------- summary: a unit and what it holds ---------- */
/* i: the unit's place (from 0), total: units in the chapter. body: markup. page: the page in the book, shown small at the end;
   ref: the unit's id in the content files, shown beside it (for the admin). Both read left to right ("44–45").
   edit and form: the admin's pencil and form (editBtn, editForm) */
export function unitCard({ i, total, title, body = '', page = '', ref = '', edit = '', form = '' }){
  const ltr = text => `<span dir="ltr">${esc(text)}</span>`;
  const end = [page && `עמ' ${ltr(page)}`, ref && ltr(ref)].filter(Boolean).join(' · ');
  return `<article class="card ucard" id="u${i}" aria-labelledby="uh${i}"><span class="tag ink ucard-n num">${nf.format(i + 1)} מתוך ${nf.format(total)}</span>
    <div class="ucard-h"><h2 id="uh${i}">${esc(title)}</h2>${edit}</div>${form}${body}${end ? `<span class="pg num">${end}</span>` : ''}</article>`;
}
/* running text from the light markdown of the content files */
export function prose(text){ return `<div class="prose">${md(text)}</div>`; }
export function pointList(items){ return `<ul class="pts">${items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`; }
export function noteBox(items, title = 'לזכור'){ return `<div class="note"><span class="orb sm" aria-hidden="true">${icon('pin')}</span><b>${esc(title)}</b>${pointList(items)}</div>`; }
export function clinicBox(text){ return `<div class="clinic"><span class="orb sm" aria-hidden="true">${icon('clinic')}</span><div><b>בקליניקה</b><p>${esc(text)}</p></div></div>`; }
/* tb: { header: [..], rows: [[..]] } */
export function dataTable(tb){
  const cells = (cell, row) => row.map(x => `<${cell}>${esc(x)}</${cell.split(' ')[0]}>`).join('');
  return `<div class="tbl"><table><thead><tr>${cells('th scope="col"', tb.header)}</tr></thead><tbody>${tb.rows.map(r => `<tr>${cells('td', r)}</tr>`).join('')}</tbody></table></div>`;
}
/* fs: [{ f, d, cap, w, h }]. Every figure opens enlarged when pressed (initUi) */
export function figsHtml(fs){ return `<div class="figs">${fs.map(g => { const isFig = /^איור/.test(g.cap); const alt = isFig ? `${g.cap} מהספר` : g.cap; return `<figure${g.w > 900 && fs.length === 1 ? ' class="wide"' : ''}><button class="fig" data-fig="${esc(g.f)}" aria-label="הגדלה: ${esc(alt)}"><img src="${esc(g.d || 'figs/' + g.f)}" alt="${esc(alt)}" width="${Number(g.w) || ''}" height="${Number(g.h) || ''}" loading="lazy" decoding="async"><span class="fig-z" aria-hidden="true">${icon('zoom')}</span></button><figcaption>${esc(g.cap)}</figcaption></figure>`; }).join('')}</div>`; }
/* q: { en, source } */
export function quoteBox(q){ return `<blockquote class="quote" lang="en" dir="ltr">“${esc(q.en)}”<cite>${esc(q.source)}</cite></blockquote>`; }
/* terms: [{ he, pinyin, en }] */
export function wordTags(terms){
  const origin = t => t.pinyin ? ` <span class="en" translate="no" lang="zh-Latn">${esc(t.pinyin)}</span>` : t.en ? ` <span class="en" translate="no" lang="en">${esc(t.en)}</span>` : '';
  return `<div class="words">${terms.map(t => `<span class="word">${esc(t.he)}${origin(t)}</span>`).join('')}</div>`;
}
/* an acupuncture point: its code and names, then the sections the content gives for it */
export function pointBox(pt){
  const has = list => !!(list && list.length);
  const text = (title, s) => s ? `<h3>${title}</h3><p>${esc(s)}</p>` : '';
  const list = (title, items) => has(items) ? `<h3>${title}</h3>${pointList(items)}` : '';
  return `<div class="apoint"><div class="apoint-h"><span class="tag ink num" translate="no" dir="ltr">${esc(pt.code)}</span><b translate="no" lang="zh-Latn">${esc(pt.pinyin || '')}</b>${pt.name_en ? `<span class="en" lang="en">${esc(pt.name_en)}</span>` : ''}</div>
  ${text('מיקום', pt.location_he)}${list('אופי', pt.nature_he)}${list('פעולות', pt.actions_he)}${list('התוויות', pt.indications_he)}${text('דיקור', pt.needling_he)}</div>`;
}
/* the links to the units. Folded above the units on a phone; with side it is the list beside them on a wide screen.
   Both are shown or hidden by the css, so a page includes the two. cur: the place of the unit being read, if known */
export function unitList(units, num, { side, open, cur } = {}){
  const links = `<ol>${units.map((u, i) => `<li><a href="#summary-${esc(num)}" data-goto="u${i}"${i === cur ? ' aria-current="true"' : ''}><i class="num">${nf.format(i + 1)}</i><span>${esc(u.title_he)}</span></a></li>`).join('')}</ol>`;
  const title = units.length === 1 ? 'יחידה אחת בפרק' : `${nf.format(units.length)} יחידות בפרק`;
  return side
    ? `<nav class="ulist side glass" aria-label="יחידות בפרק"><b class="num">${title}</b>${links}</nav>`
    : `<details class="ulist glass"${open ? ' open' : ''}><summary><span class="num">${title}</span>${icon('down')}</summary>${links}</details>`;
}
/* "I finished the chapter", and the way back */
export function doneRow({ num, done, label }){
  return `<div class="donebox glass milk"><label class="done-l">${checkMark({ num, done, label })}<span>סיימתי ללמוד את הפרק</span></label></div>${button('חזרה לכל הפרקים', { kind: 'ghost', wide: true, href: '#home' })}`;
}
export function doneBox(c){ return doneRow({ num: c.num, done: !!state.learned[c.num], label: c.he }); }         // reads the app's state

/* ---------- questions ---------- */
/* A card with two faces; front and back are markup. Without back the card has one face and does not turn.
   on: the back is showing. turn: play the turn once, for a card that is drawn already turned. The hidden face is
   inert, so the keyboard and screen readers skip it. fit: the card fills the window between the top of practice
   and the floating buttons, and long text scrolls inside it. tap: the card shows it can be pressed anywhere */
export function flipCard({ front, back, on, turn, fit, tap, label = 'שאלה' }){
  const two = back != null;
  on = two && on;
  const cls = ['flip', on && 'on', on && turn && 'turn', fit && 'fit', tap && 'tap'].filter(Boolean).join(' ');
  return `<section class="${cls}" aria-live="polite" aria-label="${esc(label)}"><div class="flip-in">
    <div class="card flip-f"${on ? ' inert' : ''}>${front}</div>${two ? `<div class="card flip-b"${on ? '' : ' inert'}>${back}</div>` : ''}</div></section>`;
}
/* turns a card that is on the page, without drawing the screen again: the css animates the turn */
export function turnCard(card, on){
  card.classList.remove('turn');
  card.classList.toggle('on', on);
  card.querySelector('.flip-f').inert = on;
  card.querySelector('.flip-b').inert = !on;
}
export function flipHint(text = 'אפשר גם להקיש על הקלף'){ return `<p class="flip-hint">${icon('flip')}${esc(text)}</p>`; }
/* a longer explanation that opens in place. html is markup */
export function extraBox(html, label = 'הסבר מורחב'){ return `<details class="extra"><summary class="btn soft sm"><span>${esc(label)}</span>${icon('down')}</summary><div class="prose">${html}</div></details>`; }
/* multiple choice. i: the question's place (data-i). correct: the right option. pick: the learner's choice.
   done: the answer is showing, so the options no longer respond */
export function choiceList({ i, options, correct, pick, done }){
  const letters = 'אבגדהו';
  const one = (text, j) => {
    const result = !done ? '' : j === correct ? 'ok' : j === pick ? 'bad' : 'dim';
    const spoken = { ok: '<span class="vh">, התשובה הנכונה</span>', bad: '<span class="vh">, הבחירה שלך</span>' }[result] || '';
    const sign = { ok: `<span class="orb sm" aria-hidden="true">${icon('check')}</span>`, bad: `<span class="orb sm" aria-hidden="true">${icon('x')}</span>` }[result] || '';
    return `<button class="choice${result && ' ' + result}" data-opt="${j}" data-i="${esc(i)}"${done ? ' aria-disabled="true"' : ''}><b aria-hidden="true">${letters[j] || j + 1}</b><span>${esc(text)}</span>${spoken}${sign}</button>`;
  };
  return `<div class="choices" role="group" aria-label="תשובות אפשריות">${options.map(one).join('')}</div>`;
}
/* the answer as a speech bubble. kind: '' / ok / bad colours the label. html is markup */
export function replyBox({ label = 'תשובה', kind = '', html }){ return `<div class="reply${kind ? ' ' + kind : ''}"><b>${esc(label)}</b>${html}</div>`; }
/* "knew it" and "did not know". i: the question's place. mark: the mark it has now ('k' / 'u' / '') */
export function markBtns({ i, mark }){
  const one = (v, name, ic) => `<button class="mark ${v} glass" data-mark="${esc(i)}" data-v="${v}" aria-pressed="${mark === v}"><i aria-hidden="true">${icon(ic)}</i><span>${name}</span></button>`;
  return one('k', 'ידעתי', 'check') + one('u', 'לא ידעתי', 'x');
}
/* previous · "question 3 of 15" · next. pos counts from 0. toEnd: "next" also works on the last one,
   when something comes after it (the end of the set) */
export function stepRow({ pos, total, noun = 'שאלה', toEnd }){
  return `<div class="steps">${button('הקודמת', { kind: 'ghost', sm: true, ic: 'back', attrs: { 'data-step': -1, disabled: pos <= 0 } })}<span class="steps-p num">${noun} ${nf.format(pos + 1)} <small>מתוך ${nf.format(total)}</small></span>${button('הבאה', { kind: 'ghost', sm: true, ic: 'next', trail: true, attrs: { 'data-step': 1, disabled: !toEnd && pos >= total - 1 } })}</div>`;
}
/* the floating action area at the bottom. html: one button, or two with two. note: a line of text above them */
export function dock(html, { two, note } = {}){
  return `<div class="dock${two ? ' two' : ''}"><div class="dock-in">${note ? `<p class="dock-note num">${esc(note)}</p>` : ''}${html}</div></div>`;
}
/* the end of a set. action: markup for a button under the figures (repeat the ones she did not know) */
export function setResult({ title, k, u, open = 0, total, action = '' }){
  const bubble = (cls, n, name) => n || cls === 'k' ? `<div class="${cls}"><b>${nf.format(n)}</b>${name}</div>` : '';
  return `<section class="result glass" aria-live="polite">${tag(title, 'on-bg')}
    <p class="result-n num"><b>${nf.format(k)}</b><small>מתוך ${nf.format(total)}</small></p><p class="result-c">שאלות שידעתי</p>
    <div class="result-b num">${bubble('k', k, 'ידעתי')}${bubble('u', u, 'לא ידעתי')}${bubble('o', open, 'לא סימנתי')}</div>${action}</section>`;
}

/* ---------- messages and forms ---------- */
/* kind: '' (news: something to download) / ok / err / info / wait (loading). action: markup for a button.
   status: the id of a line under the text, for the progress and the outcome of the action.
   Announced to screen readers when it appears */
export function message({ title = '', text = '', kind = '', ic, action = '', status = '' }){
  const sign = ic || { ok: 'check', err: 'alert', info: 'info', wait: 'clock' }[kind] || 'download';
  const line = status ? `<p class="status banner-st" id="${esc(status)}" aria-live="polite"></p>` : '';
  return `<div class="banner${kind ? ' ' + kind : ''}" role="status"><span class="orb" aria-hidden="true">${icon(sign)}</span><div class="banner-tx">${title ? `<b>${esc(title)}</b>` : ''}<span>${esc(text)}</span></div>${action}${line}</div>`;
}
/* reads the app's state: a message that must be seen on every screen */
export function syncNotice(){ return syncNote ? `<div class="notice">${message({ kind: 'err', text: syncNote, action: button('יש לי קוד חדש', { kind: 'tint', sm: true, attrs: { 'data-relogin': 1 } }) })}</div>` : ''; }
/* a labelled text field; with area, a text box */
export function field({ id, label, name = id, value = '', area, attrs }){
  const control = area
    ? `<textarea class="inp ta" id="${esc(id)}" name="${esc(name)}"${attrsOf(attrs)}>${esc(value)}</textarea>`
    : `<input class="inp" id="${esc(id)}" name="${esc(name)}" value="${esc(value)}"${attrsOf(attrs)}>`;
  return `<label class="lbl" for="${esc(id)}">${esc(label)}</label>${control}`;
}
/* a select menu. options: [[value, text]]. label is spoken, not shown */
export function selectMenu({ name, label, options, value, attrs }){
  return `<label class="sel"><span class="vh">${esc(label)}</span><select data-sel="${esc(name)}"${attrsOf(attrs)}>${options.map(([v, text]) => `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(text)}</option>`).join('')}</select></label>`;
}
/* a question asked in place before something that cannot be undone. yes and no: { label, attrs } */
export function confirmBox({ text, yes, no }){
  return `<div class="ask" role="group" aria-label="${esc(text)}"><p>${esc(text)}</p><div class="acts">${button(yes.label, { kind: 'danger', sm: true, attrs: yes.attrs })}${button(no.label, { kind: 'tint', sm: true, attrs: no.attrs })}</div></div>`;
}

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

/* ---------- after every render: page title, focus, and the bar ---------- */
/* A page with a head starts with a loose bar: only its buttons, over the backdrop. As soon as the head reaches
   those buttons, the bar turns into glass and shows the title and the view switch (html.scrolled), so its white text
   never sits on a light surface. The head is the first of: the "code stopped working" notice, the element that
   carries data-head (the header card, or a plain title). A page without a head always shows the full bar.
   render() calls this through afterRender; a page drawn any other way calls it itself. */
const HEAD_GAP = 4;                       // the head counts as "reached the bar" this many pixels before it touches the buttons
let pageHead = null, headWatched = false;
function checkHead(){
  if (!pageHead) return;
  const row = app.querySelector('.bar-r');
  const line = row ? row.getBoundingClientRect().bottom + HEAD_GAP : 0;
  document.documentElement.classList.toggle('scrolled', pageHead.getBoundingClientRect().top < line);
}
export function watchHead(){
  const root = document.documentElement;
  if (!headWatched) {
    headWatched = true;
    window.addEventListener('scroll', checkHead, { passive: true });
    window.addEventListener('resize', checkHead, { passive: true });
  }
  pageHead = app.querySelector('.notice .banner, [data-head]');
  root.classList.toggle('has-head', !!pageHead);
  if (pageHead) checkHead(); else root.classList.add('scrolled');
}
let lastSig = '';
export function afterRender(r){
  document.title = r.view === 'home' ? (B.title || 'יסודות הרפואה הסינית') : r.view === 'settings' ? 'הגדרות ועדכונים' : r.view === 'admin' ? 'ניהול' : `פרק ${r.c.num}: ${r.c.he} · ${r.view === 'quiz' ? 'שאלות' : 'תקציר'}`;
  const sig = r.view + (r.c ? r.c.num : '');
  if (lastSig && sig !== lastSig) document.getElementById('main')?.focus({ preventScroll: true });
  lastSig = sig;
  watchHead();
}

/* ---------- once, when the app starts: the figure lightbox and the skip link ---------- */
/* Any .fig on the page opens here enlarged. Pressing the figure again shows it at full size, to scroll around in;
   the close button, a press outside the figure and Escape close it, and the focus returns to the figure. */
function lightbox(){
  const lb = document.createElement('div');
  lb.id = 'lb'; lb.className = 'lb'; lb.hidden = true;
  lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-modal', 'true'); lb.setAttribute('aria-label', 'איור מוגדל');
  lb.innerHTML = `${roundBtn('x', 'סגירת האיור', { kind: 'ink', cls: 'lb-x' })}<div class="lb-scroll"><img alt=""></div>`;
  document.body.append(lb);
  const x = lb.querySelector('.lb-x'), big = lb.querySelector('img'), scroller = lb.querySelector('.lb-scroll');
  let opener = null;
  const zoom = on => { lb.classList.toggle('zoomed', on); scroller.scrollTo(0, 0); };       // full size: scroll inside the frame to move around
  const close = () => { if (lb.hidden) return; lb.hidden = true; opener?.focus(); };
  const open = fig => { opener = fig; const im = fig.querySelector('img'); big.src = im.src; big.alt = im.alt; zoom(false); lb.hidden = false; x.focus(); };
  document.addEventListener('click', e => { const fig = e.target.closest?.('.fig'); if (fig) open(fig); });
  lb.addEventListener('click', e => { if (e.target === big) zoom(!lb.classList.contains('zoomed')); else close(); });
  document.addEventListener('keydown', e => {
    if (lb.hidden) return;
    if (e.key === 'Escape') close();
    if (e.key === 'Tab') { e.preventDefault(); x.focus(); }          // the close button is the only control while the figure is open
  });
}
export function initUi(){
  lightbox();
  document.querySelector('[data-skip]')?.addEventListener('click', e => { e.preventDefault(); document.getElementById('main')?.focus(); });
}
