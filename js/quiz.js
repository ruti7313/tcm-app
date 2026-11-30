/* Questions screen: practice in sets, show the answer, mark "knew it" or "did not know". */
import { A, state, ui, app, qa, ensure, score, save, parse, render, registerScreen } from './core.js';
import { esc, nf, navbar, waitView, chLabel, editBtn, editForm, figsHtml, md, doneBox, CHEV } from './ui.js';

const FILTERS = [['all','כל השאלות'],['open','שלא סימנתי'],['u','שלא ידעתי'],['k','שידעתי']];
function resetRow(){ return `<div class="reset" id="resetRow"><button data-reset="ask">איפוס הסימונים בפרק</button></div>`; }
let filter = 'all'; const shown = {};
function moreHtml(q){
  if (!q.m && !(q.mfigs && q.mfigs.length)) return '';
  return `<div class="more"><span class="al">הסבר מורחב</span>${md(q.m)}${q.mfigs && q.mfigs.length ? figsHtml(q.mfigs) : ''}</div>`;
}
ui.pick = {}; ui.sess = {};
/* practice runs in sets of about 15 questions. A set's questions are fixed when it starts (view state only,
   nothing here is saved): marking a question under a filter must not pull it out from under the learner. */
const SET = 15;
export function chunkSets(L){
  const out = [];
  for (let i = 0; i < L.length; i += SET) out.push(L.slice(i, i + SET));
  if (out.length > 1 && out[out.length - 1].length < 5) out[out.length - 2].push(...out.pop());
  return out;
}
function sess(c){
  let s = ui.sess[c.num];
  if (!s || s.filter !== filter) {
    const a = A(c.num);
    const L = qa(c.num).map((_, i) => i).filter(i => { const m = a[i] || ''; return filter === 'all' || (filter === 'open' ? !m : m === filter); });
    const sets = chunkSets(L);
    let si = 0, pos = 0;
    if (filter === 'all') { const f = L.find(i => !a[i]); if (f != null) { si = sets.findIndex(x => x.includes(f)); pos = sets[si].indexOf(f); } }
    s = ui.sess[c.num] = { filter, sets, si, pos, redo: null };
  }
  return s;
}
function quiz(c){
  if (!ensure(c)) return waitView(c, 'quiz');
  const sc = score(c.num), a = A(c.num), qs = qa(c.num), s = sess(c), cur = s.redo || s.sets[s.si] || [], nSets = s.sets.length;
  s.pos = Math.max(0, Math.min(s.pos, cur.length));
  const cnt = { all: sc.total, open: sc.open, u: sc.u, k: sc.k };
  const setOpt = (x, j) => `<option value="${j}" ${j === s.si ? 'selected' : ''}>מנה ${nf.format(j + 1)} מתוך ${nf.format(nSets)}</option>`;
  let h = navbar(c, 'quiz') + `<main id="main" class="wrap qz" tabindex="-1">
  <p class="eyebrow">${chLabel(c)}</p><h1 class="qz-t">${esc(c.he)}</h1>
  <p class="qz-sum num">ידעתי ${nf.format(sc.k)} · לא ידעתי ${nf.format(sc.u)} · לא סימנתי ${nf.format(sc.open)}</p>
  <div class="qz-ctl"><label class="sel"><span class="vh">סינון שאלות</span><select data-sel="filter">${FILTERS.map(([v, l]) => `<option value="${v}" ${filter === v ? 'selected' : ''}>${l} (${nf.format(cnt[v])})</option>`).join('')}</select></label>
  ${s.redo ? `<span class="qz-redo">חזרה על ${nf.format(cur.length)} שלא ידעתי</span>` : nSets > 1 ? `<label class="sel"><span class="vh">בחירת מנה</span><select data-sel="set">${s.sets.map(setOpt).join('')}</select></label>` : ''}</div>`;
  let bar = '';
  if (!cur.length) h += `<p class="card empty">אין שאלות בסינון הזה. אפשר לבחור סינון אחר למעלה.</p>`;
  else {
    h += `<div class="dots" role="group" aria-label="מעבר לשאלה במנה">${cur.map((i, j) => `<button class="${a[i] || ''}" data-jump="${j}" aria-current="${j === s.pos}" aria-label="שאלה ${i + 1}${a[i] === 'k' ? ', ידעתי' : a[i] === 'u' ? ', לא ידעתי' : ''}"></button>`).join('')}</div>`;
    if (s.pos >= cur.length) {
      const k = cur.filter(i => a[i] === 'k').length, u = cur.filter(i => a[i] === 'u').length, o = cur.length - k - u, more = s.si < nSets - 1;
      h += `<section class="card qcard qend" aria-live="polite"><p class="qn"><span>${s.redo ? 'סוף החזרה' : nSets > 1 ? `סוף מנה ${nf.format(s.si + 1)} מתוך ${nf.format(nSets)}` : 'סוף השאלות'}</span></p>
      <p class="qend-n num"><b>${nf.format(k)}</b> מתוך ${nf.format(cur.length)}</p>
      <p class="qend-l">שאלות שידעתי${u ? ` · ${nf.format(u)} שלא ידעתי` : ''}${o ? ` · ${nf.format(o)} שלא סימנתי` : ''}</p>
      ${u ? `<button class="btn tint" data-sess="redo">${u === 1 ? 'לחזור על השאלה שלא ידעתי' : `לחזור על ${nf.format(u)} שלא ידעתי`}</button>` : ''}</section>`;
      bar = more ? `<button class="btn fill" data-sess="next">המנה הבאה</button>` : `<a class="btn fill" href="#home">חזרה לכל הפרקים</a>`;
    } else {
      const i = cur[s.pos], q = qs[i], m = a[i] || '', key = c.num + ':' + i, open = shown[key] ?? !!m, mcq = !!q.o, pick = ui.pick[key];
      const done = mcq ? (open || pick != null) : open, picked = mcq && pick != null;
      const marks = `<button class="mk k" data-mark="${i}" data-v="k" data-adv="1" aria-pressed="${m === 'k'}">ידעתי</button><button class="mk u" data-mark="${i}" data-v="u" data-adv="1" aria-pressed="${m === 'u'}">לא ידעתי</button>`;
      h += `<section class="card qcard" aria-live="polite" aria-label="שאלה ${i + 1}"><div class="qn"><span>שאלה ${nf.format(i + 1)}${mcq ? ' · בחירה מרובה' : ''}${m ? ` · <b class="was ${m}">סימנת: ${m === 'k' ? 'ידעתי' : 'לא ידעתי'}</b>` : ''}</span><span class="qn-e"><span class="num">${nf.format(s.pos + 1)} מתוך ${nf.format(cur.length)}</span>${editBtn('q', q.id)}</span></div>
      <p class="qt">${esc(q.q)}</p>${editForm('q', q.id, q, c.num)}${q.figs ? figsHtml(q.figs) : ''}`;
      if (mcq) h += `<div class="opts" role="group" aria-label="תשובות אפשריות">${q.o.map((o, j) => { const st = done ? (j === q.c ? ' ok' : j === pick ? ' bad' : '') : ''; return `<button class="opt${st}" data-opt="${j}" data-key="${key}" data-i="${i}" ${done ? 'aria-disabled="true"' : ''}><span class="ol" aria-hidden="true">${'אבגדהו'[j] || j + 1}</span><span>${esc(o)}</span>${st === ' ok' ? '<span class="vh">, התשובה הנכונה</span>' : st === ' bad' ? '<span class="vh">, הבחירה שלך</span>' : ''}</button>`; }).join('')}</div>`;
      if (done) h += `<div class="ans"><span class="al">${mcq ? (pick == null ? 'התשובה' : pick === q.c ? 'נכון' : 'לא נכון') : 'תשובה'}</span>${q.a ? md(q.a) : ''}</div>${moreHtml(q)}`;
      if (picked) h += `<div class="marks">${marks}</div>`;                 /* a choice marks the question by itself; these only correct it */
      else if (done) h += `<button class="reveal plain" data-reveal="${key}">הסתרת התשובה</button>`;
      h += `</section>`;
      /* the thumb action: show the answer, then mark it; after a choice the question is already marked, so move on */
      bar = !done ? `<button class="reveal btn ${mcq ? 'tint' : 'fill'}" data-reveal="${key}">${mcq ? 'להציג את התשובה בלי לבחור' : 'הצגת התשובה'}</button>`
        : picked ? `<button class="btn fill" data-step="1">${s.pos >= cur.length - 1 ? 'לסיכום המנה' : 'השאלה הבאה'}</button>` : marks;
    }
  }
  /* hidden while the admin edits wording, so it never covers the text box above the keyboard */
  if (cur.length && !ui.edit) h += `<div class="qbar"><div class="qbar-in"><button class="qb-nav prev" data-step="-1" aria-label="השאלה הקודמת" ${s.pos === 0 ? 'disabled' : ''}>${CHEV}</button><div class="qb-main">${bar}</div><button class="qb-nav" data-step="1" aria-label="השאלה הבאה" ${s.pos >= cur.length ? 'disabled' : ''}>${CHEV}</button></div></div>`;
  h += `<p class="hint">במקלדת: רווח מציג את התשובה, 1 ידעתי, 2 לא ידעתי (בשאלות בחירה: 1–4 בוחרים תשובה), חיצים למעבר בין שאלות.</p>`;
  return h + doneBox(c) + resetRow() + `</main>`;
}
function quizClick(t, r, e){
  const n = r.c.num, s = ui.sess[n];
  if (!s) return false;
  const cur = s.redo || s.sets[s.si] || [], top = () => window.scrollTo(0, 0);
  if (t.dataset.opt) {
    if (t.getAttribute('aria-disabled') === 'true') return true;
    const key = t.dataset.key, i = t.dataset.i, j = +t.dataset.opt, q = qa(n)[i];
    ui.pick[key] = j; const a = A(n); a[i] = j === q.c ? 'k' : 'u';
    save(); render(true); app.querySelector('.qb-main [data-step]')?.focus({ preventScroll: true }); return true;
  }
  if (t.dataset.jump) { s.pos = +t.dataset.jump; render(true); app.querySelector('.dots [aria-current="true"]')?.focus({ preventScroll: true }); return true; }
  if (t.dataset.step) { s.pos = Math.max(0, Math.min(cur.length, s.pos + +t.dataset.step)); render(true); top(); return true; }
  if (t.dataset.mark && t.dataset.adv) {
    const i = t.dataset.mark, v = t.dataset.v, a = A(n), was = a[i];
    /* pressing the mark that is already set clears it; when repeating mistakes it confirms it and moves on */
    if (was === v && !s.redo) delete a[i]; else a[i] = v;
    const adv = was !== v || !!s.redo;
    if (adv) s.pos = Math.min(s.pos + 1, cur.length);
    save(); render(true); if (adv) top(); return true;
  }
  if (t.dataset.reveal) { const rk = t.dataset.reveal, [rn, ri] = rk.split(':'); shown[rk] = !(shown[rk] ?? !!A(rn)[ri]); render(true); app.querySelector(shown[rk] ? '.mk.k' : '.reveal')?.focus({ preventScroll: true }); return true; }
  if (t.dataset.sess) {
    if (t.dataset.sess === 'redo') { const a = A(n); s.redo = cur.filter(i => a[i] === 'u'); s.redo.forEach(i => { shown[n + ':' + i] = false; delete ui.pick[n + ':' + i]; }); }
    else { s.redo = null; s.si = Math.min(s.si + 1, s.sets.length - 1); }
    s.pos = 0; render(true); top(); return true;
  }
  if (t.dataset.reset) {
    const row = document.getElementById('resetRow');
    if (t.dataset.reset === 'ask') { row.innerHTML = `<span>למחוק את כל הסימונים בפרק הזה?</span><button class="yes" data-reset="yes">כן, לאפס</button><button data-reset="no">ביטול</button>`; return true; }
    if (t.dataset.reset === 'yes') { const pre = r.c.num + ':'; delete state.ans[r.c.num]; delete ui.sess[r.c.num]; [shown, ui.pick].forEach(o => { for (const k in o) if (k.startsWith(pre)) delete o[k]; }); save(); }
    render(true); return true;
  }
  return false;
}
function quizKey(e, r){
  if (r.view !== 'quiz' || e.target.closest('input,textarea,select') || e.altKey || e.ctrlKey || e.metaKey) return;
  const press = sel => { const b = app.querySelector(sel); if (b && !b.disabled) { e.preventDefault(); b.click(); } };
  if (e.key === ' ' || e.key === 'Enter') { if (e.target.tagName !== 'BUTTON' && e.target.tagName !== 'A') press('.reveal'); }
  else if (e.key === 'ArrowLeft') press('[data-step="1"]');
  else if (e.key === 'ArrowRight') press('[data-step="-1"]');
  else if (/^[1-6]$/.test(e.key) && app.querySelector('.opt:not([aria-disabled])')) press(`.opt[data-opt="${+e.key - 1}"]`);
  else if (e.key === '1') press('.mk.k');
  else if (e.key === '2') press('.mk.u');
}
function quizChange(e){
  const t = e.target;
  if (t.dataset.sel) {
    const r = parse(); if (r.view !== 'quiz') return;
    const s = ui.sess[r.c.num];
    if (t.dataset.sel === 'filter') { filter = t.value; delete ui.sess[r.c.num]; }
    else if (s) { s.si = +t.value; s.pos = 0; s.redo = null; }
    render(true); app.querySelector(`[data-sel="${t.dataset.sel}"]`)?.focus({ preventScroll: true });
  }
}

registerScreen('quiz', { view: r => quiz(r.c), click: quizClick, key: quizKey, change: quizChange, route(){ filter = 'all'; } });
