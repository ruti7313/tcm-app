/* The two screens shown before the app starts: loading the content file, and signing in. */
import { api, USER_KEY, mergeProgress, readLocalProgress, writeLocalProgress } from './sync.js';
import { installPack } from './pack.js';

function showEntryPage(title, intro, body){
  document.getElementById('app').innerHTML = `<header class="bar"><div class="bar-in"><span class="bar-t">לימוד רפואה סינית</span></div></header>
  <main id="main" class="wrap welcome" tabindex="-1"><h1 class="large">${title}</h1>
  <p class="sub">${intro}</p>
  ${body}</main>`;
}

/* ---------- signing in ---------- */
export function loginScreen(msg){
  showEntryPage('כניסה', 'מקלידים את קוד הכניסה האישי שקיבלת מרותי. צריך לעשות את זה רק פעם אחת בכל מכשיר.',
    `<form class="card set" id="loginForm"><label class="lbl" for="code">קוד כניסה</label>
  <input id="code" name="code" class="inp" autocomplete="username" autocapitalize="none" spellcheck="false" dir="ltr" required>
  <button class="btn fill" type="submit">כניסה</button><p class="status" id="loginStatus" aria-live="polite">${msg || ''}</p></form>`);
  document.getElementById('code').focus();
  document.getElementById('loginForm').addEventListener('submit', signIn);
}
async function signIn(e){
  e.preventDefault();
  const form = e.currentTarget, button = form.querySelector('button'), status = document.getElementById('loginStatus');
  const code = form.elements.code.value.trim();
  if (!code) return;
  const fail = text => { status.textContent = text; button.disabled = false; };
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

/* ---------- first load of the content file ---------- */
export function welcome(err){
  showEntryPage('ברוכה הבאה', 'כדי להתחיל צריך לטעון פעם אחת את קובץ התוכן (קובץ שמסתיים ב-<span dir="ltr">.tcm</span>) שקיבלת. אחרי זה הכל נשמר במכשיר ועובד גם בלי אינטרנט.',
    `<section class="card set"><label class="btn fill file">בחירת קובץ התוכן<input type="file" id="firstFile"></label><p class="status" id="firstStatus" aria-live="polite">${err || ''}</p></section>`);
  document.getElementById('firstFile').addEventListener('change', loadFirstContent);
}
async function loadFirstContent(e){
  const file = e.target.files[0], status = document.getElementById('firstStatus');
  if (!file) return;
  e.target.value = '';                   // so choosing the same file again, after a failure, starts again
  try { await installPack(file, status); location.hash = ''; location.reload(); }
  catch (x) { status.textContent = x.message || 'הטעינה נכשלה. אפשר לנסות שוב.'; }
}
