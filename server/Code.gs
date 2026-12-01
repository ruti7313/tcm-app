/**
 * שרת קטן לאפליקציית הלימוד, יושב בתוך גיליון גוגל.
 * גיליונות:
 *   משתמשות – כאן רותי מוסיפה לומדות: שם, קוד כניסה, פעילה (כן/לא). שאר העמודות מתמלאות לבד.
 *   לפי פרקים – אחוז "ידעתי" של כל לומדת בכל פרק (מתמלא לבד).
 *   כניסות – יומן: מי נכנסה, מתי, מאיזה מכשיר.
 *   _נתונים – ההתקדמות המלאה של כל לומדת (לסנכרון בין מכשירים). לא לגעת.
 *
 * כלל אבטחה: כל טקסט שמגיע מהאפליקציה נכתב לגיליון כטקסט פשוט (עם גרש בתחילתו), ולעולם לא כנוסחה.
 * מי שמוסיף כתיבה חדשה לגיליון משתמש ב-text_() או ב-num_().
 */
var USERS = 'משתמשות', CHAPTERS = 'לפי פרקים', LOG = 'כניסות', DATA = '_נתונים', REQ = 'בקשות עדכון', VER = 'גרסאות';
var RHEAD = ['זמן', 'מה לעדכן', 'מצב', 'גרסה', 'הערה'];
var VHEAD = ['גרסה', 'תאריך', 'מה חדש', 'קבצים', 'גודל'];
var EDITS = 'תיקונים', EHEAD = ['זמן', 'פרק', 'סוג', 'מזהה', 'שדה', 'נוסח קודם', 'נוסח חדש', 'מי'];
var UHEAD = ['שם', 'קוד כניסה', 'פעילה', 'כניסה אחרונה', 'פעילות אחרונה', 'פרקים שלמדתי', 'שאלות שענתה', 'ידעתי', 'לא ידעתי', 'אחוז ידיעה', 'פרק אחרון', 'מכשיר', 'מנהלת'];
var LHEAD = ['זמן', 'שם', 'פעולה', 'מכשיר'];
var SAMPLE = 'לדוגמה';                 // שורה שמתחילה כך היא הדגמה בלבד ואי אפשר להיכנס איתה
var MIN_CODE = 10;                     // קוד חדש קצר מזה נדחה: קוד כמו tcm-1234 קל לנחש
var MAX_PROGRESS = 2000000;            // תווים. התקדמות אמיתית של ספר שלם קטנה בהרבה

