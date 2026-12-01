/* Admin screen (only for users marked מנהלת = כן in the sheet): learners, content updates, recent sign-ins. */
import { B, user, isAdmin, parse, render, registerScreen } from './core.js';
import { api } from './sync.js';
import { esc, nf, topBar, backBtn, button, tag, message, field, syncNotice } from './ui.js';

let adminData = null;   // the server's overview, or { error }
let adminBusy = false;
let adminMsg = null;    // the result of the last action, shown above the sections: { text, title, kind, action }

function loadAdmin(){
  if (adminBusy) return;
  adminBusy = true;
  api({ action: 'admin_overview', code: user.code })
    .then(r => { adminData = r.ok ? r : { error: r.error }; })
    .catch(() => { adminData = { error: 'net' }; })
    .finally(() => { adminBusy = false; if (parse().view === 'admin') render(true); });
}
/* loads the data again and shows the result of the action that was just done. msg: what done() or failed() gives, or nothing */
function reloadAdmin(msg){
  adminMsg = msg || null;
  adminData = null;
  render(true);
}
/* a sign-in code in a message is a tag of its own: it stays on one line, so it is read and copied whole */
const done = (text, title = '', code = '') => ({ text, title, kind: 'ok', action: code ? tag(code, 'ink') : '' });
const failed = text => ({ text, title: '', kind: 'err' });
/* a sign-in code that cannot be guessed: 8 random characters, without the ones that are easy to confuse (0/o, 1/l/i) */
const CODE_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789', MIN_CODE = 10;
function newCode(){
  const picks = crypto.getRandomValues(new Uint8Array(8));
  return 'tcm-' + [...picks].map(n => CODE_CHARS[n % CODE_CHARS.length]).join('');
}
const isShort = code => String(code || '').trim().length < MIN_CODE;

/* ---------- the page frame ---------- */
/* the title sits on the backdrop and carries data-head: the bar is loose above it, and shows the title once it scrolled away */
function page(body){
  return topBar({ start: backBtn(), title: 'ניהול' }) + syncNotice() + `<main id="main" class="wrap adm" tabindex="-1"><h1 class="large" data-head>ניהול</h1>${body}</main>`;
}
const reloadBtn = (label, kind) => button(label, { kind, sm: true, ic: 'redo', attrs: { 'data-adm': 'reload' } });

/* ---------- learners: a table on a wide screen, a card per learner on a phone ---------- */
const FACTS = ['פעילות אחרונה', 'פרקים', 'ידעה / ענתה', 'פרק אחרון'];
const isYes = v => String(v).trim() === 'כן';
function percent(u){
  return u['אחוז ידיעה'] ? String(u['אחוז ידיעה']).replace(/^0\.(\d\d)\d*$/, '$1%') : '';
}
/* one learner, as markup pieces that the table row and the card share. The buttons carry her name and code as they
   are in the sheet (button() escapes them once), because they go back to the server */
