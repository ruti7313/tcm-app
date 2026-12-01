/* Start: sign in, find the content on the device (or bring it from the server), then start the app. */
import { Store } from './store.js';
import { HAS_SERVER, getUser } from './sync.js';
import { installPack, vnum } from './pack.js';
import { loginScreen, firstDownload, fetchContent, noContent } from './entry.js';
import { startApp } from './core.js';
import './home.js';
import './summary.js';
import './quiz.js';
import './search.js';
import './settings.js';
import './admin.js';

(async function boot(){
  let idx = null;
  try { idx = await Store.index(); }
  catch (e) { noContent('הדפדפן לא מאפשר שמירה במכשיר. אם זה מצב גלישה בסתר, כדאי לפתוח חלון רגיל. במחשב עדיף כרום או אדג׳.'); return; }
  const hosted = /^https?:$/.test(location.protocol);
  if (!idx && hosted) {
    /* a site that carries the content: the page shows as soon as the file answers, while it comes down and is installed */
    try { const r = await fetch('content.tcm', { cache: 'no-store' }); if (r.ok) { const status = firstDownload(); await installPack(await r.blob(), status); idx = await Store.index(); } } catch (e) {}
  }
  const signedIn = HAS_SERVER ? getUser() : null;
  if (HAS_SERVER && !signedIn) { loginScreen(); return; }
  if (!idx && signedIn && await fetchContent(signedIn.code)) idx = await Store.index().catch(() => null);
  if (!idx) { noContent(navigator.onLine === false ? 'אין חיבור לאינטרנט. ההורדה הראשונה של התוכן צריכה אינטרנט.' : 'הורדת התוכן לא הצליחה. כדאי לנסות שוב, ואם זה חוזר לפנות לרותי.'); return; }
  const prog = await Store.progress().catch(() => null);
  const B = { parts: idx.parts, content: {}, title: idx.title, subtitle: idx.subtitle, date: idx.date, version: idx.version, notes: idx.notes, names: idx.names || [], nq: idx.nq, progress: prog };
  startApp(B);
  if (hosted && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  try { navigator.storage?.persist?.(); } catch (e) {}
  if (hosted && !HAS_SERVER) fetch('content-version.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(v => { if (v && vnum(v.version) > vnum(idx.version)) window.dispatchEvent(new CustomEvent('tcm-remote-update', { detail: v })); }).catch(() => {});
})();