function setup() {
  var u = sheet_(USERS, UHEAD);
  if (u.getLastRow() < 2) u.appendRow(['לדוגמה: דנה', 'dana-1234', 'לא']);
  u.setFrozenRows(1); u.setRightToLeft(true);
  sheet_(CHAPTERS, ['שם']).setRightToLeft(true);
  sheet_(LOG, LHEAD).setRightToLeft(true);
  var d = sheet_(DATA, ['קוד', 'עודכן', 'נתונים']); d.hideSheet();
  sheet_(REQ, RHEAD).setRightToLeft(true);
  sheet_(VER, VHEAD).setRightToLeft(true);
  sheet_(EDITS, EHEAD).setRightToLeft(true);
  return 'ok';
}
function sheet_(name, head) {
  var ss = SpreadsheetApp.getActive(), s = ss.getSheetByName(name);
  if (!s) s = ss.insertSheet(name);
  if (s.getLastRow() === 0) { s.appendRow(head); s.getRange(1, 1, 1, head.length).setFontWeight('bold'); s.setFrozenRows(1); }
  else if (head.length > 1) {
    var h = s.getRange(1, 1, 1, Math.max(1, s.getLastColumn())).getValues()[0];
    head.forEach(function (x) { if (h.indexOf(x) < 0) { h.push(x); s.getRange(1, h.length).setValue(x).setFontWeight('bold'); } });
  }
  return s;
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doGet() { return out_({ ok: true, app: 'tcm' }); }

// ---------- writing to the sheet safely ----------
// A leading apostrophe makes Sheets keep the cell as plain text, so "=..." from the app can never become a formula.
function text_(v, max) { return "'" + String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').slice(0, max || 500); }
function num_(v) { var n = Number(v); return isFinite(n) ? n : 0; }

function doPost(e) {
  var req;
  try { req = JSON.parse(e.postData.contents || '{}'); } catch (err) { return out_({ ok: false, error: 'bad-request' }); }
  if (!req || typeof req !== 'object') return out_({ ok: false, error: 'bad-request' });
  if (req.action === 'chunk') return chunk_(req);   // big read-only downloads don't wait for the lock
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var user = findUser_(req.code);
    if (!user) { failed_(req); return out_({ ok: false, error: 'bad-code' }); }
    if (req.action === 'login') {
      log_(user.name, 'כניסה', req.device);
      setCells_(user.row, { 'כניסה אחרונה': new Date(), 'פעילות אחרונה': new Date(), 'מכשיר': text_(req.device, 60) });
      return out_({ ok: true, name: user.name, admin: user.admin, progress: loadData_(user.code), latest: pub_(latest_()), edits: edits_() });
    }
    if (req.action === 'save') {
      saveData_(user.code, req.progress);
      var s = req.summary || {}, k = num_(s.k), u = num_(s.u);
      setCells_(user.row, { 'פעילות אחרונה': new Date(), 'פרקים שלמדתי': num_(s.learned), 'שאלות שענתה': k + u, 'ידעתי': k, 'לא ידעתי': u,
        'אחוז ידיעה': (k || u) ? Math.round(100 * k / (k + u)) + '%' : '', 'פרק אחרון': text_(s.last, 40), 'מכשיר': text_(req.device, 60) });
      if (s.chapters && typeof s.chapters === 'object') chapters_(user.name, s.chapters);
      return out_({ ok: true });
    }
    if (req.action === 'version') return out_({ ok: true, latest: pub_(latest_()) });
    if (String(req.action).indexOf('admin_') === 0) {
      if (!user.admin) return out_({ ok: false, error: 'not-admin' });
      if (req.action === 'admin_overview') {
        var syncErr = '';
        try { CacheService.getScriptCache().remove('vsync'); syncVersions_(); } catch (err2) { syncErr = String(err2); }
        return out_({ ok: true, syncErr: syncErr, users: rows_(USERS, UHEAD), log: rows_(LOG, LHEAD, 150), requests: rows_(REQ, RHEAD, 30),
          versions: rows_(VER, VHEAD, 30).map(function (r) { delete r['קבצים']; return r; }) });
      }
      if (req.action === 'admin_user') return out_(adminUser_(req.user || {}));
      if (req.action === 'admin_edit') return out_(adminEdit_(req.edit || {}, user.name));
      if (req.action === 'admin_request') {
        sheet_(REQ, RHEAD).appendRow([new Date(), text_(req.notes, 2000), 'ממתינה', '', '']);
        log_(user.name, 'בקשת קובץ עדכון', req.device);
        return out_({ ok: true });
      }
    }
    return out_({ ok: false, error: 'bad-action' });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  } finally { try { lock.releaseLock(); } catch (x) {} }
}

function findUser_(code) {
  code = String(code || '').trim().toLowerCase();
  if (!code) return null;
  var s = sheet_(USERS, UHEAD), v = s.getDataRange().getValues(), h = v[0];
  var ci = h.indexOf('קוד כניסה'), ni = h.indexOf('שם'), ai = h.indexOf('פעילה'), mi = h.indexOf('מנהלת');
  for (var r = 1; r < v.length; r++) {
    if (String(v[r][ci]).trim().toLowerCase() === code) {
      var name = String(v[r][ni]).trim();
      if (name.indexOf(SAMPLE) === 0) return null;                      // the sample row is never a way in
      if (String(v[r][ai]).trim() === 'לא') return null;
      return { row: r + 1, name: name, code: code, admin: String(v[r][mi]).trim() === 'כן' };
    }
  }
  return null;
}
// A wrong code is written to the log, at most once a minute, so that guessing shows up in the admin screen.
function failed_(req) {
  try {
    var code = String(req.code || '').trim().toLowerCase(), known = sheet_(USERS, UHEAD).getDataRange().getValues();
    var ci = known[0].indexOf('קוד כניסה');
    for (var r = 1; r < known.length; r++) if (String(known[r][ci]).trim().toLowerCase() === code && code) return;   // a blocked learner still studying is not a guess
    var c = CacheService.getScriptCache(), n = Number(c.get('bad') || 0) + 1;
    c.put('bad', String(n), 600);
    if (!c.get('badlog')) { c.put('badlog', '1', 60); log_('—', 'קוד כניסה שגוי (' + n + ' ב-10 הדקות האחרונות)', req.device); }
  } catch (e) {}
}
// Writes several cells of one row. Neighbouring columns go in one write; columns the app does not own are never touched,
// so a column or a formula that was added to the sheet by hand stays as it is.
function setCells_(row, vals) {
  var s = sheet_(USERS, UHEAD), h = s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0], cols = [];
  for (var k in vals) { var c = h.indexOf(k); if (c >= 0 && vals[k] !== undefined) cols.push({ c: c, v: vals[k] }); }
  cols.sort(function (a, b) { return a.c - b.c; });
  for (var i = 0; i < cols.length;) {
    var j = i; while (j + 1 < cols.length && cols[j + 1].c === cols[j].c + 1) j++;
    s.getRange(row, cols[i].c + 1, 1, j - i + 1).setValues([cols.slice(i, j + 1).map(function (x) { return x.v; })]);
    i = j + 1;
  }
}
function log_(name, what, device) { sheet_(LOG, LHEAD).appendRow([new Date(), text_(name, 80), text_(what, 120), text_(device, 60)]); }

