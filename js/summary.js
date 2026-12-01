/* Chapter summary screen: the study units of one chapter. */
import { B, ensure, isAdmin, registerScreen } from './core.js';
import { esc, nf, navbar, waitView, chLabel, editBtn, editForm, md, figsHtml, doneBox } from './ui.js';

const has = list => !!(list && list.length);
const cells = (tag, row) => row.map(x => `<${tag}>${esc(x)}</${tag}>`).join('');

function bullets(items){
  return `<ul class="kp">${items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
}

function tableHtml(tb){
  const rows = tb.rows.map(r => `<tr>${cells('td', r)}</tr>`).join('');
  return `<div class="tbl"><table><thead><tr>${cells('th', tb.header)}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

/* An acupuncture point: its code and names, then the sections the book gives for it. */
function pointHtml(pt){
  const text = (title, s) => s ? `<h3>${title}</h3><p>${esc(s)}</p>` : '';
  const list = (title, items) => has(items) ? `<h3>${title}</h3>${bullets(items)}` : '';
  const english = pt.name_en ? `<span class="en" lang="en">${esc(pt.name_en)}</span>` : '';
  return `<div class="pt"><div class="pt-h"><span class="pt-code num" translate="no" dir="ltr">${esc(pt.code)}</span><span class="pt-name" translate="no" lang="zh-Latn">${esc(pt.pinyin || '')}</span>${english}</div>
  ${text('מיקום', pt.location_he)}${list('אופי', pt.nature_he)}${list('פעולות', pt.actions_he)}${list('התוויות', pt.indications_he)}${text('דיקור', pt.needling_he)}</div>`;
}

function termHtml(t){
  let origin = '';
  if (t.pinyin) origin = ` <span class="en" translate="no" lang="zh-Latn">${esc(t.pinyin)}</span>`;
  else if (t.en) origin = ` <span class="en" translate="no" lang="en">${esc(t.en)}</span>`;
  return `<span class="term">${esc(t.he)}${origin}</span>`;
}

/* The line above a unit title: the page in the book, and for the admin also the unit id. */
function unitRef(u){
  const page = `עמ' ${esc(u.pages)}`;
  return isAdmin() ? `${esc(u.id)} · ${page}` : page;
}

function keyPointsHtml(u){
  const remember = has(u.remember_he);
  const points = remember ? u.remember_he : u.key_points_he;
  if (!has(points)) return '';
  return `<h3>${remember ? 'לזכור' : 'נקודות מפתח'}</h3>${bullets(points)}`;
}

function unitHtml(u, i, num){
  let h = `<article class="card unit" id="u${i}" aria-labelledby="uh${i}"><span class="uid num" translate="no">${unitRef(u)}</span>
  <div class="unit-h"><h2 id="uh${i}">${esc(u.title_he)}</h2>${editBtn('u', u.id)}</div>${editForm('u', u.id, u, num)}<div class="txt">${md(u.summary_he)}</div>`;
  if (u.point) h += pointHtml(u.point);
  h += keyPointsHtml(u);
  if (u.table) h += tableHtml(u.table);
  if (has(u.figs)) h += figsHtml(u.figs);
  if (u.clinical_he) h += `<div class="clin"><b>בקליניקה</b><p>${esc(u.clinical_he)}</p></div>`;
  if (u.quote) h += `<blockquote lang="en" dir="ltr">“${esc(u.quote.en)}”<cite>${esc(u.quote.source)}</cite></blockquote>`;
  if (has(u.terms)) h += `<div class="terms">${u.terms.map(termHtml).join('')}</div>`;
  return h + `</article>`;
}

/* The links to the units: shown folded above the units on a phone, and beside them on a wide screen. */
function unitLinks(units, num){
  return `<ol>${units.map((u, i) => `<li><a href="#summary-${num}" data-goto="u${i}">${esc(u.title_he)}</a></li>`).join('')}</ol>`;
}

function summary(c){
  if (!ensure(c)) return waitView(c, 'summary');
  const units = B.content[c.num].units;
  const links = unitLinks(units, c.num);
  return navbar(c, 'summary') + `<main id="main" class="wrap rd" tabindex="-1"><div class="col">
  <p class="eyebrow">${chLabel(c)}</p><h1 class="large">${esc(c.he)}</h1><p class="sub en" translate="no" lang="en">${esc(c.en)}</p>
  <details class="toc-m"><summary>${nf.format(units.length)} יחידות בפרק</summary>${links}</details>
  ${units.map((u, i) => unitHtml(u, i, c.num)).join('')}${doneBox(c)}</div><nav class="toc" aria-label="יחידות בפרק"><b>יחידות בפרק</b>${links}</nav></main>`;
}

registerScreen('summary', { view: r => summary(r.c) });
