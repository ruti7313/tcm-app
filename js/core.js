/* The shared heart of the app: the learner's progress, the content index, saving and syncing,
   wording fixes, and the router that hands every event to the screen that is showing. Screens register themselves here. */
import { Store } from './store.js';
import { HAS_SERVER, USER_KEY, getUser, api, mergeProgress } from './sync.js';
import { vnum } from './pack.js';
import { afterRender, initUi } from './ui.js';

export const app = document.getElementById('app');
export let B = null;                     // the content index: parts, chapters, version; chapter bodies load into B.content
export const chById = {};
export let ALL = [];
export const ui = {};                    // view state that is never saved
export const loading = {};

/* ---------- progress: kept on this device, and across content updates ---------- */
export const LS = 'tcm-progress-v1';
export let state = { learned: {}, ans: {}, t: 0 };
/* Progress can arrive from this device, from the server or from a backup file. Whatever its source, only the
   known shape is kept: learned[chapter] = true/false, ans[chapter][question] = 'k' / 'u' / '' (cleared). */
const MARKS = ['k', 'u', ''];
const plain = o => (o && typeof o === 'object' && !Array.isArray(o) ? Object.entries(o).filter(([k]) => k !== '__proto__') : []);
export function norm(s){
  const learned = {}, ans = {};
  for (const [chapter, v] of plain(s && s.learned)) learned[chapter] = v === true;
  for (const [chapter, marks] of plain(s && s.ans)) {
    ans[chapter] = {};
    for (const [question, mark] of plain(marks)) if (MARKS.includes(mark)) ans[chapter][question] = mark;
  }
  return { learned, ans, t: Number(s && s.t) || 0 };
}
export function setState(s){ state = s; }
export function save(){
  state.t = Date.now();
  try { localStorage.setItem(LS, JSON.stringify(state)); } catch (e) {}
  Store.saveProgress(state).catch(() => {});
  if (typeof queuePush === 'function') queuePush();
}
/* answers are stored by question id (from the content file), so a content update keeps every mark
   whose question still exists. The screens still work with the question's position: A(n)[i]. */
export function A(n){
  if (chById[n] && chById[n].found) return foundMarks(n);
  const ids = (chById[n] && chById[n].qids) || [];
  const raw = state.ans[n] || {};
  const key = k => (typeof k === 'string' && /^\d+$/.test(k) && ids[+k]) ? ids[+k] : k;
  return new Proxy(raw, { get: (t, k) => t[key(k)], set: (t, k, v) => { t[key(k)] = v; state.ans[n] = t; return true; }, deleteProperty: (t, k) => { t[key(k)] = ''; state.ans[n] = t; return true; } });
}

/* A list of questions that a search found is practised as if it were a chapter (chById[n].found), but it owns no
   marks: place k of the list is question map[k].i of chapter map[k].num, and the mark is read and written there. */
function foundMarks(n){
  const map = (B.content[n] && B.content[n].map) || [];
  const at = k => (typeof k === 'string' && /^\d+$/.test(k) && map[+k]) || null;
  return new Proxy({}, {
    get: (t, k) => { const m = at(k); return m ? A(m.num)[m.i] : undefined; },
    set: (t, k, v) => { const m = at(k); if (m) A(m.num)[m.i] = v; return true; },
    deleteProperty: (t, k) => { const m = at(k); if (m) delete A(m.num)[m.i]; return true; },
  });
}