// chapter matrix: one row per learner, one column per chapter, value = known/answered
function chapters_(name, ch) {
  var s = sheet_(CHAPTERS, ['שם']), lastCol = Math.max(1, s.getLastColumn());
  var head = s.getRange(1, 1, 1, lastCol).getValues()[0];
  var keys = Object.keys(ch).filter(function (k) { return /^[a-z0-9]+(-\d+)?$/.test(k) && Array.isArray(ch[k]); }).slice(0, 200);
  keys.forEach(function (k) { if (head.indexOf('פרק ' + k) < 0) { head.push('פרק ' + k); } });
  if (head.length > lastCol) s.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
  var names = s.getLastRow() > 1 ? s.getRange(2, 1, s.getLastRow() - 1, 1).getValues().map(function (x) { return String(x[0]); }) : [];
  var r = names.indexOf(name); r = r < 0 ? s.getLastRow() + 1 : r + 2;
  var row = s.getRange(r, 1, 1, head.length).getValues()[0]; row[0] = text_(name, 80);
  keys.forEach(function (k) { var a = ch[k]; row[head.indexOf('פרק ' + k)] = text_(num_(a[0]) + '/' + num_(a[2]) + (a[3] ? ' ✓' : ''), 20); });
  for (var i = 1; i < row.length; i++) if (typeof row[i] === 'string' && row[i] !== '' && row[i].charAt(0) !== "'") row[i] = text_(row[i], 50000);   // cells read back come without the apostrophe
  s.getRange(r, 1, 1, head.length).setValues([row]);
}

// full progress JSON, split over cells (a cell holds up to 50,000 characters)
function loadData_(code) {
  var s = sheet_(DATA, ['קוד', 'עודכן', 'נתונים']), v = s.getDataRange().getValues();
  for (var r = 1; r < v.length; r++) if (String(v[r][0]) === code) { var j = v[r].slice(2).map(function (c) { return String(c).replace(/^~/, ''); }).join(''); try { return JSON.parse(j); } catch (e) { return null; } }
  return null;
}
function saveData_(code, progress) {
  if (!progress || typeof progress !== 'object') return;
  var j = JSON.stringify({ learned: progress.learned || {}, ans: progress.ans || {}, t: num_(progress.t) });
  if (j.length > MAX_PROGRESS) throw new Error('progress-too-big');
  var s = sheet_(DATA, ['קוד', 'עודכן', 'נתונים']), v = s.getDataRange().getValues(), parts = [];
  for (var i = 0; i < j.length; i += 45000) parts.push("'~" + j.substr(i, 45000));  // plain text: the apostrophe for Sheets, '~' so the cell never looks like a number
  var r = -1; for (var x = 1; x < v.length; x++) if (String(v[x][0]) === code) { r = x + 1; break; }
  if (r < 0) r = s.getLastRow() + 1;
  var row = [text_(code, 80), new Date()].concat(parts), width = Math.max(row.length, s.getLastColumn());
  while (row.length < width) row.push('');
  s.getRange(r, 1, 1, width).setValues([row]);
}

