/* Settings screen: content version and updates, the account, progress backup, the theme, installing on the device. */
import { B, state, user, LS, norm, setState, save, render, totals, pushNow, installedMsg, remoteUpd, registerScreen, onClick } from './core.js';
import { USER_KEY } from './sync.js';
import { Store } from './store.js';
import { installPack, downloadLatest } from './pack.js';
import { esc, nf, CHEV, syncNotice } from './ui.js';

const DIRTY_KEY = 'tcm-dirty';           // core sets it on every change and removes it only after the server confirmed a save
const SEND_TIMEOUT = 20000;              // how long signing out waits for the server before asking the learner
const byId = id => document.getElementById(id);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/* ---------- the page ---------- */
function settingsView(){
  const T = totals();
  return `<header class="bar"><div class="bar-in"><a class="back" href="#home">${CHEV}<span>כל הפרקים</span></a><span class="bar-t">הגדרות</span><span class="bar-sp"></span></div></header>${syncNotice()}
  <main id="main" class="wrap rd set-pg" tabindex="-1"><div class="col">
  <h1 class="large">הגדרות ועדכונים</h1>
  ${noticesHtml()}
  ${contentSection(T)}
  ${user ? accountSection() : ''}
  ${backupSection(T)}
  ${themeSection()}
  ${installSection()}
  </div></main>`;
}
function noticesHtml(){
  const installed = installedMsg && installedMsg.was
    ? `<p class="banner ok" role="status">התוכן עודכן לגרסה של ${esc(installedMsg.date)}. ההתקדמות שלך נשמרה.${installedMsg.notes ? ` מה חדש: ${esc(installedMsg.notes)}` : ''}</p>`
    : '';
  const waiting = remoteUpd
    ? `<p class="banner" role="status">יש גרסת תוכן חדשה (${esc(remoteUpd.date || '')}). <button class="btn tint sm" data-set="remote">להוריד ולהתקין</button></p>`
    : '';
  return installed + waiting;
}
function contentSection(T){
  return `<section class="card set" aria-labelledby="sec-content"><h2 id="sec-content">גרסת התוכן</h2>
    <p>גרסה מתאריך <b>${esc(B.date || '')}</b> <span class="en num" dir="ltr">${esc(B.version || '')}</span></p>
    <p class="muted">${nf.format(T.chapters)} פרקים · ${nf.format(T.qT)} שאלות${B.notes ? ` · ${esc(B.notes)}` : ''}</p>
    <h3>עדכון תוכן</h3>
    <p>קיבלת קובץ עדכון (מסתיים ב-<span dir="ltr">.tcm</span>)? בוחרים אותו כאן. התוכן מתחלף, וכל הסימונים שלך (ידעתי / לא ידעתי, פרקים שלמדתי) נשארים.</p>
    <label class="btn fill file">בחירת קובץ עדכון<input type="file" id="packFile"></label>
    <p class="status" id="packStatus" aria-live="polite"></p>
  </section>`;
}
function accountSection(){
  return `<section class="card set" aria-labelledby="sec-account"><h2 id="sec-account">החשבון שלי</h2>
    <div class="acts" id="logoutActs">${logoutButtons('idle')}</div>
    <p class="status" id="logoutStatus" aria-live="polite"></p>
  </section>`;
}
function backupSection(T){
  const where = user
    ? 'ההתקדמות נשמרת במכשיר הזה, וכשיש אינטרנט היא נשלחת גם לשרת. כך היא מחכה לך בכל מכשיר שנכנסים אליו עם הקוד שלך. קובץ גיבוי הוא עותק נוסף שנשאר אצלך, ואפשר לשחזר ממנו בכל מכשיר.'
    : 'ההתקדמות נשמרת במכשיר הזה בלבד. כדאי לשמור מדי פעם קובץ גיבוי, למשל לפני החלפת מכשיר. אפשר גם להעביר את ההתקדמות למכשיר אחר עם הקובץ הזה.';
  return `<section class="card set" aria-labelledby="sec-backup"><h2 id="sec-backup">גיבוי ההתקדמות</h2>
    <p>${where}</p>
    <p class="muted">עד עכשיו: ${nf.format(T.learned)} פרקים שלמדתי, ${nf.format(T.qK)} שאלות שידעתי, ${nf.format(T.qU)} שלא ידעתי.</p>
    <div class="acts"><button class="btn tint" data-set="backup">שמירת קובץ גיבוי</button><label class="btn tint file">שחזור מקובץ גיבוי<input type="file" id="restoreFile"></label></div>
    <p class="status" id="restoreStatus" aria-live="polite"></p>
  </section>`;
}
const THEMES = [['', 'לפי המכשיר'], ['light', 'בהיר'], ['dark', 'כהה']];
function themeSection(){
  const current = window.TcmTheme.get() || '';
  const options = THEMES.map(([value, label]) => `<option value="${value}" ${value === current ? 'selected' : ''}>${label}</option>`).join('');
  return `<section class="card set" aria-labelledby="sec-theme"><h2 id="sec-theme">מראה</h2>
    <p>בהיר, כהה, או לפי ההגדרה של המכשיר.</p>
    <div class="acts"><label class="sel set-theme"><span class="vh">מראה האפליקציה</span><select id="themeSel">${options}</select></label></div>
  </section>`;
}
function installSection(){
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const how = standalone
    ? `<p>האפליקציה מותקנת ועובדת גם בלי אינטרנט.</p>`
    : `<p><b>באייפון:</b> בספארי, כפתור השיתוף ואז "הוספה למסך הבית".<br><b>באנדרואיד:</b> בכרום, תפריט שלוש הנקודות ואז "התקנת אפליקציה" או "הוספה למסך הבית".<br><b>במחשב:</b> בכרום או באדג', סמל ההתקנה בשורת הכתובת.</p>`;
  return `<section class="card set" aria-labelledby="sec-install"><h2 id="sec-install">התקנה במכשיר</h2>${how}</section>`;
}