function learnerParts(u){
  const on = String(u['פעילה']).trim() !== 'לא';
  const admin = isYes(u['מנהלת']);
  const name = String(u['שם']), code = String(u['קוד כניסה'] ?? ''), pct = percent(u);
  const action = on ? 'חסימה' : 'הפעלה';
  const act = (kind, label) => button(label, { kind: 'tint', sm: true, attrs: { 'data-adm': kind, 'data-code': code, 'data-name': name, 'data-on': on ? 1 : 0, 'aria-label': `${label}: ${name}` } });
  const tags = (admin ? tag('מנהלת', 'ink') : '') + (on ? '' : tag('חסומה', 'u')) + (isShort(code) ? tag('קוד קצר', 'mid') : '');
  return {
    on,
    who: `<b>${esc(name)}</b> ${tags}<div class="muted num adm-code" dir="ltr" title="${esc(code)}">${esc(code)}</div>`,
    facts: [
      `${u['פעילות אחרונה'] ? esc(u['פעילות אחרונה']) : tag('עוד לא נכנסה', 'dash')}${u['מכשיר'] ? `<div class="muted">${esc(u['מכשיר'])}</div>` : ''}`,
      esc(u['פרקים שלמדתי'] || 0),
      `${esc(u['ידעתי'] || 0)} / ${esc(u['שאלות שענתה'] || 0)}${pct ? ` <span class="muted">(${esc(pct)})</span>` : ''}`,
      esc(u['פרק אחרון'] || ''),
    ],
    toggle: admin ? '' : `<div class="acts">${act('toggle', action)}${act('recode', 'קוד חדש')}</div>`,
  };
}
function learnerRow(p){
  const [last, chapters, known, lastChapter] = p.facts;
  return `<tr class="${p.on ? '' : 'off'}"><td class="adm-who">${p.who}</td><td class="num">${last}</td><td class="num">${chapters}</td><td class="num">${known}</td><td>${lastChapter}</td><td>${p.toggle}</td></tr>`;
}
function learnerCard(p){
  const facts = p.facts.map((f, i) => f ? `<dt class="muted">${FACTS[i]}</dt><dd class="num">${f}</dd>` : '').join('');
  return `<li class="card adm-card${p.on ? '' : ' off'}"><div class="adm-who">${p.who}</div><dl class="adm-facts">${facts}</dl>${p.toggle}</li>`;
}
function learnersSection(users){
  const parts = users.filter(u => u['שם'] && !/^לדוגמה/.test(u['שם'])).map(learnerParts);
  const list = parts.length
    ? `<ul class="adm-cards" aria-labelledby="a1">${parts.map(learnerCard).join('')}</ul>
    <div class="card adm-table"><div class="tbl"><table aria-labelledby="a1"><thead><tr><th scope="col">לומדת וקוד</th>${FACTS.map(f => `<th scope="col">${f}</th>`).join('')}<th scope="col"><span class="vh">חסימה, הפעלה וקוד חדש</span></th></tr></thead><tbody>${parts.map(learnerRow).join('')}</tbody></table></div></div>`
    : message({ text: 'עוד אין לומדות.', kind: 'info' });
  return `<section class="set" aria-labelledby="a1"><div class="adm-h"><h2 id="a1" class="num">הלומדות (${nf.format(parts.length)})</h2>${reloadBtn('רענון', 'ghost')}</div>
    ${list}
  </section>`;
}
function addSection(){
  return `<section class="set" aria-labelledby="a4"><h2 id="a4">הוספת לומדת</h2>
    <div class="card"><form id="addUser" class="adm-add">
      <div>${field({ id: 'nuName', name: 'name', label: 'שם', attrs: { required: true, autocomplete: 'off' } })}</div>
      <div>${field({ id: 'nuCode', name: 'code', label: 'קוד כניסה', value: newCode(), attrs: { dir: 'ltr', required: true, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' } })}</div>
      ${button('הוספה', { attrs: { type: 'submit' } })}</form>
    <p class="muted">אחרי ההוספה שולחים לה את כתובת האפליקציה ואת הקוד. פירוט לפי פרקים יש בגיליון, בלשונית "לפי פרקים".</p></div>
  </section>`;
}

/* ---------- content updates and recent sign-ins ---------- */
function requestItem(r){
  return `<li><span class="num">${esc(r['זמן'])}</span> · <b>${esc(r['מצב'])}</b>${r['גרסה'] ? ` · גרסה <span class="num" dir="ltr">${esc(r['גרסה'])}</span>` : ''}${r['מה לעדכן'] ? `<div>${esc(r['מה לעדכן'])}</div>` : ''}${r['הערה'] ? `<div class="muted">${esc(r['הערה'])}</div>` : ''}</li>`;
}
function versionItem(v){
  return `<li><b class="num">${esc(v['תאריך'])}</b> <span class="muted num" dir="ltr">${esc(v['גרסה'])}</span>${v['מה חדש'] ? `<div>${esc(v['מה חדש'])}</div>` : ''}</li>`;
}
function logItem(l){
  return `<li><span class="num">${esc(l['זמן'])}</span> · ${esc(l['שם'])} · ${esc(l['פעולה'])}${l['מכשיר'] ? ` <span class="muted">(${esc(l['מכשיר'])})</span>` : ''}</li>`;
}
function updatesSection(D){
  const requests = (D.requests || []).map(requestItem).join('');
  const versions = (D.versions || []).slice(0, 5).map(versionItem).join('');
  return `<section class="set" aria-labelledby="a2"><h2 id="a2">עדכוני תוכן</h2>
    ${D.syncErr ? message({ kind: 'err', text: `השרת לא הצליח לקרוא את תיקיית העדכונים: ${D.syncErr}` }) : ''}
    <div class="card"><p>במכשיר הזה: גרסה מתאריך <b class="num">${esc(B.date || '')}</b> <span class="muted num" dir="ltr">${esc(B.version || '')}</span></p>
    <h3>בקשה להכנת קובץ עדכון</h3>
    <p class="muted">הקובץ נבנה מכל מה שיש עכשיו בתיקיית הספר בפרויקט, כולל כל התיקונים. כשהוא מוכן, כל הלומדות מקבלות באפליקציה הודעה "יש עדכון".</p>
    <form id="reqForm">${field({ id: 'reqNotes', name: 'notes', label: 'מה חדש בעדכון', area: true, attrs: { placeholder: 'יוצג ללומדות. לא חובה.' } })}${button('הכנת קובץ עדכון', { attrs: { type: 'submit' } })}</form>
    ${requests ? `<h3>בקשות אחרונות</h3><ul class="adm-list">${requests}</ul>` : ''}
    ${versions ? `<h3>גרסאות שפורסמו</h3><ul class="adm-list">${versions}</ul>` : ''}</div>
  </section>`;
}
function logSection(D){
  const log = (D.log || []).slice(0, 40).map(logItem).join('');
  return `<section class="set" aria-labelledby="a3"><h2 id="a3">כניסות אחרונות</h2><div class="card"><ul class="adm-list">${log || '<li>אין עדיין.</li>'}</ul></div></section>`;
}

