/* The two screens shown before the app starts: loading the content file, and signing in. */
import { api, USER_KEY, mergeProgress, readLocalProgress, writeLocalProgress } from './sync.js';
import { installPack } from './pack.js';

export function loginScreen(msg){
  const app = document.getElementById('app');
  app.innerHTML = `<header class="bar"><div class="bar-in"><span class="bar-t">לימוד רפואה סינית</span></div></header>
  <main id="main" class="wrap welcome" tabindex="-1"><h1 class="large">כניסה</h1>
  <p class="sub">מקלידים את קוד הכניסה האישי שקיבלת מרותי. צריך לעשות את זה רק פעם אחת בכל מכשיר.</p>
  <form class="card set" id="loginForm"><label class="lbl" for="code">קוד כניסה</label>
  <input id="code" class="inp" autocomplete="username" autocapitalize="none" spellcheck="false" dir="ltr" required>
  <button class="btn fill" type="submit">כניסה</button><p class="status" id="loginStatus" aria-live="polite">${msg || ''}</p></form></main>`;
  const f = document.getElementById('loginForm'), st = document.getElementById('loginStatus');
  document.getElementById('code').focus();
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const code = document.getElementById('code').value.trim();
    if (!code) return;
    st.textContent = 'בודקת…'; f.querySelector('button').disabled = true;
    try {
      const r = await api({ action: 'login', code });
      if (!r.ok) { st.textContent = r.error === 'bad-code' ? 'הקוד לא נמצא. כדאי לבדוק אותו מול מה שקיבלת.' : 'משהו השתבש. אפשר לנסות שוב.'; f.querySelector('button').disabled = false; return; }
      localStorage.setItem(USER_KEY, JSON.stringify({ code, name: r.name, admin: !!r.admin }));
      const merged = mergeProgress(readLocalProgress(), r.progress);
      await writeLocalProgress(merged);
      localStorage.setItem('tcm-dirty', '1');
      location.reload();
    } catch (x) { st.textContent = 'אין חיבור לאינטרנט. הכניסה הראשונה צריכה אינטרנט.'; f.querySelector('button').disabled = false; }
  });
}
export function welcome(err){
  const app = document.getElementById('app');
  app.innerHTML = `<header class="bar"><div class="bar-in"><span class="bar-t">לימוד רפואה סינית</span></div></header>
  <main id="main" class="wrap welcome" tabindex="-1"><h1 class="large">ברוכה הבאה</h1>
  <p class="sub">כדי להתחיל צריך לטעון פעם אחת את קובץ התוכן (קובץ שמסתיים ב-<span dir="ltr">.tcm</span>) שקיבלת. אחרי זה הכל נשמר במכשיר ועובד גם בלי אינטרנט.</p>
  <section class="card set"><label class="btn fill file">בחירת קובץ התוכן<input type="file" id="firstFile"></label><p class="status" id="firstStatus" aria-live="polite">${err ? err : ''}</p></section></main>`;
  document.getElementById('firstFile').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return; const st = document.getElementById('firstStatus');
    try { await installPack(f, st); location.hash = ''; location.reload(); } catch (x) { st.textContent = x.message || 'הטעינה נכשלה. אפשר לנסות שוב.'; }
  });
}