/* ---------- backup file ---------- */
function shareOrDownload(blob, name){
  const file = new File([blob], name, { type: blob.type });
  const onPhone = /iPhone|iPad|Android/.test(navigator.userAgent);
  if (onPhone && navigator.canShare && navigator.canShare({ files: [file] })) return navigator.share({ files: [file] }).catch(() => {});
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  document.body.append(link);
  link.click();
  setTimeout(() => { URL.revokeObjectURL(link.href); link.remove(); }, 2000);
}
function saveBackup(){
  const now = new Date();
  const stamp = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  const backup = { format: 'tcm-progress', saved: now.toISOString(), learned: state.learned, ans: state.ans };
  shareOrDownload(new Blob([JSON.stringify(backup, null, 1)], { type: 'application/json' }), `tcm-progress-${stamp}.json`);
}
async function restoreBackup(file){
  const status = byId('restoreStatus');
  try {
    const backup = JSON.parse(await file.text());
    if (!backup || backup.format !== 'tcm-progress') throw new Error('not a backup');
    const saved = norm(backup), merged = norm(state);
    for (const chapter in saved.learned) if (saved.learned[chapter]) merged.learned[chapter] = true;
    for (const chapter in saved.ans) {
      const marks = merged.ans[chapter] || (merged.ans[chapter] = {});
      for (const question in saved.ans[chapter]) if (saved.ans[chapter][question]) marks[question] = saved.ans[chapter][question];
    }
    setState(merged);
    save();
    status.textContent = 'ההתקדמות שוחזרה ומוזגה עם מה שכבר היה במכשיר.';
    setTimeout(() => render(true), 1200);
  } catch (x) { status.textContent = 'זה לא נראה כמו קובץ גיבוי של האפליקציה.'; }
}

/* ---------- signing out: the progress on the device is deleted only after the server confirmed it has it,
   or after the learner chose to leave without it ---------- */
