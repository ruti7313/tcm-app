/* Admin screen (only for users marked מנהלת = כן in the sheet): learners, content updates, recent sign-ins. */
import { B, user, isAdmin, parse, render, registerScreen } from './core.js';
import { api } from './sync.js';
import { esc, nf, CHEV, syncNotice } from './ui.js';

let adminData = null;   // the server's overview, or { error }
let adminBusy = false;
let adminMsg = '';      // the result of the last action, shown above the sections

function loadAdmin(){
  if (adminBusy) return;
  adminBusy = true;
  api({ action: 'admin_overview', code: user.code })
    .then(r => { adminData = r.ok ? r : { error: r.error }; })
    .catch(() => { adminData = { error: 'net' }; })
    .finally(() => { adminBusy = false; if (parse().view === 'admin') render(true); });
}
function reloadAdmin(msg){
  adminMsg = msg;
  adminData = null;
  render(true);
}
/* a sign-in code that cannot be guessed: 8 random characters, without the ones that are easy to confuse (0/o, 1/l/i) */
const CODE_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789', MIN_CODE = 10;
function newCode(){
  const picks = crypto.getRandomValues(new Uint8Array(8));
  return 'tcm-' + [...picks].map(n => CODE_CHARS[n % CODE_CHARS.length]).join('');
}
const isShort = code => String(code || '').trim().length < MIN_CODE;

/* ---------- the page frame ---------- */
const HEAD = `<header class="bar"><div class="bar-in"><a class="back" href="#home">${CHEV}<span>כל הפרקים</span></a><span class="bar-t">ניהול</span><span class="bar-sp"></span></div></header>`;
function page(body, cls = ''){
  return HEAD + syncNotice() + `<main id="main" class="wrap${cls}" tabindex="-1">${body}</main>`;
}
function notice(text, more = ''){
  return page(`<h1 class="large">ניהול</h1><p class="card set" aria-live="polite">${text}${more}</p>`);
}

/* ---------- learners: a table on a wide screen, a card per learner on a phone ---------- */
const FACTS = ['פעילות אחרונה', 'פרקים', 'ידעה / ענתה', 'פרק אחרון'];
const isYes = v => String(v).trim() === 'כן';
function percent(u){
  return u['אחוז ידיעה'] ? String(u['אחוז ידיעה']).replace(/^0\.(\d\d)\d*$/, '$1%') : '';
}
/* one learner, as escaped pieces that the table row and the card share */
function learnerParts(u){
  const on = String(u['פעילה']).trim() !== 'לא';
  const admin = isYes(u['מנהלת']);
  const name = esc(u['שם']), code = esc(u['קוד כניסה']), pct = percent(u);
  const action = on ? 'חסימה' : 'הפעלה', short = isShort(u['קוד כניסה']);
  const data = `data-code="${code}" data-name="${name}" data-on="${on ? 1 : 0}"`;
  return {
    on,
    who: `<b>${name}</b>${admin ? ' <span class="tag">מנהלת</span>' : ''}${short ? ' <span class="tag">קוד קצר</span>' : ''}<div class="muted num adm-code" dir="ltr" title="${code}">${code}</div>`,
    facts: [
      `${esc(u['פעילות אחרונה'] || '—')}${u['מכשיר'] ? `<div class="muted">${esc(u['מכשיר'])}</div>` : ''}`,
      esc(u['פרקים שלמדתי'] || 0),
      `${esc(u['ידעתי'] || 0)} / ${esc(u['שאלות שענתה'] || 0)}${pct ? ` <span class="muted">(${esc(pct)})</span>` : ''}`,
      esc(u['פרק אחרון'] || ''),
    ],
    toggle: admin ? '' : `<div class="acts"><button class="btn tint" data-adm="toggle" ${data} aria-label="${action}: ${name}">${action}</button><button class="btn tint" data-adm="recode" ${data} aria-label="קוד חדש: ${name}">קוד חדש</button></div>`,
  };
}
function learnerRow(p){
  const [last, chapters, known, lastChapter] = p.facts;
  return `<tr class="${p.on ? '' : 'off'}"><td>${p.who}</td><td class="num">${last}</td><td class="num">${chapters}</td><td class="num">${known}</td><td>${lastChapter}</td><td>${p.toggle}</td></tr>`;
}
function learnerCard(p){
  const facts = p.facts.map((f, i) => f ? `<dt>${FACTS[i]}</dt><dd class="num">${f}</dd>` : '').join('');
  return `<li class="adm-card${p.on ? '' : ' off'}"><div class="adm-card-h"><div class="adm-who">${p.who}</div>${p.toggle}</div><dl class="adm-facts">${facts}</dl></li>`;
}
function learnersSection(users){
  const parts = users.filter(u => u['שם'] && !/^לדוגמה/.test(u['שם'])).map(learnerParts);
  const list = parts.length
    ? `<ul class="adm-cards">${parts.map(learnerCard).join('')}</ul>
    <div class="tbl"><table><thead><tr><th scope="col">לומדת וקוד</th>${FACTS.map(f => `<th scope="col">${f}</th>`).join('')}<th scope="col" aria-label="חסימה והפעלה"></th></tr></thead><tbody>${parts.map(learnerRow).join('')}</tbody></table></div>`
    : '<p>עוד אין לומדות.</p>';
  return `<section class="card set" aria-labelledby="a1"><div class="adm-h"><h2 id="a1">הלומדות (${nf.format(parts.length)})</h2><button class="btn tint" data-adm="reload">רענון</button></div>
    ${list}
    <h3>הוספת לומדת</h3>
    <form id="addUser" class="adm-add"><input class="inp" id="nuName" name="name" placeholder="שם" aria-label="שם" autocomplete="off" required><input class="inp" id="nuCode" name="code" dir="ltr" value="${newCode()}" required aria-label="קוד כניסה" autocomplete="off" autocapitalize="none" spellcheck="false"><button class="btn fill" type="submit">הוספה</button></form>
    <p class="muted">אחרי ההוספה שולחים לה את כתובת האפליקציה ואת הקוד. פירוט לפי פרקים יש בגיליון, בלשונית "לפי פרקים".</p>
  </section>`;
}

