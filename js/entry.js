/* The screens shown before the app starts: signing in, and the content coming down from the server. */
import { api, USER_KEY, mergeProgress, readLocalProgress, writeLocalProgress } from './sync.js';
import { Store } from './store.js';
import { downloadLatest, vnum } from './pack.js';
import { topBar, button, field, message, watchHead } from './ui.js';

const APP_NAME = 'לימוד רפואה סינית';
/* title and intro sit on the backdrop; body is the page's card. The card carries data-head, so the bar with the
   app's name shows only when the card scrolls up to it. These pages are drawn outside render(): they call watchHead() */
function showEntryPage(title, intro, body){
  document.getElementById('app').innerHTML = `${topBar({ title: APP_NAME })}
  <main id="main" class="wrap welcome" tabindex="-1"><span class="eyebrow">${APP_NAME}</span><h1 class="large">${title}</h1>
  <p class="sub">${intro}</p>
  ${body}</main>`;
  watchHead();
}
const errorNote = text => message({ kind: 'err', text });

/* ---------- signing in ---------- */
export function loginScreen(msg){
  showEntryPage('כניסה', 'מקלידים את קוד הכניסה האישי שקיבלת מרותי. צריך לעשות את זה רק פעם אחת בכל מכשיר.',
    `<form class="card set" id="loginForm" data-head>${field({ id: 'code', label: 'קוד כניסה', attrs: { autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', dir: 'ltr', required: true } })}
  ${button('כניסה', { wide: true, attrs: { type: 'submit' } })}<div class="status set-note" id="loginStatus" aria-live="polite">${msg ? errorNote(msg) : ''}</div></form>`);
  document.getElementById('code').focus();
  document.getElementById('loginForm').addEventListener('submit', signIn);
}
async function signIn(e){
  e.preventDefault();
  const form = e.currentTarget, button = form.querySelector('button'), status = document.getElementById('loginStatus');
  const code = form.elements.code.value.trim();
  if (!code) return;
  const fail = text => { status.innerHTML = errorNote(text); button.disabled = false; };
  status.textContent = 'בודקת…';
  button.disabled = true;
  let r;
  try {
    r = await api({ action: 'login', code });
    if (!r.ok) { fail(r.error === 'bad-code' ? 'הקוד לא נמצא. כדאי לבדוק אותו מול מה שקיבלת.' : 'משהו השתבש. אפשר לנסות שוב.'); return; }
    localStorage.setItem(USER_KEY, JSON.stringify({ code, name: r.name, admin: !!r.admin }));
    await writeLocalProgress(mergeProgress(readLocalProgress(), r.progress));
    localStorage.setItem('tcm-dirty', '1');
  } catch (x) { fail('אין חיבור לאינטרנט. הכניסה הראשונה צריכה אינטרנט.'); return; }
  /* signing in brings the newest content. The marks are kept apart from the content, so they stay as they are.
     A device with no content yet gets it when the page starts again (boot) */
  const have = await Store.index().catch(() => null);
  if (have && r.latest && vnum(r.latest.version) > vnum(have.version)) await fetchContent(code, true);
  location.reload();
}

/* ---------- the content ---------- */
function contentPage(title, intro, body){
  showEntryPage(title, intro, `<section class="card set" data-head>${body}</section>`);
  return document.getElementById('firstStatus');
}
/* the page shown while the content comes down. Returns the line that shows the progress */
export function firstDownload(updating){
  return contentPage(updating ? 'מעדכנת את התוכן' : 'ברוכה הבאה',
    updating ? 'יש תוכן מעודכן, והוא יורד עכשיו למכשיר. כל הסימונים שלך נשארים.' : 'התוכן יורד למכשיר בפעם הראשונה. אחרי זה הכל נשמר במכשיר ועובד גם בלי אינטרנט.',
    `<p class="status" id="firstStatus" aria-live="polite">מורידה את התוכן…</p>`);
}
/* the content comes from the server with the learner's code. Answers whether it arrived */
export async function fetchContent(code, updating){
  try { await downloadLatest(code, firstDownload(updating)); return true; }
  catch (x) { return false; }
}
/* there is no content on the device and it could not be brought: the page says so and offers to try again */
export function noContent(text){
  contentPage('ברוכה הבאה', 'התוכן עוד לא נמצא במכשיר.',
    `<div class="status set-note" id="firstStatus" aria-live="polite">${errorNote(text)}</div>${button('לנסות שוב', { wide: true, attrs: { id: 'retry' } })}`);
  document.getElementById('retry').addEventListener('click', () => location.reload());
}