const LOGOUT_STEPS = {
  idle: [['logout', 'יציאה מהחשבון']],
  confirm: [['logout-send', 'כן, לצאת'], ['logout-cancel', 'ביטול']],
  unsaved: [['logout-send', 'לנסות לשלוח שוב'], ['backup', 'שמירת קובץ גיבוי'], ['logout-anyway', 'לצאת בלי לשמור'], ['logout-cancel', 'ביטול']],
};
function logoutButtons(step){
  return LOGOUT_STEPS[step].map(([action, label]) => `<button class="btn tint" data-set="${action}">${label}</button>`).join('');
}
function showLogoutStep(step, message){
  const acts = byId('logoutActs');
  if (!acts) return;                     // the learner moved to another screen meanwhile
  acts.innerHTML = logoutButtons(step);
  byId('logoutStatus').textContent = message;
  acts.querySelector('button').focus();
}
function unsavedMessage(){
  const why = navigator.onLine ? 'לא התקבל אישור מהשרת שהשינויים האחרונים נשמרו.' : 'אין כרגע אינטרנט, ולכן השינויים האחרונים לא נשלחו לשרת.';
  return `${why} אם תצאי עכשיו, הם יימחקו מהמכשיר הזה. אפשר לנסות שוב, או לשמור קודם קובץ גיבוי.`;
}
async function sendThenSignOut(){
  byId('logoutActs').querySelectorAll('button').forEach(b => { b.disabled = true; });
  byId('logoutStatus').textContent = 'שולחת את ההתקדמות האחרונה…';
  const confirmed = await Promise.race([pushNow(), wait(SEND_TIMEOUT).then(() => false)]);
  if (!confirmed || localStorage.getItem(DIRTY_KEY)) showLogoutStep('unsaved', unsavedMessage());
  else await signOut();
}
async function signOut(){
  [USER_KEY, LS, DIRTY_KEY, 'tcm-last'].forEach(key => localStorage.removeItem(key));
  await Store.saveProgress(norm(null)).catch(() => {});
  location.hash = '';
  location.reload();
}

/* ---------- content updates ---------- */
async function downloadSiteContent(status){
  const response = await fetch('content.tcm', { cache: 'no-store' });
  if (!response.ok) throw new Error('ההורדה נכשלה.');
  return installPack(await response.blob(), status);
}
/* after a failed install the status line says what is true: the old content is still there, or it is not */
async function installFailed(error, status){
  const index = await Store.index().catch(() => null);
  if (index && index.version !== B.version) { location.reload(); return; }      // the new content did go in
  const fromApp = /[א-ת]/.test(error && error.message || '') ? error.message : 'העדכון נכשל.';
  status.textContent = index
    ? `${fromApp} התוכן הקודם נשאר במכשיר. אפשר לנסות שוב.`
    : 'העדכון נעצר באמצע, והתוכן במכשיר לא שלם. כדאי לנסות שוב עכשיו, בלי לסגור את האפליקציה. ההתקדמות שלך שמורה.';
}
async function installFromFile(file){
  const status = byId('packStatus');
  try { await installPack(file, status); location.reload(); }
  catch (x) { await installFailed(x, status); }
}
async function installFromServer(button){
  const status = byId('packStatus');
  button.disabled = true;
  try { await (user ? downloadLatest(user.code, status) : downloadSiteContent(status)); location.reload(); }
  catch (x) { await installFailed(x, status); button.disabled = false; }
}

/* ---------- events ---------- */
const ACTIONS = {
  backup: saveBackup,
  remote: installFromServer,
  logout: () => showLogoutStep('confirm', ''),
  'logout-cancel': () => showLogoutStep('idle', ''),
  'logout-send': sendThenSignOut,
  'logout-anyway': signOut,
};
function settingsClick(t){
  const action = ACTIONS[t.dataset.set];
  if (!action) return false;
  action(t);
  return true;
}
function settingsChange(e){
  const t = e.target, file = t.files && t.files[0];
  if (t.id === 'themeSel') window.TcmTheme.set(t.value || null);
  if (t.id === 'packFile' && file) installFromFile(file);
  if (t.id === 'restoreFile' && file) restoreBackup(file);
  if (file) t.value = '';                // so choosing the same file again, after a failure, starts again
}

registerScreen('settings', { view: settingsView, click: settingsClick, change: settingsChange });
onClick(t => t.dataset.set === 'remote' && settingsClick(t));       // the "new content" banner also shows on the home screen
