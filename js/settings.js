/* Settings screen: content version and updates, the account, progress backup, installing on the device. */
import { B, state, user, LS, norm, setState, save, render, totals, pushNow, installedMsg, remoteUpd, registerScreen, onClick } from './core.js';
import { USER_KEY } from './sync.js';
import { Store } from './store.js';
import { installPack, downloadLatest } from './pack.js';
import { esc, nf, CHEV } from './ui.js';

function settingsView(){
  const T = totals(), standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  return `<header class="bar"><div class="bar-in"><a class="back" href="#home">${CHEV}<span>כל הפרקים</span></a><span class="bar-t">הגדרות</span><span class="bar-sp"></span></div></header>
  <main id="main" class="wrap rd set-pg" tabindex="-1"><div class="col">
  <h1 class="large">הגדרות ועדכונים</h1>
  ${installedMsg && installedMsg.was ? `<p class="banner ok" role="status">התוכן עודכן לגרסה של ${esc(installedMsg.date)}. ההתקדמות שלך נשמרה.${installedMsg.notes ? ` מה חדש: ${esc(installedMsg.notes)}` : ''}</p>` : ''}
  ${remoteUpd ? `<p class="banner" role="status">יש גרסת תוכן חדשה (${esc(remoteUpd.date || '')}). <button class="btn tint sm" data-set="remote">להוריד ולהתקין</button></p>` : ''}
  <section class="card set" aria-labelledby="s1"><h2 id="s1">גרסת התוכן</h2>
    <p>גרסה מתאריך <b>${esc(B.date || '')}</b> <span class="en num" dir="ltr">${esc(B.version || '')}</span></p>
    <p class="muted">${nf.format(T.chapters)} פרקים · ${nf.format(T.qT)} שאלות${B.notes ? ` · ${esc(B.notes)}` : ''}</p>
    <h3>עדכון תוכן</h3>
    <p>קיבלת קובץ עדכון (מסתיים ב-<span dir="ltr">.tcm</span>)? בוחרים אותו כאן. התוכן מתחלף, וכל הסימונים שלך (ידעתי / לא ידעתי, פרקים שלמדתי) נשארים.</p>
    <label class="btn fill file">בחירת קובץ עדכון<input type="file" id="packFile"></label>
    <p class="status" id="packStatus" aria-live="polite"></p>
  </section>
  ${user ? `<section class="card set" aria-labelledby="s0"><h2 id="s0">החשבון שלי</h2><div class="acts"><button class="btn tint" data-set="logout">יציאה מהחשבון</button></div><p class="status" id="logoutStatus" aria-live="polite"></p></section>` : ''}
  <section class="card set" aria-labelledby="s2"><h2 id="s2">גיבוי ההתקדמות</h2>
    <p>ההתקדמות נשמרת במכשיר הזה בלבד. כדאי לשמור מדי פעם קובץ גיבוי, למשל לפני החלפת מכשיר. אפשר גם להעביר את ההתקדמות למכשיר אחר עם הקובץ הזה.</p>
    <p class="muted">עד עכשיו: ${nf.format(T.learned)} פרקים שלמדתי, ${nf.format(T.qK)} שאלות שידעתי, ${nf.format(T.qU)} שלא ידעתי.</p>
    <div class="acts"><button class="btn tint" data-set="backup">שמירת קובץ גיבוי</button><label class="btn tint file">שחזור מקובץ גיבוי<input type="file" id="restoreFile"></label></div>
    <p class="status" id="restoreStatus" aria-live="polite"></p>
  </section>
  <section class="card set" aria-labelledby="s3"><h2 id="s3">התקנה במכשיר</h2>
    ${standalone ? `<p>האפליקציה מותקנת ועובדת גם בלי אינטרנט.</p>` : `<p><b>באייפון:</b> בספארי, כפתור השיתוף ואז "הוספה למסך הבית".<br><b>באנדרואיד:</b> בכרום, תפריט שלוש הנקודות ואז "התקנת אפליקציה" או "הוספה למסך הבית".<br><b>במחשב:</b> בכרום או באדג', סמל ההתקנה בשורת הכתובת.</p>`}
  </section></div></main>`;
}
function share(blob, name){
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare && /iPhone|iPad|Android/.test(navigator.userAgent) && navigator.canShare({ files: [file] })) return navigator.share({ files: [file] }).catch(() => {});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}
function settingsClick(t, e){
  if (t.dataset.set === 'backup') {
    const d = new Date(), stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    share(new Blob([JSON.stringify({ format: 'tcm-progress', saved: d.toISOString(), learned: state.learned, ans: state.ans }, null, 1)], { type: 'application/json' }), `tcm-progress-${stamp}.json`);
    return true;
  }
  if (t.dataset.set === 'logout') {
    const st = document.getElementById('logoutStatus');
    if (t.dataset.sure !== '1') { t.dataset.sure = '1'; t.textContent = 'כן, לצאת'; st.textContent = localStorage.getItem('tcm-dirty') ? 'יש שינויים שעוד לא נשלחו, כי אין כרגע אינטרנט. אם תצאי עכשיו הם יימחקו.' : ''; return true; }
    t.disabled = true; st.textContent = 'שולחת את ההתקדמות האחרונה…';
    pushNow().finally(async () => { localStorage.removeItem(USER_KEY); localStorage.removeItem(LS); localStorage.removeItem('tcm-dirty'); await Store.saveProgress({ learned: {}, ans: {}, t: 0 }).catch(() => {}); location.hash = ''; location.reload(); });
    return true;
  }
  if (t.dataset.set === 'remote') {
    const st = document.getElementById('packStatus'); t.disabled = true;
    (user ? downloadLatest(user.code, st) : fetch('content.tcm', { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error('ההורדה נכשלה.'); return r.blob(); }).then(b => installPack(b, st))).then(() => location.reload()).catch(x => { st.textContent = x.message || 'ההורדה נכשלה.'; t.disabled = false; });
    return true;
  }
  return false;
}
async function settingsChange(e){
  const t = e.target, f = t.files && t.files[0];
  if (!f) return;
  if (t.id === 'packFile') {
    const st = document.getElementById('packStatus');
    try { await installPack(f, st); location.reload(); } catch (x) { st.textContent = x.message || 'העדכון נכשל. התוכן הקודם לא נפגע אם לא הופיעה הודעת הצלחה, אפשר לנסות שוב.'; }
  }
  if (t.id === 'restoreFile') {
    const st = document.getElementById('restoreStatus');
    try {
      const s = JSON.parse(await f.text());
      if (!s || s.format !== 'tcm-progress') throw 0;
      const m = { learned: { ...state.learned, ...s.learned }, ans: { ...state.ans } };
      for (const k in s.ans || {}) m.ans[k] = { ...(state.ans[k] || {}), ...s.ans[k] };
      setState(norm(m)); save(); st.textContent = 'ההתקדמות שוחזרה ומוזגה עם מה שכבר היה במכשיר.'; setTimeout(() => render(true), 1200);
    } catch (x) { st.textContent = 'זה לא נראה כמו קובץ גיבוי של האפליקציה.'; }
  }
}

registerScreen('settings', { view: () => settingsView(), click: (t, r, e) => settingsClick(t, e), change: settingsChange });
onClick((t, r, e) => t.dataset.set === 'remote' && settingsClick(t, e));       // the "new content" banner also shows on the home screen