// ---------- admin & versions ----------
function rows_(name, head, last) {
  var s = sheet_(name, head), v = s.getDataRange().getValues(), h = v.shift(), tz = Session.getScriptTimeZone();
  if (last) v = v.slice(-last).reverse();
  return v.map(function (r) { var o = {}; h.forEach(function (k, i) { var x = r[i]; o[k] = x instanceof Date ? Utilities.formatDate(x, tz, 'dd.MM.yyyy HH:mm') : x; }); return o; });
}
function adminUser_(u) {
  var name = String(u.name || '').trim().slice(0, 80), code = String(u.code || '').trim().toLowerCase();
  var isNew = !u.orig, orig = String(u.orig || '').trim().toLowerCase();      // without orig this is a new learner, never a change to an existing one
  if (!name || !code || /\s/.test(code) || code.length > 40 || name.indexOf(SAMPLE) === 0) return { ok: false, error: 'bad-user' };
  var s = sheet_(USERS, UHEAD), v = s.getDataRange().getValues(), h = v[0], ci = h.indexOf('קוד כניסה');
  for (var r = 1; r < v.length; r++) {
    var c = String(v[r][ci]).trim().toLowerCase();
    if (c === code && (isNew || c !== orig)) return { ok: false, error: 'code-taken' };
  }
  for (var r2 = 1; !isNew && r2 < v.length; r2++) {
    if (String(v[r2][ci]).trim().toLowerCase() === orig) {
      if (code !== orig && code.length < MIN_CODE) return { ok: false, error: 'code-short' };
      setCells_(r2 + 1, { 'שם': text_(name, 80), 'קוד כניסה': text_(code, 40), 'פעילה': u.active === false ? 'לא' : 'כן' });
      if (code !== orig) renameData_(orig, code);
      return { ok: true, updated: true };
    }
  }
  if (!isNew) return { ok: false, error: 'no-such-user' };
  if (code.length < MIN_CODE) return { ok: false, error: 'code-short' };
  var row = h.map(function (k) { return k === 'שם' ? text_(name, 80) : k === 'קוד כניסה' ? text_(code, 40) : k === 'פעילה' ? 'כן' : ''; });
  s.appendRow(row);
  return { ok: true, added: true };
}
// when a learner gets a new code, her saved progress moves with her
function renameData_(from, to) {
  var s = sheet_(DATA, ['קוד', 'עודכן', 'נתונים']), v = s.getDataRange().getValues();
  for (var r = 1; r < v.length; r++) if (String(v[r][0]) === from) { s.getRange(r + 1, 1).setValue(text_(to, 80)); return; }
}

