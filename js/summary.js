/* Chapter summary screen: the study units of one chapter. */
import { B, ensure, registerScreen } from './core.js';
import { esc, nf, navbar, waitView, chLabel, editBtn, editForm, md, figsHtml, doneBox } from './ui.js';

function tableHtml(tb){ return `<div class="tbl"><table><thead><tr>${tb.header.map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${tb.rows.map(r => `<tr>${r.map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`; }
function pointHtml(pt){
  const li = a => a && a.length ? `<ul class="kp">${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
  return `<div class="pt"><div class="pt-h"><span class="pt-code num" translate="no" dir="ltr">${esc(pt.code)}</span><span class="pt-name" translate="no" lang="zh-Latn">${esc(pt.pinyin || '')}</span>${pt.name_en ? `<span class="en" lang="en">${esc(pt.name_en)}</span>` : ''}</div>
  ${pt.location_he ? `<h3>מיקום</h3><p>${esc(pt.location_he)}</p>` : ''}${pt.nature_he && pt.nature_he.length ? `<h3>אופי</h3>${li(pt.nature_he)}` : ''}${pt.actions_he && pt.actions_he.length ? `<h3>פעולות</h3>${li(pt.actions_he)}` : ''}${pt.indications_he && pt.indications_he.length ? `<h3>התוויות</h3>${li(pt.indications_he)}` : ''}${pt.needling_he ? `<h3>דיקור</h3><p>${esc(pt.needling_he)}</p>` : ''}</div>`;
}
function termHtml(t){ return `${esc(t.he)}${t.pinyin ? ` <span class="en" translate="no" lang="zh-Latn">${esc(t.pinyin)}</span>` : t.en ? ` <span class="en" translate="no" lang="en">${esc(t.en)}</span>` : ''}`; }
function summary(c){
  if (!ensure(c)) return waitView(c, 'summary');
  const units = B.content[c.num].units;
  let h = navbar(c, 'summary') + `<main id="main" class="wrap rd" tabindex="-1"><div class="col">
  <p class="eyebrow">${chLabel(c)}</p><h1 class="large">${esc(c.he)}</h1><p class="sub en" translate="no" lang="en">${esc(c.en)}</p>
  <details class="toc-m"><summary>${nf.format(units.length)} יחידות בפרק</summary><ol>${units.map((u,i) => `<li><a href="#summary-${c.num}" data-goto="u${i}">${esc(u.title_he)}</a></li>`).join('')}</ol></details>`;
  units.forEach((u, i) => {
    h += `<article class="card unit" id="u${i}" aria-labelledby="uh${i}"><span class="uid num" translate="no">${esc(u.id)} · עמ' ${esc(u.pages)}</span><h2 id="uh${i}">${esc(u.title_he)}</h2>${editBtn('u', u.id)}${editForm('u', u.id, u, c.num)}<div class="txt">${md(u.summary_he)}</div>`;
    if (u.point) h += pointHtml(u.point);
    const kp = u.remember_he && u.remember_he.length ? u.remember_he : u.key_points_he;
    if (kp && kp.length) h += `<h3>${u.remember_he ? 'לזכור' : 'נקודות מפתח'}</h3><ul class="kp">${kp.map(k => `<li>${esc(k)}</li>`).join('')}</ul>`;
    if (u.table) h += tableHtml(u.table);
    if (u.figs && u.figs.length) h += figsHtml(u.figs);
    if (u.clinical_he) h += `<div class="clin"><b>בקליניקה</b><p>${esc(u.clinical_he)}</p></div>`;
    if (u.quote) h += `<blockquote lang="en" dir="ltr">“${esc(u.quote.en)}”<cite>${esc(u.quote.source)}</cite></blockquote>`;
    if (u.terms && u.terms.length) h += `<div class="terms">${u.terms.map(t => `<span class="term">${termHtml(t)}</span>`).join('')}</div>`;
    h += `</article>`;
  });
  h += doneBox(c) + `</div><nav class="toc" aria-label="יחידות בפרק"><b>יחידות בפרק</b><ol>${units.map((u,i) => `<li><a href="#summary-${c.num}" data-goto="u${i}">${esc(u.title_he)}</a></li>`).join('')}</ol></nav></main>`;
  return h;
}

registerScreen('summary', { view: r => summary(r.c) });