function adminView(){
  if (!isAdmin()) return page(message({ text: 'המסך הזה פתוח רק למנהלת.', kind: 'info' }));
  if (!adminData) { loadAdmin(); return page(message({ text: 'טוענת את הנתונים מהגיליון…', kind: 'wait' })); }
  if (adminData.error) {
    const why = adminData.error === 'net' ? 'אין חיבור לאינטרנט. מסך הניהול צריך אינטרנט.' : 'לא הצלחתי לטעון את הנתונים.';
    return page(message({ kind: 'err', text: why, action: reloadBtn('לנסות שוב', 'tint') }));
  }
  return page(`${adminMsg ? message(adminMsg) : ''}
  ${learnersSection(adminData.users || [])}
  ${addSection()}
  ${updatesSection(adminData)}
  ${logSection(adminData)}`);
}

/* ---------- actions ---------- */
function toggleLearner(t){
  const { name, code } = t.dataset, wasOn = t.dataset.on === '1';
  t.disabled = true;
  api({ action: 'admin_user', code: user.code, user: { name, code, orig: code, active: !wasOn } })
    .then(r => reloadAdmin(r.ok ? done(wasOn ? `${name} נחסמה.` : `${name} הופעלה.`) : failed('השינוי לא נשמר.')))
    .catch(() => { t.disabled = false; });
}
/* a new code for a learner: the old one stops working at once, so the button asks twice */
function recodeLearner(t){
  const { name, code } = t.dataset;
  if (t.dataset.sure !== '1') {
    const sure = 'כן, להחליף את הקוד';
    t.dataset.sure = '1'; t.querySelector('span').textContent = sure; t.setAttribute('aria-label', `${sure}: ${name}`);
    t.classList.replace('tint', 'danger');
    return;
  }
  const fresh = newCode();
  t.disabled = true;
  api({ action: 'admin_user', code: user.code, user: { name, code: fresh, orig: code, active: t.dataset.on === '1' } })
    .then(r => reloadAdmin(r.ok ? done('הקוד הקודם הפסיק לעבוד, וההתקדמות שלה נשמרה. צריך לשלוח לה את הקוד החדש.', `הקוד החדש של ${name}`, fresh) : failed('הקוד לא הוחלף.')))
    .catch(() => { t.disabled = false; });
}
function adminClick(t){
  if (t.dataset.adm === 'reload') { reloadAdmin(); return true; }
  if (t.dataset.adm === 'toggle') { toggleLearner(t); return true; }
  if (t.dataset.adm === 'recode') { recodeLearner(t); return true; }
  return false;
}
/* send a form to the server; the button is off while waiting, and comes back if the request fails */
function send(form, body, result){
  const b = form.querySelector('button');
  b.disabled = true;
  api(body).then(r => reloadAdmin(result(r))).catch(() => { b.disabled = false; });
}
function adminSubmit(e){
  const form = e.target;
  if (form.id === 'addUser') {
    e.preventDefault();
    const name = document.getElementById('nuName').value.trim(), code = document.getElementById('nuCode').value.trim();
    send(form, { action: 'admin_user', code: user.code, user: { name, code } }, r =>
      r.ok ? done('הקוד שלה:', `${name} נוספה`, code) : failed(r.error === 'code-taken' ? 'הקוד הזה כבר תפוס. בחרי קוד אחר.' : r.error === 'code-short' ? 'הקוד קצר מדי. צריך לפחות 10 תווים, כדי שאי אפשר יהיה לנחש אותו.' : 'ההוספה לא הצליחה. צריך שם, וקוד בלי רווחים.'));
  }
  if (form.id === 'reqForm') {
    e.preventDefault();
    send(form, { action: 'admin_request', code: user.code, notes: document.getElementById('reqNotes').value.trim() }, r =>
      r.ok ? done('הבקשה נרשמה. הקובץ ייבנה בבדיקה הקרובה, ותופיע כאן הודעה כשהוא מוכן.') : failed('הבקשה לא נשמרה.'));
  }
}

registerScreen('admin', { view: adminView, click: adminClick, submit: adminSubmit });