// גרסאות שמוכנות אוטומטית: קובץ tcm-version-*.json בתיקייה "_עדכוני תוכן" בדרייב.
// רק תיקייה וקבצים שבבעלות בעלת הגיליון נחשבים: תיקייה באותו שם שמישהו אחר שיתף לא תיקרא.
// אפשר לקבע את התיקייה: בהגדרות הסקריפט, מאפיין בשם UPD_FOLDER_ID עם מזהה התיקייה.
var UPD_FOLDER = '_עדכוני תוכן';
function me_() {
  var o = null;
  try { o = SpreadsheetApp.getActive().getOwner(); } catch (e) {}
  if (!o) { try { o = DriveApp.getFileById(SpreadsheetApp.getActive().getId()).getOwner(); } catch (e2) {} }
  return o ? String(o.getEmail() || '').toLowerCase() : '';
}
function mine_(item) { try { var o = item.getOwner(); return !!o && String(o.getEmail() || '').toLowerCase() === me_() && me_() !== ''; } catch (e) { return false; } }
function updFolder_() {
  var id = PropertiesService.getScriptProperties().getProperty('UPD_FOLDER_ID');
  if (id) { var f = DriveApp.getFolderById(id); return mine_(f) ? f : null; }
  var fs = DriveApp.getFoldersByName(UPD_FOLDER), others = 0;
  while (fs.hasNext()) { var x = fs.next(); if (mine_(x)) return x; others++; }
  if (others) throw new Error('נמצאה תיקייה בשם ' + UPD_FOLDER + ' שאינה בבעלות בעלת הגיליון. היא לא נקראת.');
  return null;
}
function syncVersions_() {
  var c = CacheService.getScriptCache();
  if (c.get('vsync')) return;
  c.put('vsync', '1', 60);
  var folder = updFolder_(); if (!folder) return;
  var it = folder.getFiles(), js = [];
  while (it.hasNext()) { var f = it.next(); if (/^tcm-version-.*\.json$/.test(f.getName()) && mine_(f)) js.push(f); }
  if (!js.length) return;
  var s = sheet_(VER, VHEAD), v = s.getDataRange().getValues(), h = v[0];
  var have = v.slice(1).map(function (r) { return String(r[h.indexOf('גרסה')]); });
  js.sort(function (a, b) { return a.getName() < b.getName() ? -1 : 1; }).forEach(function (f) {
    var j; try { j = JSON.parse(f.getBlob().getDataAsString()); } catch (e) { return; }
    if (!j || !/^[0-9.]{1,40}$/.test(String(j.version || '')) || have.indexOf(String(j.version)) >= 0) return;
    var files = (Array.isArray(j.files) ? j.files : []).map(String).filter(function (id) { return /^[A-Za-z0-9_-]{10,}$/.test(id); });
    var row = h.map(function (k) { return k === 'גרסה' ? text_(j.version, 40) : k === 'תאריך' ? text_(j.date, 20) : k === 'מה חדש' ? text_(j.notes, 2000) : k === 'קבצים' ? text_(files.join(','), 40000) : k === 'גודל' ? num_(j.size) || '' : ''; });
    s.appendRow(row); have.push(String(j.version));
    if (j.upto) markDone_(new Date(j.upto), String(j.version));
  });
}
function markDone_(upto, ver) {
  if (isNaN(upto.getTime())) return;
  var s = sheet_(REQ, RHEAD), v = s.getDataRange().getValues(), h = v[0];
  for (var r = 1; r < v.length; r++) {
    var t = v[r][h.indexOf('זמן')];
    if (String(v[r][h.indexOf('מצב')]) === 'ממתינה' && t instanceof Date && t <= upto) {
      s.getRange(r + 1, h.indexOf('מצב') + 1).setValue('הוכנה');
      s.getRange(r + 1, h.indexOf('גרסה') + 1).setValue(text_(ver, 40));
    }
  }
}
function latest_() {
  try { syncVersions_(); } catch (e) { PropertiesService.getScriptProperties().setProperty('syncErr', String(e)); }
  var s = sheet_(VER, VHEAD), v = s.getDataRange().getValues(), h = v[0];
  for (var r = v.length - 1; r >= 1; r--) {
    var files = String(v[r][h.indexOf('קבצים')] || '').split(',').map(function (x) { return x.trim(); }).filter(String);
    if (files.length) return { version: String(v[r][h.indexOf('גרסה')]), date: String(v[r][h.indexOf('תאריך')]), notes: String(v[r][h.indexOf('מה חדש')]), files: files, n: files.length };
  }
  return null;
}
function pub_(l) { return l ? { version: l.version, date: l.date, notes: l.notes, n: l.n } : null; }
function chunk_(req) {
  try {
    if (!findUser_(req.code)) return out_({ ok: false, error: 'bad-code' });
    var lv = latest_(); if (!lv) return out_({ ok: false, error: 'no-version' });
    var i = Number(req.i), id = Number.isInteger(i) ? lv.files[i] : null; if (!id) return out_({ ok: false, error: 'bad-chunk' });
    var file = DriveApp.getFileById(id);
    if (!mine_(file)) return out_({ ok: false, error: 'bad-chunk' });       // only the owner's own files are ever served
    return out_({ ok: true, i: i, n: lv.files.length, data: Utilities.base64Encode(file.getBlob().getBytes()) });
  } catch (err) { return out_({ ok: false, error: String(err) }); }
}

// ---------- wording fixes made in the app (applied on top of the content file) ----------
function edits_() {
  var s = sheet_(EDITS, EHEAD), v = s.getDataRange().getValues(), h = v[0], out = {};
  var ix = function (k) { return h.indexOf(k); };
  for (var r = 1; r < v.length; r++) {
    var key = [v[r][ix('פרק')], v[r][ix('סוג')], v[r][ix('מזהה')], v[r][ix('שדה')]].join('|');
    out[key] = String(v[r][ix('נוסח חדש')]);          // the latest row for a key wins
  }
  return Object.keys(out).map(function (k) { var p = k.split('|'); return [p[0], p[1], p[2], p[3], out[k]]; });
}
function adminEdit_(e, who) {
  var kinds = { q: ['q', 'a', 'm'], u: ['title_he', 'summary_he'] };
  if (!e.cid || !kinds[e.kind] || kinds[e.kind].indexOf(e.field) < 0 || !e.id || typeof e.text !== 'string') return { ok: false, error: 'bad-edit' };
  if (/\|/.test(String(e.cid) + String(e.id))) return { ok: false, error: 'bad-edit' };
  var s = sheet_(EDITS, EHEAD);
  s.appendRow([new Date(), text_(e.cid, 40), e.kind, text_(e.id, 80), e.field, text_(e.orig, 45000), text_(e.text, 45000), text_(who, 80)]);
  return { ok: true };
}