/* ---------- sending progress to the server ---------- */
let syncTimer = null;
export let syncNote = '';             // shown on every screen when the learner's code stopped working
const BLOCKED = 'הקוד שלך כבר לא פעיל. ההתקדמות נשמרת רק במכשיר הזה ולא נשלחת לרותי.';
/* the learner got a new code: back to the sign-in screen. The progress stays on the device and is merged after she signs in */
function signInAgain(){ localStorage.removeItem(USER_KEY); localStorage.setItem('tcm-dirty', '1'); location.hash = ''; location.reload(); }
function setSyncNote(text){ if (text === syncNote) return; syncNote = text; render(true); }
export let user = null;
function progSummary(){
  const T = totals(), chapters = {};
  ALL.forEach(c => { const s = score(c.num); if (s.k || s.u || state.learned[c.num] || c.num in state.ans || c.num in state.learned) chapters[c.num] = [s.k, s.u, s.total, state.learned[c.num] ? 1 : 0]; });
  const p = parse(), r = p.c && p.c.found ? {} : p, last = r.c ? (r.c.label === 'מבוא' ? 'מבוא חלק ' + r.c.part.num : 'פרק ' + r.c.num) : (localStorage.getItem('tcm-last') || '');
  if (r.c) localStorage.setItem('tcm-last', last);
  return { learned: T.learned, k: T.qK, u: T.qU, last, chapters };
}
/* sends the progress to the server. Resolves to true only when the server confirmed the save */
export async function pushNow(){
  if (!user || !navigator.onLine) return false;
  try {
    const r = await api({ action: 'save', code: user.code, progress: state, summary: progSummary() });
    if (r.ok) { localStorage.removeItem('tcm-dirty'); setSyncNote(''); }
    else if (r.error === 'bad-code') setSyncNote(BLOCKED);
    return !!r.ok;
  } catch (e) { return false; }
}
function queuePush(){ if (!user) return; localStorage.setItem('tcm-dirty', '1'); clearTimeout(syncTimer); syncTimer = setTimeout(pushNow, 3000); }

/* ---------- scores ---------- */
export function score(num){
  const qs = qa(num), a = A(num);
  let k = 0, u = 0; qs.forEach((_, i) => { if (a[i] === 'k') k++; else if (a[i] === 'u') u++; });
  return { total: qs.length, k, u, open: qs.length - k - u, pct: qs.length ? Math.round(100 * k / qs.length) : null };
}
export function level(num){ const s = score(num); if (!s.total) return ''; if (!s.k && !s.u) return 'none'; return s.pct >= 75 ? 'hi' : s.pct >= 40 ? 'mid' : 'lo'; }
export function totals(){
  const learned = ALL.filter(c => state.learned[c.num]).length;
  let qT = 0, qK = 0, qU = 0; ALL.forEach(c => { const s = score(c.num); qT += s.total; qK += s.k; qU += s.u; });
  return { learned, chapters: ALL.length, qT, qK, qU };
}
export function nextUp(){ return ALL.find(c => c.ready && !state.learned[c.num]) || ALL.find(c => !state.learned[c.num]) || null; }
export function setLearned(num, v){ state.learned[num] = !!v; save(); }
/* clears every mark of a chapter. The keys stay, with an empty value, so the reset also reaches the learner's other devices */
export function clearChapter(num){ const a = state.ans[num] || {}; for (const k in a) a[k] = ''; save(); }