/* ---------- content updates and recent sign-ins ---------- */
function requestItem(r){
  return `<li><span class="num">${esc(r['זמן'])}</span> · <b>${esc(r['מצב'])}</b>${r['גרסה'] ? ` · גרסה ${esc(r['גרסה'])}` : ''}${r['מה לעדכן'] ? `<div>${esc(r['מה לעדכן'])}</div>` : ''}${r['הערה'] ? `<div class="muted">${esc(r['הערה'])}</div>` : ''}</li>`;
}
function versionItem(v){
  return `<li><b class="num">${esc(v['תאריך'])}</b> <span class="muted num" dir="ltr">${esc(v['גרסה'])}</span>${v['מה חדש'] ? ` · ${esc(v['מה חדש'])}` : ''}</li>`;
}
function logItem(l){
  return `<li><span class="num">${esc(l['זמן'])}</span> · ${esc(l['שם'])} · ${esc(l['פעולה'])}${l['מכשיר'] ? ` <span class="muted">(${esc(l['מכשיר'])})</span>` : ''}</li>`;
}
function updatesSection(D){
  const requests = (D.requests || []).map(requestItem).join('');
  const versions = (D.versions || []).slice(0, 5).map(versionItem).join('');
  return `<section class="card set" aria-labelledby="a2"><h2 id="a2">עדכוני תוכן</h2>
    ${D.syncErr ? `<p class="banner" role="status">השרת לא הצליח לקרוא את תיקיית העדכונים: ${esc(D.syncErr)}</p>` : ''}
    <p>במכשיר הזה: גרסה מתאריך <b>${esc(B.date || '')}</b> <span class="muted num" dir="ltr">${esc(B.version || '')}</span></p>
    <h3 id="a2r">בקשה להכנת קובץ עדכון</h3>
    <p class="muted">הקובץ נבנה מכל מה שיש עכשיו בתיקיית הספר בפרויקט, כולל כל התיקונים. כשהוא מוכן, כל הלומדות מקבלות באפליקציה הודעה "יש עדכון".</p>
    <form id="reqForm"><textarea class="inp ta" id="reqNotes" name="notes" aria-labelledby="a2r" placeholder="מה חדש בעדכון (יוצג ללומדות). לא חובה."></textarea><button class="btn fill" type="submit">הכנת קובץ עדכון</button></form>
    ${requests ? `<h3>בקשות אחרונות</h3><ul class="adm-list">${requests}</ul>` : ''}
    ${versions ? `<h3>גרסאות שפורסמו</h3><ul class="adm-list">${versions}</ul>` : ''}
  </section>`;
}
function logSection(D){
  const log = (D.log || []).slice(0, 40).map(logItem).join('');
  return `<section class="card set" aria-labelledby="a3"><h2 id="a3">כניסות אחרונות</h2><ul class="adm-list">${log || '<li>אין עדיין.</li>'}</ul></section>`;
}