// ---------- בדיקה עצמית ----------
// מריצים פעם אחת מהעורך של Apps Script, אחרי שמירת הקוד ולפני הפריסה: בוחרים למעלה את הפונקציה selfTest ולוחצים "הפעלה".
// היא בודקת על הגיליון האמיתי את ההנחות שהקוד נשען עליהן, בלי לגעת בנתוני הלומדות, ומדפיסה שורה לכל בדיקה ושורת סיכום.
function selfTest() {
  var ss = SpreadsheetApp.getActive(), lines = [], bad = 0;
  function check(name, ok, got) { if (!ok) bad++; lines.push((ok ? 'תקין   ' : 'נכשל   ') + name + (ok || got === undefined ? '' : ' | התקבל: ' + got)); }
  var tmpName = 'בדיקה-זמנית-' + new Date().getTime(), tmp = ss.insertSheet(tmpName);
  try {
    tmp.getRange(1, 1, 1, 3).setValues([[text_('=1+1'), text_('5/20'), text_('tcm-abcd2345')]]);
    tmp.appendRow([text_('=2+2'), text_('0012'), num_('7')]);
    var v = tmp.getRange(1, 1, 2, 3).getValues(), f = tmp.getRange(1, 1, 2, 3).getFormulas();
    check('טקסט שמתחיל ב-= נשמר כטקסט ולא כנוסחה (כתיבה לטווח)', v[0][0] === '=1+1' && f[0][0] === '', JSON.stringify([v[0][0], f[0][0]]));
    check('טקסט שמתחיל ב-= נשמר כטקסט ולא כנוסחה (הוספת שורה)', v[1][0] === '=2+2' && f[1][0] === '', JSON.stringify([v[1][0], f[1][0]]));
    check('טקסט שנראה כמו תאריך או מספר נשאר טקסט', v[0][1] === '5/20' && v[1][1] === '0012', JSON.stringify([v[0][1], v[1][1]]));
    check('קוד כניסה נקרא בחזרה בדיוק כמו שנכתב', v[0][2] === 'tcm-abcd2345', v[0][2]);
    check('מספר נשמר כמספר', v[1][2] === 7, v[1][2]);
  } catch (e) { check('כתיבה וקריאה בגיליון זמני', false, String(e)); }
  try { ss.deleteSheet(tmp); } catch (e2) { lines.push('הערה: לא הצלחתי למחוק את הגיליון הזמני "' + tmpName + '". אפשר למחוק אותו ביד.'); }
  var code = 'selftest-' + new Date().getTime(), sample = { learned: { '1': true }, ans: { '1': { q: 'k', z: '' } }, t: 5 };
  try {
    saveData_(code, sample);
    check('התקדמות שנשמרה נקראת בחזרה זהה', JSON.stringify(loadData_(code)) === JSON.stringify(sample), JSON.stringify(loadData_(code)));
    var d = sheet_(DATA, ['קוד', 'עודכן', 'נתונים']), dv = d.getDataRange().getValues();
    for (var r = dv.length - 1; r >= 1; r--) if (String(dv[r][0]) === code) d.deleteRow(r + 1);
  } catch (e3) { check('שמירה וקריאה של התקדמות', false, String(e3)); }
  var me = me_();
  check('בעלת הגיליון מזוהה (נדרש לעדכוני תוכן)', me !== '', 'לא התקבלה כתובת');
  try {
    var folder = updFolder_();
    if (!folder) lines.push('הערה: לא נמצאה תיקייה "' + UPD_FOLDER + '" בבעלותך. אם עוד לא פרסמת עדכון תוכן, זה תקין.');
    else {
      check('תיקיית העדכונים נמצאה והיא בבעלותך', true);
      CacheService.getScriptCache().remove('vsync');
      var lv = latest_();
      if (!lv) lines.push('הערה: אין עדיין גרסת תוכן רשומה.');
      else {
        var notMine = 0; lv.files.forEach(function (id) { try { if (!mine_(DriveApp.getFileById(id))) notMine++; } catch (e4) { notMine++; } });
        check('כל ' + lv.files.length + ' הקבצים של גרסה ' + lv.version + ' בבעלותך (אחרת הלומדות לא יוכלו להוריד עדכון)', notMine === 0, notMine + ' קבצים לא בבעלותך');
      }
    }
  } catch (e5) { check('תיקיית העדכונים', false, String(e5)); }
  lines.push(bad ? 'סיכום: ' + bad + ' בדיקות נכשלו. לא לפרוס. להעתיק את השורות האלה ולשלוח.' : 'סיכום: הכל תקין. אפשר לפרוס.');
  Logger.log(lines.join('\n'));
  return lines.join('\n');
}