/* ---------- wording fixes from the admin screen, applied on top of the content file ---------- */
export let textRev = 0;                // goes up whenever the wording of the content changes
let EDITS = []; try { EDITS = JSON.parse(localStorage.getItem('tcm-edits') || '[]'); } catch (e) {}
function applyEdits(num, d){
  if (!d) return d;
  EDITS.forEach(([cid, kind, id, field, text]) => {
    if (String(cid) !== String(num)) return;
    if (kind === 'q') { const q = (d.qa || []).find(x => x.id === id); if (q) q[field] = text; }
    if (kind === 'u') { const u = (d.units || []).find(x => x.id === id); if (u) u[field] = text; }
  });
  return d;
}
function setEdits(list){
  const s = JSON.stringify(list || []);
  if (s === localStorage.getItem('tcm-edits')) return false;
  localStorage.setItem('tcm-edits', s); EDITS = list || [];
  textRev++;
  for (const k in B.content) delete B.content[k]; for (const k in loading) delete loading[k];
  return true;
}
async function onEditSubmit(e){
  const f = e.target; if (!f.classList.contains('edit-f')) return;
  e.preventDefault();
  const kind = f.dataset.kind, id = f.dataset.eid, num = f.dataset.num, d = B.content[num], st = f.querySelector('.status');
  const obj = kind === 'q' ? d.qa.find(x => x.id === id) : d.units.find(x => x.id === id);
  const changes = [...f.querySelectorAll('textarea')].filter(t => t.value.trim() !== String(obj[t.name] || '').trim());
  if (!changes.length) { ui.edit = null; render(true); return; }
  f.querySelector('[type=submit]').disabled = true; st.textContent = 'שומרת…';
  try {
    for (const t of changes) {
      const r = await api({ action: 'admin_edit', code: user.code, edit: { cid: num, kind, id, field: t.name, orig: obj[t.name] || '', text: t.value.trim() } });
      if (!r.ok) throw new Error();
      obj[t.name] = t.value.trim();
      EDITS = EDITS.filter(x => !(x[0] === num && x[1] === kind && x[2] === id && x[3] === t.name)).concat([[num, kind, id, t.name, t.value.trim()]]);
    }
    localStorage.setItem('tcm-edits', JSON.stringify(EDITS));
    textRev++;
    ui.edit = null; render(true);
  } catch (x) { st.textContent = 'השמירה נכשלה. צריך אינטרנט. אפשר לנסות שוב.'; f.querySelector('[type=submit]').disabled = false; }
}

/* ---------- chapter bodies ---------- */
export function qa(num){ const c = B.content[num]; if (c) return c.qa; const ch = chById[num]; return ch && ch.nq ? Array(ch.nq).fill(null) : []; }
export function ensure(c){
  if (B.content[c.num]) return true;
  if (!loading[c.num]) loading[c.num] = Store.chapter(c.num).then(d => { B.content[c.num] = applyEdits(c.num, d); render(true); }).catch(() => { loading[c.num] = 'err'; render(true); });
  return false;
}

/* the text of a chapter with the wording fixes, without its figures: what the search reads */
export async function chapterText(num){ return applyEdits(num, await Store.get('chapters', num)); }

/* ---------- content update notices ---------- */
export let installedMsg = null; try { installedMsg = JSON.parse(sessionStorage.getItem('tcm-installed') || 'null'); sessionStorage.removeItem('tcm-installed'); } catch (e) {}
export let remoteUpd = null;
/* a content update that comes down by itself (settings.js runs it): '' / run / done / err, and its line of progress */
export const contentUpdate = { state: '', said: '' };
export function isAdmin(){ return !!(user && user.admin); }

/* ---------- screens and the router ---------- */
const screens = {}, clickers = [];
/* a screen: { view(r) -> html, click(t, r, e) -> handled?, press(e, r), change(e, r), input(e, r), submit(e, r), key(e, r), route() }
   click gets a press on a button, a link or an image; press gets a press anywhere else on the page */