function adminView(){
  if (!isAdmin()) return page(`<p class="card set">המסך הזה פתוח רק למנהלת.</p>`);
  if (!adminData) { loadAdmin(); return notice('טוענת את הנתונים מהגיליון…'); }
  if (adminData.error) {
    const why = adminData.error === 'net' ? 'אין חיבור לאינטרנט. מסך הניהול צריך אינטרנט.' : 'לא הצלחתי לטעון את הנתונים.';
    return notice(why, ` <button class="btn tint" data-adm="reload">לנסות שוב</button>`);
  }
  return page(`<h1 class="large">ניהול</h1>
  ${adminMsg ? `<p class="banner ok" role="status">${esc(adminMsg)}</p>` : ''}
  ${learnersSection(adminData.users || [])}
  ${updatesSection(adminData)}
  ${logSection(adminData)}`, ' adm');
}

/* ---------- actions ---------- */
function toggleLearner(t){
  const { name, code } = t.dataset, wasOn = t.dataset.on === '1';
  t.disabled = true;
  api({ action: 'admin_user', code: user.code, user: { name, code, orig: code, active: !wasOn } })
    .then(r => reloadAdmin(r.ok ? (wasOn ? `${name} נחסמה.` : `${name} הופעלה.`) : 'השינוי לא נשמר.'))
    .catch(() => { t.disabled = false; });
}
/* a new code for a learner: the old one stops working at once, so the button asks twice */
function recodeLearner(t){
  const { name, code } = t.dataset;
  if (t.dataset.sure !== '1') { t.dataset.sure = '1'; t.textContent = 'כן, להחליף את הקוד'; return; }
  const fresh = newCode();
  t.disabled = true;
  api({ action: 'admin_user', code: user.code, user: { name, code: fresh, orig: code, active: t.dataset.on === '1' } })
    .then(r => reloadAdmin(r.ok ? `הקוד החדש של ${name}: ${fresh}. הקוד הקודם הפסיק לעבוד, וההתקדמות שלה נשמרה. צריך לשלוח לה את הקוד החדש.` : 'הקוד לא הוחלף.'))
    .catch(() => { t.disabled = false; });
}
function adminClick(t){
  if (t.dataset.adm === 'reload') { reloadAdmin(''); return true; }
  if (t.dataset.adm === 'toggle') { toggleLearner(t); return true; }
  if (t.dataset.adm === 'recode') { recodeLearner(t); return true; }
  return false;
}
/* send a form to the server; the button is off while waiting, and comes back if the request fails */
function send(form, body, message){
  const b = form.querySelector('button');
  b.disabled = true;
  api(body).then(r => reloadAdmin(message(r))).catch(() => { b.disabled = false; });
}
function adminSubmit(e){
  const form = e.target;
  if (form.id === 'addUser') {
    e.preventDefault();
    const name = document.getElementById('nuName').value.trim(), code = document.getElementById('nuCode').value.trim();
    send(form, { action: 'admin_user', code: user.code, user: { name, code } }, r =>
      r.ok ? `${name} נוספה. הקוד שלה: ${code}` : r.error === 'code-taken' ? 'הקוד הזה כבר תפוס. בחרי קוד אחר.' : r.error === 'code-short' ? 'הקוד קצר מדי. צריך לפחות 10 תווים, כדי שאי אפשר יהיה לנחש אותו.' : 'ההוספה לא הצליחה. צריך שם, וקוד בלי רווחים.');
  }
  if (form.id === 'reqForm') {
    e.preventDefault();
    send(form, { action: 'admin_request', code: user.code, notes: document.getElementById('reqNotes').value.trim() }, r =>
      r.ok ? 'הבקשה נרשמה. הקובץ ייבנה בבדיקה הקרובה, ותופיע כאן הודעה כשהוא מוכן.' : 'הבקשה לא נשמרה.');
  }
}

registerScreen('admin', { view: adminView, click: adminClick, submit: adminSubmit });
