/* Settings screen: content version and updates, the account, progress backup, installing on the device. */
import { B, state, user, LS, norm, setState, save, render, parse, totals, pushNow, installedMsg, remoteUpd, contentUpdate, registerScreen, onClick } from './core.js';
import { USER_KEY } from './sync.js';
import { Store } from './store.js';
import { installPack, downloadLatest } from './pack.js';
import { esc, nf, tag, button, fileBtn, topBar, backBtn, message, confirmBox, syncNotice } from './ui.js';

const DIRTY_KEY = 'tcm-dirty';           // core sets it on every change and removes it only after the server confirmed a save
const SEND_TIMEOUT = 20000;              // how long signing out waits for the server before asking the learner
const byId = id => document.getElementById(id);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/* ---------- the page ---------- */
/* the title sits on the backdrop and carries data-head: the bar is loose buttons until the title scrolls under it */
function settingsView(){
  const T = totals();
  return `${topBar({ start: backBtn(), title: 'הגדרות' })}${syncNotice()}
  <main id="main" class="wrap" tabindex="-1">
  <h1 class="large" data-head>הגדרות ועדכונים</h1>
  ${noticesHtml()}
  ${contentSection(T)}
  ${user ? accountSection() : ''}
  ${backupSection(T)}
  ${installSection()}
  </main>`;
}
function noticesHtml(){
  const installed = installedMsg && installedMsg.was
    ? message({ kind: 'ok', text: `התוכן עודכן לגרסה של ${installedMsg.date}. ההתקדמות שלך נשמרה.${installedMsg.notes ? ` מה חדש: ${installedMsg.notes}` : ''}` })
    : '';
  const waiting = !remoteUpd ? ''
    : contentUpdate.state === 'err' ? message({ title: 'יש גרסת תוכן חדשה', text: `${remoteUpd.date || ''} ההורדה לא הצליחה.`.trim(), action: button('להוריד ולהתקין', { sm: true, attrs: { 'data-set': 'remote' } }) })
    : message({ kind: 'wait', title: 'תוכן חדש יורד למכשיר', text: 'הסימונים שלך נשארים. ההתקדמות של ההורדה מופיעה למטה, ב"גרסת התוכן".' });
  return installed + waiting;
}
function contentSection(T){
  return `<section class="card set" aria-labelledby="sec-content"><h2 id="sec-content">גרסת התוכן</h2>
    <p>גרסה מתאריך <b>${esc(B.date || '')}</b> <span class="en num" dir="ltr">${esc(B.version || '')}</span></p>
    <div class="acts">${tag(`${nf.format(T.chapters)} פרקים`)}${tag(`${nf.format(T.qT)} שאלות`)}</div>
    ${B.notes ? `<p class="muted">${esc(B.notes)}</p>` : ''}
    <h3>עדכון תוכן</h3>
    <p>קיבלת קובץ עדכון (מסתיים ב-<span dir="ltr">.tcm</span>)? בוחרים אותו כאן. התוכן מתחלף, וכל הסימונים שלך (ידעתי / לא ידעתי, פרקים שלמדתי) נשארים.</p>
    <div class="acts">${fileBtn('בחירת קובץ עדכון', { id: 'packFile' })}</div>
    <div class="status set-note" id="packStatus" aria-live="polite">${esc(contentUpdate.state === 'run' ? contentUpdate.said : '')}</div>
  </section>`;
}
function accountSection(){
  return `<section class="card set" aria-labelledby="sec-account"><h2 id="sec-account">החשבון שלי</h2>
    ${user.name ? `<p>נכנסת בשם <b>${esc(user.name)}</b>.</p>` : ''}
    <div id="logoutActs" aria-live="polite">${logoutStep('idle')}</div>
    <p class="status" id="logoutStatus" aria-live="polite"></p>
  </section>`;
}
function backupSection(T){
  const where = user
    ? 'ההתקדמות נשמרת במכשיר הזה, וכשיש אינטרנט היא נשלחת גם לשרת. כך היא מחכה לך בכל מכשיר שנכנסים אליו עם הקוד שלך. קובץ גיבוי הוא עותק נוסף שנשאר אצלך, ואפשר לשחזר ממנו בכל מכשיר.'
    : 'ההתקדמות נשמרת במכשיר הזה בלבד. כדאי לשמור מדי פעם קובץ גיבוי, למשל לפני החלפת מכשיר. אפשר גם להעביר את ההתקדמות למכשיר אחר עם הקובץ הזה.';
  return `<section class="card set" aria-labelledby="sec-backup"><h2 id="sec-backup">גיבוי ההתקדמות</h2>
    <p>${where}</p>
    <div class="acts">${tag(`${nf.format(T.learned)} פרקים שלמדתי`)}${tag(`${nf.format(T.qK)} שאלות שידעתי`, 'k')}${tag(`${nf.format(T.qU)} שלא ידעתי`, 'u')}</div>
    <div class="acts">${button('שמירת קובץ גיבוי', { kind: 'tint', attrs: { 'data-set': 'backup' } })}${fileBtn('שחזור מקובץ גיבוי', { id: 'restoreFile', kind: 'tint' })}</div>
    <div class="status set-note" id="restoreStatus" aria-live="polite"></div>
  </section>`;
}
function installSection(){
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const how = standalone
    ? `<p>האפליקציה מותקנת ועובדת גם בלי אינטרנט.</p>`
    : `<ul class="pts"><li><b>באייפון:</b> בספארי, כפתור השיתוף ואז "הוספה למסך הבית".</li><li><b>באנדרואיד:</b> בכרום, תפריט שלוש הנקודות ואז "התקנת אפליקציה" או "הוספה למסך הבית".</li><li><b>במחשב:</b> בכרום או באדג', סמל ההתקנה בשורת הכתובת.</li></ul>`;
  return `<section class="card set" aria-labelledby="sec-install"><h2 id="sec-install">התקנה במכשיר</h2>${how}</section>`;
}
/* the outcome of an action, as a message in its status line. A status line that sits inside a message
   (the "new content" message on the home screen) gets plain text */