export function registerScreen(name, screen){ screens[name] = screen; }
export function onClick(handler){ clickers.push(handler); }          // clicks that work on every screen
export function parse(){
  const m = (location.hash || '').match(/^#(summary|quiz)-([a-z0-9]+(?:-\d+)?)$/);
  if (m && chById[m[2]] && chById[m[2]].ready) return { view: m[1], c: chById[m[2]] };
  if (location.hash === '#search') return { view: 'search' };
  if (location.hash === '#settings') return { view: 'settings' };
  if (location.hash === '#admin') return { view: 'admin' };
  return { view: 'home' };
}
let last = '';
export function render(keepScroll){
  const r = parse(), y = window.scrollY;
  document.documentElement.dataset.view = r.view;
  app.innerHTML = screens[r.view].view(r);
  const sig = r.view + (r.c ? r.c.num : '');
  if (keepScroll || sig === last) window.scrollTo(0, y); else window.scrollTo(0, 0);
  last = sig;
  afterRender(r);
}

export function startApp(b){
  B = b;
  B.parts.forEach(p => p.chapters.forEach(c => { c.part = p; chById[c.num] = c; }));
  ALL = B.parts.flatMap(p => p.chapters);
  try { const s = JSON.parse(localStorage.getItem(LS) || 'null'); if (s) state = norm(s); } catch (e) {}
  if (B.progress && (B.progress.t || 0) > state.t) state = norm(B.progress);
  user = HAS_SERVER ? getUser() : null;
  window.addEventListener('online', () => { if (localStorage.getItem('tcm-dirty')) pushNow(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && localStorage.getItem('tcm-dirty')) { clearTimeout(syncTimer); pushNow(); } });
  if (user && navigator.onLine) {
    api({ action: 'login', code: user.code }).then(r => {
      if (r.ok && r.edits && setEdits(r.edits)) render(true);
      if (r.ok) { if (!!r.admin !== !!user.admin) { user.admin = !!r.admin; localStorage.setItem(USER_KEY, JSON.stringify(user)); render(true); } if (r.latest && vnum(r.latest.version) > vnum(B.version)) window.dispatchEvent(new CustomEvent('tcm-remote-update', { detail: r.latest })); }
      if (!r.ok) { if (r.error === 'bad-code') setSyncNote(BLOCKED); return; }
      /* always merge with the server's copy: what another device saved is added here even when this device has newer
         changes of its own, and the merged result is what goes back to the server */
      if (r.progress) {
        const mine = JSON.stringify([state.learned, state.ans]), serverIsOlder = (r.progress.t || 0) < (state.t || 0);
        const merged = norm(mergeProgress(state, r.progress));
        if (JSON.stringify([merged.learned, merged.ans]) !== mine) {
          state = merged;
          try { localStorage.setItem(LS, JSON.stringify(state)); } catch (e) {}
          Store.saveProgress(state).catch(() => {});
          if (serverIsOlder) localStorage.setItem('tcm-dirty', '1');
          render(true);
        }
      }
      if (localStorage.getItem('tcm-dirty')) pushNow();
    }).catch(() => {});
  }
  window.addEventListener('tcm-remote-update', e => { remoteUpd = e.detail; render(true); });
  window.addEventListener('hashchange', () => { ui.edit = null; Object.values(screens).forEach(s => s.route?.()); render(); });
  app.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.learn) { setLearned(t.dataset.learn, t.checked); render(true); }
    const r = parse(); screens[r.view].change?.(e, r);
  });
  app.addEventListener('input', e => { const r = parse(); screens[r.view].input?.(e, r); });
  app.addEventListener('submit', e => { onEditSubmit(e); const r = parse(); screens[r.view].submit?.(e, r); });
  app.addEventListener('click', e => {
    const t = e.target.closest('button,a,img'), r = parse();
    if (!t) { screens[r.view].press?.(e, r); return; }
    if (t.closest('.fig')) return;                       // a figure opens enlarged: the lightbox in ui.js handles it
    if (t.dataset.goto) { const d = t.closest('details.ulist'); if (d) d.open = false; }
    if (t.dataset.relogin) { signInAgain(); return; }
    if (screens[r.view].click?.(t, r, e)) return;
    if (t.dataset.edit) { ui.edit = t.dataset.edit === 'cancel' ? null : { kind: t.dataset.edit, id: t.dataset.eid }; render(true); setTimeout(() => app.querySelector('.edit-f textarea')?.focus(), 0); return; }
    for (const h of clickers) if (h(t, r, e)) return;
    if (t.dataset.goto) { e.preventDefault(); document.getElementById(t.dataset.goto)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); return; }
  });
  document.addEventListener('keydown', e => {
    const r = parse(); screens[r.view].key?.(e, r);
  });
  initUi();
  render();
}
