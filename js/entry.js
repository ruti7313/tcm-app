/* The screens shown before the app starts: the first download of the content, loading the content file, and signing in. */
import { api, USER_KEY, mergeProgress, readLocalProgress, writeLocalProgress } from './sync.js';
import { installPack } from './pack.js';
import { topBar, button, fileBtn, field, message, watchHead } from './ui.js';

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
  try {
    const r = await api({ action: 'login', code });
    if (!r.ok) { fail(r.error === 'bad-code' ? 'הקוד לא נמצא. כדאי לבדוק אותו מול מה שקיבלת.' : 'משהו השתבש. אפשר לנסות שוב.'); return; }
    localStorage.setItem(USER_KEY, JSON.stringify({ code, name: r.name, admin: !!r.admin }));
    await writeLocalProgress(mergeProgress(readLocalProgress(), r.progress));
    localStorage.setItem('tcm-dirty', '1');
    location.reload();
  } catch (x) { fail('אין חיבור לאינטרנט. הכניסה הראשונה צריכה אינטרנט.'); }
}

/* ---------- first load of the content ---------- */
/* the content comes down by itself the first time the app opens on the site. Returns the line that shows the progress */
export function firstDownload(){
  showEntryPage('ברוכה הבאה', 'התוכן יורד למכשיר בפעם הראשונה. אחרי זה הכל נשמר במכשיר ועובד גם בלי אינטרנט.',
    `<section class="card set" data-head><p class="status" id="firstStatus" aria-live="polite">מורידה את התוכן…</p></section>`);
  return document.getElementById('firstStatus');
}
export function welcome(err){
  showEntryPage('ברוכה הבאה', 'כדי להתחיל צריך לטעון פעם אחת את קובץ התוכן (קובץ שמסתיים ב-<span dir="ltr">.tcm</span>) שקיבלת. אחרי זה הכל נשמר במכשיר ועובד גם בלי אינטרנט.',
    `<section class="card set" data-head>${fileBtn('בחירת קובץ התוכן', { id: 'firstFile', wide: true })}<div class="status set-note" id="firstStatus" aria-live="polite">${err ? errorNote(err) : ''}</div></section>`);
  document.getElementById('firstFile').addEventListener('change', loadFirstContent);
}
async function loadFirstContent(e){
  const file = e.target.files[0], status = document.getElementById('firstStatus');
  if (!file) return;
  e.target.value = '';                   // so choosing the same file again, after a failure, starts again
  try { await installPack(file, status); location.hash = ''; location.reload(); }
  catch (x) { status.innerHTML = errorNote(x?.message || 'הטעינה נכשלה. אפשר לנסות שוב.'); }
}