function showNote(status, kind, text){
  if (!status) return;
  if (status.closest('.banner')) status.textContent = text;
  else status.innerHTML = message({ kind, text });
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
    showNote(status, 'ok', 'ההתקדמות שוחזרה ומוזגה עם מה שכבר היה במכשיר.');
    setTimeout(() => render(true), 1200);
  } catch (x) { showNote(status, 'err', 'זה לא נראה כמו קובץ גיבוי של האפליקציה.'); }
}

/* ---------- signing out: the progress on the device is deleted only after the server confirmed it has it,
   or after the learner chose to leave without it ---------- */
const UNSAVED_ACTS = [['logout-send', 'לנסות לשלוח שוב', 'fill'], ['backup', 'שמירת קובץ גיבוי', 'tint'], ['logout-anyway', 'לצאת בלי לשמור', 'danger'], ['logout-cancel', 'ביטול', 'tint']];
/* idle: the button. confirm: the question. unsaved: what was not sent, and the four ways on from there */
function logoutStep(step){
  if (step === 'confirm') return confirmBox({ text: 'לצאת מהחשבון במכשיר הזה?', yes: { label: 'כן, לצאת', attrs: { 'data-set': 'logout-send' } }, no: { label: 'ביטול', attrs: { 'data-set': 'logout-cancel' } } });
  if (step === 'unsaved') return message({ kind: 'err', text: unsavedMessage(),
    action: `<div class="acts">${UNSAVED_ACTS.map(([action, label, kind]) => button(label, { kind, sm: true, attrs: { 'data-set': action } })).join('')}</div>` });
  return `<div class="acts">${button('יציאה מהחשבון', { kind: 'tint', attrs: { 'data-set': 'logout' } })}</div>`;
}
function showLogoutStep(step){
  const acts = byId('logoutActs');
  if (!acts) return;                     // the learner moved to another screen meanwhile
  acts.innerHTML = logoutStep(step);
  byId('logoutStatus').textContent = '';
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
  if (!confirmed || localStorage.getItem(DIRTY_KEY)) showLogoutStep('unsaved');
  else await signOut();
}
async function signOut(){
  [USER_KEY, LS, DIRTY_KEY, 'tcm-last', 'tcm-recent'].forEach(key => localStorage.removeItem(key));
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
  showNote(status, 'err', index
    ? `${fromApp} התוכן הקודם נשאר במכשיר. אפשר לנסות שוב.`
    : 'העדכון נעצר באמצע, והתוכן במכשיר לא שלם. כדאי לנסות שוב עכשיו, בלי לסגור את האפליקציה. ההתקדמות שלך שמורה.');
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

/* New content on the server comes down and is installed by itself, with nothing to press. The page starts again
   with the new content at once when she is on the home or the settings screen; in the middle of a chapter it waits
   for her next move to another screen, so nothing is taken from under her. A download that failed leaves the old
   content in place and a button to try again. */
function restartWhenFree(){
  const view = parse().view;
  if (view === 'home' || view === 'settings') { location.reload(); return; }
  window.addEventListener('hashchange', () => location.reload(), { once: true });
}
async function installBySelf(){
  if (contentUpdate.state === 'run' || contentUpdate.state === 'done') return;
  contentUpdate.state = 'run'; contentUpdate.said = '';
  const line = { set textContent(text){ contentUpdate.said = text; const shown = byId('packStatus'); if (shown) shown.textContent = text; } };
  try {
    await (user ? downloadLatest(user.code, line) : downloadSiteContent(line));
    contentUpdate.state = 'done';
    restartWhenFree();
  } catch (x) { contentUpdate.state = 'err'; contentUpdate.said = ''; render(true); }
}
window.addEventListener('tcm-remote-update', () => { installBySelf(); });

/* ---------- events ---------- */
const ACTIONS = {
  backup: saveBackup,
  remote: installFromServer,
  logout: () => showLogoutStep('confirm'),
  'logout-cancel': () => showLogoutStep('idle'),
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
  if (t.id === 'packFile' && file) installFromFile(file);
  if (t.id === 'restoreFile' && file) restoreBackup(file);
  if (file) t.value = '';                // so choosing the same file again, after a failure, starts again
}

registerScreen('settings', { view: settingsView, click: settingsClick, change: settingsChange });
onClick(t => t.dataset.set === 'remote' && settingsClick(t));       // the "new content" banner also shows on the home screen
