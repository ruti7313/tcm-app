/**
 * שרת קטן לאפליקציית הלימוד, יושב בתוך גיליון גוגל.
 * גיליונות:
 *   משתמשות – כאן רותי מוסיפה לומדות: שם, קוד כניסה, פעילה (כן/לא). שאר העמודות מתמלאות לבד.
 *   לפי פרקים – אחוז "ידעתי" של כל לומדת בכל פרק (מתמלא לבד).
 *   כניסות – יומן: מי נכנסה, מתי, מאיזה מכשיר.
 *   _נתונים – ההתקדמות המלאה של כל לומדת (לסנכרון בין מכשירים). לא לגעת.
 */
var USERS = 'משתמשות', CHAPTERS = 'לפי פרקים', LOG = 'כניסות', DATA = '_נתונים', REQ = 'בקשות עדכון', VER = 'גרסאות';
var RHEAD = ['זמן', 'מה לעדכן', 'מצב', 'גרסה', 'הערה'];
var VHEAD = ['גרסה', 'תאריך', 'מה חדש', 'קבצים', 'גודל'];
var EDITS = 'תיקונים', EHEAD = ['זמן', 'פרק', 'סוג', 'מזהה', 'שדה', 'נוסח קודם', 'נוסח חדש', 'מי'];
var UHEAD = ['שם', 'קוד כניסה', 'פעילה', 'כניסה אחרונה', 'פעילות אחרונה', 'פרקים שלמדתי', 'שאלות שענתה', 'ידעתי', 'לא ידעתי', 'אחוז ידיעה', 'פרק אחרון', 'מכשיר', 'מנהלת'];

