/* Admin screen (only for users marked מנהלת = כן in the sheet): learners, content updates, recent sign-ins. */
import { B, user, isAdmin, parse, render, registerScreen } from './core.js';
import { api } from './sync.js';
import { esc, nf, CHEV } from './ui.js';

let adminData = null, adminBusy = false, adminMsg = '';
function loadAdmin(){
  if (adminBusy) return; adminBusy = true;
  api({ action: 'admin_overview', code: user.code }).then(r => { adminData = r.ok ? r : { error: r.error }; }).catch(() => { adminData = { error: 'net' }; }).finally(() => { adminBusy = false; if (parse().view === 'admin') render(true); });
}
function newCode(){ return 'tcm-' + String(Math.floor(1000 + Math.random() * 9000)); }
function adminView(){
  const head = `<header class="bar"><div class="bar-in"><a class="back" href="#home">${CHEV}<span>כל הפרקים</span></a><span class="bar-t">ניהול</span><span class="bar-sp"></span></div></header>`;
  if (!isAdmin()) return head + `<main id="main" class="wrap" tabindex="-1"><p class="card set">המסך הזה פתוח רק למנהלת.</p></main>`;
  if (!adminData) { loadAdmin(); return head + `<main id="main" class="wrap" tabindex="-1"><h1 class="large">ניהול</h1><p class="card set" aria-live="polite">טוענת את הנתונים מהגיליון…</p></main>`; }
  if (adminData.error) return head + `<main id="main" class="wrap" tabindex="-1"><h1 class="large">ניהול</h1><p class="card set">${adminData.error === 'net' ? 'אין חיבור לאינטרנט. מסך הניהול צריך אינטרנט.' : 'לא הצלחתי לטעון את הנתונים.'} <button class="btn tint sm" data-adm="reload">לנסות שוב</button></p></main>`;
  const D = adminData, learners = D.users.filter(u => u['שם'] && !/^לדוגמה/.test(u['שם']));
  const pct = u => u['אחוז ידיעה'] ? String(u['אחוז ידיעה']).replace(/^0\.(\d\d)\d*$/, '$1%') : '';
  const users = learners.map(u => { const on = String(u['פעילה']).trim() !== 'לא'; return `<tr class="${on ? '' : 'off'}">
    <td><b>${esc(u['שם'])}</b>${String(u['מנהלת']).trim() === 'כן' ? ' <span class="tag">מנהלת</span>' : ''}<div class="muted num" dir="ltr">${esc(u['קוד כניסה'])}</div></td>
    <td class="num">${esc(u['פעילות אחרונה'] || '—')}<div class="muted">${esc(u['מכשיר'] || '')}</div></td>
    <td class="num">${esc(u['פרקים שלמדתי'] || 0)}</td>
    <td class="num">${esc(u['ידעתי'] || 0)} / ${esc(u['שאלות שענתה'] || 0)}${pct(u) ? ` <span class="muted">(${esc(pct(u))})</span>` : ''}</td>
    <td>${esc(u['פרק אחרון'] || '')}</td>
    <td>${String(u['מנהלת']).trim() === 'כן' ? '' : `<button class="btn tint sm" data-adm="toggle" data-code="${esc(u['קוד כניסה'])}" data-name="${esc(u['שם'])}" data-on="${on ? 1 : 0}">${on ? 'חסימה' : 'הפעלה'}</button>`}</td></tr>`; }).join('');
  const reqs = (D.requests || []).map(r => `<li><span class="num">${esc(r['זמן'])}</span> · <b>${esc(r['מצב'])}</b>${r['גרסה'] ? ` · גרסה ${esc(r['גרסה'])}` : ''}${r['מה לעדכן'] ? `<div>${esc(r['מה לעדכן'])}</div>` : ''}${r['הערה'] ? `<div class="muted">${esc(r['הערה'])}</div>` : ''}</li>`).join('');
  const vers = (D.versions || []).slice(0, 5).map(v => `<li><b class="num">${esc(v['תאריך'])}</b> <span class="muted num" dir="ltr">${esc(v['גרסה'])}</span>${v['מה חדש'] ? ` · ${esc(v['מה חדש'])}` : ''}</li>`).join('');
  const log = (D.log || []).slice(0, 40).map(l => `<li><span class="num">${esc(l['זמן'])}</span> · ${esc(l['שם'])} · ${esc(l['פעולה'])}${l['מכשיר'] ? ` <span class="muted">(${esc(l['מכשיר'])})</span>` : ''}</li>`).join('');
  return head + `<main id="main" class="wrap adm" tabindex="-1"><h1 class="large">ניהול</h1>
  ${adminMsg ? `<p class="banner ok" role="status">${esc(adminMsg)}</p>` : ''}
  <section class="card set" aria-labelledby="a1"><div class="adm-h"><h2 id="a1">הלומדות (${nf.format(learners.length)})</h2><button class="btn tint sm" data-adm="reload">רענון</button></div>
    <div class="tbl"><table><thead><tr><th>לומדת וקוד</th><th>פעילות אחרונה</th><th>פרקים</th><th>ידעה / ענתה</th><th>פרק אחרון</th><th></th></tr></thead><tbody>${users || '<tr><td colspan="6">עוד אין לומדות.</td></tr>'}</tbody></table></div>
    <h3>הוספת לומדת</h3>
    <form id="addUser" class="adm-add"><input class="inp" id="nuName" placeholder="שם" required><input class="inp" id="nuCode" dir="ltr" value="${newCode()}" required aria-label="קוד כניסה"><button class="btn fill" type="submit">הוספה</button></form>
    <p class="muted">אחרי ההוספה שולחים לה את כתובת האפליקציה ואת הקוד. פירוט לפי פרקים יש בגיליון, בלשונית "לפי פרקים".</p>
  </section>
  <section class="card set" aria-labelledby="a2"><h2 id="a2">עדכוני תוכן</h2>
    <p>במכשיר הזה: גרסה מתאריך <b>${esc(B.date || '')}</b> <span class="muted num" dir="ltr">${esc(B.version || '')}</span></p>
    <h3>בקשה להכנת קובץ עדכון</h3>
    <p class="muted">הקובץ נבנה מכל מה שיש עכשיו בתיקיית הספר בפרויקט, כולל כל התיקונים. כשהוא מוכן, כל הלומדות מקבלות באפליקציה הודעה "יש עדכון".</p>
    <form id="reqForm"><textarea class="inp ta" id="reqNotes" placeholder="מה חדש בעדכון (יוצג ללומדות). לא חובה."></textarea><button class="btn fill" type="submit">הכנת קובץ עדכון</button></form>
    ${reqs ? `<h3>בקשות אחרונות</h3><ul class="adm-list">${reqs}</ul>` : ''}
    ${vers ? `<h3>גרסאות שפורסמו</h3><ul class="adm-list">${vers}</ul>` : ''}
  </section>
  <section class="card set" aria-labelledby="a3"><h2 id="a3">כניסות אחרונות</h2><ul class="adm-list">${log || '<li>אין עדיין.</li>'}</ul></section>
  </main>`;
}
function adminClick(t){
  if (t.dataset.adm === 'reload') { adminData = null; adminMsg = ''; render(true); return true; }
  if (t.dataset.adm === 'toggle') {
    t.disabled = true;
    api({ action: 'admin_user', code: user.code, user: { name: t.dataset.name, code: t.dataset.code, orig: t.dataset.code, active: t.dataset.on !== '1' } })
      .then(r => { adminMsg = r.ok ? (t.dataset.on === '1' ? `${t.dataset.name} נחסמה.` : `${t.dataset.name} הופעלה.`) : 'השינוי לא נשמר.'; adminData = null; render(true); }).catch(() => { t.disabled = false; });
    return true;
  }
  return false;
}
function adminSubmit(e){
  if (e.target.id === 'addUser') {
    e.preventDefault(); const b = e.target.querySelector('button'); b.disabled = true;
    const name = document.getElementById('nuName').value.trim(), code = document.getElementById('nuCode').value.trim();
    api({ action: 'admin_user', code: user.code, user: { name, code } }).then(r => {
      adminMsg = r.ok ? `${name} נוספה. הקוד שלה: ${code}` : r.error === 'code-taken' ? 'הקוד הזה כבר תפוס. בחרי קוד אחר.' : 'ההוספה לא הצליחה. צריך שם, וקוד בלי רווחים.';
      adminData = null; render(true);
    }).catch(() => { b.disabled = false; });
  }
  if (e.target.id === 'reqForm') {
    e.preventDefault(); const b = e.target.querySelector('button'); b.disabled = true;
    api({ action: 'admin_request', code: user.code, notes: document.getElementById('reqNotes').value.trim() }).then(r => {
      adminMsg = r.ok ? 'הבקשה נרשמה. הקובץ ייבנה בבדיקה הקרובה, ותופיע כאן הודעה כשהוא מוכן.' : 'הבקשה לא נשמרה.';
      adminData = null; render(true);
    }).catch(() => { b.disabled = false; });
  }
}

registerScreen('admin', { view: () => adminView(), click: t => adminClick(t), submit: adminSubmit });
