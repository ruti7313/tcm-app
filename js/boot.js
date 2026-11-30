/* Start: find the content on the device (or load it), sign in, then start the app. */
import { Store } from './store.js';
import { HAS_SERVER, getUser } from './sync.js';
import { installPack, vnum } from './pack.js';
import { welcome, loginScreen } from './entry.js';
import { startApp } from './core.js';
import './home.js';
import './summary.js';
import './quiz.js';
import './settings.js';
import './admin.js';

(async function boot(){
  let idx = null;
  try { idx = await Store.index(); }
  catch (e) { welcome('הדפדפן לא מאפשר שמירה במכשיר. אם זה מצב גלישה בסתר, כדאי לפתוח חלון רגיל. במחשב עדיף כרום או אדג׳.'); return; }
  const hosted = /^https?:$/.test(location.protocol);
  if (!idx && hosted) {
    try { const r = await fetch('content.tcm', { cache: 'no-store' }); if (r.ok) { document.getElementById('app').innerHTML = '<main class="wrap welcome"><p class="card set status" aria-live="polite" id="st">מורידה את התוכן בפעם הראשונה…</p></main>'; await installPack(await r.blob(), document.getElementById('st')); idx = await Store.index(); } } catch (e) {}
  }
  if (!idx) { welcome(); return; }
  if (HAS_SERVER && !getUser()) { loginScreen(); return; }
  const prog = await Store.progress().catch(() => null);
  const B = { parts: idx.parts, content: {}, title: idx.title, subtitle: idx.subtitle, date: idx.date, version: idx.version, notes: idx.notes, nq: idx.nq, progress: prog };
  startApp(B);
  if (hosted && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  try { navigator.storage?.persist?.(); } catch (e) {}
  if (hosted && !HAS_SERVER) fetch('content-version.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(v => { if (v && vnum(v.version) > vnum(idx.version)) window.dispatchEvent(new CustomEvent('tcm-remote-update', { detail: v })); }).catch(() => {});
})();