function setup() {
  var ss = SpreadsheetApp.getActive();
  var u = sheet_(USERS, UHEAD);
  if (u.getLastRow() < 2) u.appendRow(['לדוגמה: דנה', 'dana-1234', 'כן']);
  u.setFrozenRows(1); u.setRightToLeft(true);
  sheet_(CHAPTERS, ['שם']).setRightToLeft(true);
  sheet_(LOG, ['זמן', 'שם', 'פעולה', 'מכשיר']).setRightToLeft(true);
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

function doPost(e) {
  var req = JSON.parse(e.postData.contents || '{}');
  if (req.action === 'chunk') return chunk_(req);   // big read-only downloads don't wait for the lock
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var user = findUser_(req.code);
    if (!user) return out_({ ok: false, error: 'bad-code' });
    if (req.action === 'login') {
      log_(user.name, 'כניסה', req.device);
      setCells_(user.row, { 'כניסה אחרונה': new Date(), 'פעילות אחרונה': new Date(), 'מכשיר': req.device || '' });
      return out_({ ok: true, name: user.name, admin: user.admin, progress: loadData_(user.code), latest: pub_(latest_()), edits: edits_() });
    }
    if (req.action === 'save') {
      saveData_(user.code, req.progress);
      var s = req.summary || {};
      setCells_(user.row, { 'פעילות אחרונה': new Date(), 'פרקים שלמדתי': s.learned, 'שאלות שענתה': (s.k || 0) + (s.u || 0), 'ידעתי': s.k, 'לא ידעתי': s.u,
        'אחוז ידיעה': (s.k || s.u) ? Math.round(100 * s.k / (s.k + s.u)) + '%' : '', 'פרק אחרון': s.last || '', 'מכשיר': req.device || '' });
      if (s.chapters) chapters_(user.name, s.chapters);
      return out_({ ok: true });
    }
    if (req.action === 'version') return out_({ ok: true, latest: pub_(latest_()) });
    if (String(req.action).indexOf('admin_') === 0) {
      if (!user.admin) return out_({ ok: false, error: 'not-admin' });
      if (req.action === 'admin_overview') { var syncErr = ''; try { CacheService.getScriptCache().remove('vsync'); syncVersions_(); } catch (e) { syncErr = String(e); } } if (req.action === 'admin_overview') return out_({ ok: true, syncErr: syncErr, users: rows_(USERS, UHEAD), log: rows_(LOG, ['זמן', 'שם', 'פעולה', 'מכשיר'], 150), requests: rows_(REQ, RHEAD, 30), versions: rows_(VER, VHEAD, 30).map(function (r) { delete r['קבצים']; return r; }) });
      if (req.action === 'admin_user') return out_(adminUser_(req.user || {}));
      if (req.action === 'admin_edit') return out_(adminEdit_(req.edit || {}, user.name));
      if (req.action === 'admin_request') {
        sheet_(REQ, RHEAD).appendRow([new Date(), "'" + String(req.notes || '').slice(0, 2000), 'ממתינה', '', '']);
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
  var ci = h.indexOf('קוד כניסה'), ni = h.indexOf('שם'), ai = h.indexOf('פעילה');
  for (var r = 1; r < v.length; r++) {
    if (String(v[r][ci]).trim().toLowerCase() === code) {
      if (String(v[r][ai]).trim() === 'לא') return null;
      return { row: r + 1, name: String(v[r][ni]), code: code, admin: String(v[r][h.indexOf('מנהלת')]).trim() === 'כן' };
    }
  }
  return null;
}
function setCells_(row, vals) {
  var s = sheet_(USERS, UHEAD), h = s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0];
  for (var k in vals) { var c = h.indexOf(k); if (c >= 0 && vals[k] !== undefined) s.getRange(row, c + 1).setValue(vals[k]); }
}
function log_(name, what, device) { sheet_(LOG, ['זמן', 'שם', 'פעולה', 'מכשיר']).appendRow([new Date(), name, what, device || '']); }

// chapter matrix: one row per learner, one column per chapter, value = known/answered
function chapters_(name, ch) {
  var s = sheet_(CHAPTERS, ['שם']), lastCol = Math.max(1, s.getLastColumn());
  var head = s.getRange(1, 1, 1, lastCol).getValues()[0];
  var keys = Object.keys(ch);
  keys.forEach(function (k) { if (head.indexOf('פרק ' + k) < 0) { head.push('פרק ' + k); } });
  if (head.length > lastCol) s.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
  var names = s.getLastRow() > 1 ? s.getRange(2, 1, s.getLastRow() - 1, 1).getValues().map(function (x) { return String(x[0]); }) : [];
  var r = names.indexOf(name); r = r < 0 ? s.getLastRow() + 1 : r + 2;
  var row = s.getRange(r, 1, 1, head.length).getValues()[0]; row[0] = name;
  keys.forEach(function (k) { var a = ch[k]; row[head.indexOf('פרק ' + k)] = a[0] + '/' + a[2] + (a[3] ? ' ✓' : ''); });
  s.getRange(r, 1, 1, head.length).setValues([row]);
}

// full progress JSON, split over cells (a cell holds up to 50,000 characters)
function loadData_(code) {
  var s = sheet_(DATA, ['קוד', 'עודכן', 'נתונים']), v = s.getDataRange().getValues();
  for (var r = 1; r < v.length; r++) if (String(v[r][0]) === code) { var j = v[r].slice(2).map(function (c) { return String(c).replace(/^~/, ''); }).join(''); try { return JSON.parse(j); } catch (e) { return null; } }
  return null;
}
function saveData_(code, progress) {
  if (!progress) return;
  var s = sheet_(DATA, ['קוד', 'עודכן', 'נתונים']), v = s.getDataRange().getValues(), j = JSON.stringify(progress), parts = [];
  for (var i = 0; i < j.length; i += 45000) parts.push('~' + j.substr(i, 45000));  // '~' keeps the cell plain text
  var r = -1; for (var x = 1; x < v.length; x++) if (String(v[x][0]) === code) { r = x + 1; break; }
  if (r < 0) r = s.getLastRow() + 1;
  var row = [code, new Date()].concat(parts), width = Math.max(row.length, s.getLastColumn());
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
  var name = String(u.name || '').trim(), code = String(u.code || '').trim().toLowerCase();
  if (!name || !code || /\s/.test(code)) return { ok: false, error: 'bad-user' };
  var s = sheet_(USERS, UHEAD), v = s.getDataRange().getValues(), h = v[0], ci = h.indexOf('קוד כניסה');
  var orig = String(u.orig || code).trim().toLowerCase();
  for (var r = 1; r < v.length; r++) {
    var c = String(v[r][ci]).trim().toLowerCase();
    if (c === code && c !== orig) return { ok: false, error: 'code-taken' };
  }
  for (var r2 = 1; r2 < v.length; r2++) {
    if (String(v[r2][ci]).trim().toLowerCase() === orig) {
      setCells_(r2 + 1, { 'שם': name, 'קוד כניסה': code, 'פעילה': u.active === false ? 'לא' : 'כן' });
      return { ok: true, updated: true };
    }
  }
  var row = h.map(function (k) { return k === 'שם' ? name : k === 'קוד כניסה' ? code : k === 'פעילה' ? 'כן' : ''; });
  s.appendRow(row);
  return { ok: true, added: true };
}
// גרסאות שמוכנות אוטומטית: קובץ tcm-version-*.json בתיקייה "_עדכוני תוכן" בדרייב.
var UPD_FOLDER = '_עדכוני תוכן';
function syncVersions_() {
  var c = CacheService.getScriptCache();
  if (c.get('vsync')) return;
  c.put('vsync', '1', 60);
  var fs = DriveApp.getFoldersByName(UPD_FOLDER); if (!fs.hasNext()) return;
  var it = fs.next().getFiles(), js = [];
  while (it.hasNext()) { var f = it.next(); if (/^tcm-version-.*\.json$/.test(f.getName())) js.push(f); }
  if (!js.length) return;
  var s = sheet_(VER, VHEAD), v = s.getDataRange().getValues(), h = v[0];
  var have = v.slice(1).map(function (r) { return String(r[h.indexOf('גרסה')]); });
  js.sort(function (a, b) { return a.getName() < b.getName() ? -1 : 1; }).forEach(function (f) {
    try { var j = JSON.parse(f.getBlob().getDataAsString()); } catch (e) { return; }
    if (!j.version || have.indexOf(String(j.version)) >= 0) return;
    var row = h.map(function (k) { return k === 'גרסה' ? "'" + j.version : k === 'תאריך' ? "'" + (j.date || '') : k === 'מה חדש' ? "'" + (j.notes || '') : k === 'קבצים' ? (j.files || []).join(',') : k === 'גודל' ? (j.size || '') : ''; });
    s.appendRow(row); have.push(String(j.version));
    if (j.upto) markDone_(new Date(j.upto), String(j.version));
  });
}
function markDone_(upto, ver) {
  var s = sheet_(REQ, RHEAD), v = s.getDataRange().getValues(), h = v[0];
  for (var r = 1; r < v.length; r++) {
    var t = v[r][h.indexOf('זמן')];
    if (String(v[r][h.indexOf('מצב')]) === 'ממתינה' && t instanceof Date && t <= upto) {
      s.getRange(r + 1, h.indexOf('מצב') + 1).setValue('הוכנה');
      s.getRange(r + 1, h.indexOf('גרסה') + 1).setValue("'" + ver);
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
    var id = lv.files[req.i]; if (!id) return out_({ ok: false, error: 'bad-chunk' });
    return out_({ ok: true, i: req.i, n: lv.files.length, data: Utilities.base64Encode(DriveApp.getFileById(id).getBlob().getBytes()) });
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
  var s = sheet_(EDITS, EHEAD);
  s.appendRow([new Date(), "'" + e.cid, e.kind, "'" + e.id, e.field, "'" + String(e.orig || '').slice(0, 45000), "'" + e.text.slice(0, 45000), who]);  // ' = keep as plain text
  return { ok: true };
}
