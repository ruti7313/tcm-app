// A small stand-in for Google Apps Script (Sheets, Drive, cache, lock), enough to run server/Code.gs in Node.
// It records what a real sheet would do with each written value: a string that starts with "=" and has no
// leading apostrophe becomes a FORMULA. The tests assert that nothing from the app ever does.
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

export function loadServer(codePath, { owner = 'ruthy@example.com', folders = [] } = {}) {
  const env = { formulas: [], writes: 0, sheets: new Map(), cache: new Map(), props: new Map(), folders, owner };
  const user = email => ({ getEmail: () => email });
  const store = (sheet, v) => {
    if (typeof v !== 'string') return v;
    if (v.startsWith("'")) return v.slice(1);
    if (v.startsWith('=')) { env.formulas.push({ sheet: sheet.name, value: v }); return '#FORMULA!'; }
    return v;
  };
  class Sheet {
    constructor(name) { this.name = name; this.rows = []; this.hidden = false; }
    getLastRow() { return this.rows.length; }
    getLastColumn() { return this.rows.reduce((m, r) => Math.max(m, r.length), 0); }
    appendRow(row) { env.writes++; this.rows.push(row.map(v => store(this, v))); return this; }
    deleteRow(n) { this.rows.splice(n - 1, 1); return this; }
    setFrozenRows() { return this; } setRightToLeft() { return this; } hideSheet() { this.hidden = true; return this; }
    getDataRange() { return this.getRange(1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
    getRange(r, c, nr = 1, nc = 1) {
      const sheet = this;
      const range = {
        getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => { const v = (sheet.rows[r - 1 + i] || [])[c - 1 + j]; return v === undefined ? '' : v; })),
        setValues(vals) {
          env.writes++;
          if (vals.length !== nr || vals.some(row => row.length !== nc)) throw new Error(`setValues: the data does not match the range ${nr}x${nc}`);
          vals.forEach((row, i) => { while (sheet.rows.length < r + i) sheet.rows.push([]); const target = sheet.rows[r - 1 + i]; row.forEach((v, j) => { while (target.length < c + j) target.push(''); target[c - 1 + j] = store(sheet, v); }); });
          return range;
        },
        setValue(v) { return range.setValues(Array.from({ length: nr }, () => Array(nc).fill(v))); },
        setFontWeight: () => range,
        getFormulas: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => ((sheet.rows[r - 1 + i] || [])[c - 1 + j] === '#FORMULA!' ? '=…' : ''))),
      };
      return range;
    }
  }
  const ss = {
    getSheetByName: n => env.sheets.get(n) || null,
    insertSheet: n => { const s = new Sheet(n); env.sheets.set(n, s); return s; },
    getOwner: () => user(owner), getId: () => 'sheet-id',
    deleteSheet: s => { env.sheets.delete(s.name); },
  };
  const iter = list => { let i = 0; return { hasNext: () => i < list.length, next: () => list[i++] }; };
  const file = f => ({ getName: () => f.name, getOwner: () => user(f.owner), getBlob: () => ({ getDataAsString: () => f.content, getBytes: () => [...Buffer.from(f.content)] }) });
  const folder = f => ({ getName: () => f.name, getOwner: () => user(f.owner), getFiles: () => iter(f.files.map(file)) });
  const allFiles = () => env.folders.flatMap(f => f.files);
  const sandbox = {
    SpreadsheetApp: { getActive: () => ss },
    Logger: { log: text => { env.logged = text; } },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: text => ({ text, setMimeType() { return this; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    CacheService: { getScriptCache: () => ({ get: k => (env.cache.has(k) ? env.cache.get(k) : null), put: (k, v) => env.cache.set(k, v), remove: k => env.cache.delete(k) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (env.props.has(k) ? env.props.get(k) : null), setProperty: (k, v) => env.props.set(k, v) }) },
    Session: { getScriptTimeZone: () => 'Asia/Jerusalem', getEffectiveUser: () => user(owner) },
    Utilities: { formatDate: d => d.toISOString().slice(0, 16), base64Encode: bytes => Buffer.from(bytes).toString('base64') },
    DriveApp: {
      getFoldersByName: n => iter(env.folders.filter(f => f.name === n).map(folder)),
      getFolderById: id => { const f = env.folders.find(x => x.id === id); if (!f) throw new Error('no folder'); return folder(f); },
      getFileById: id => { const f = allFiles().find(x => x.id === id); if (!f) throw new Error('no file'); return file(f); },
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(readFileSync(codePath, 'utf8'), sandbox, { filename: 'Code.gs' });
  const post = body => JSON.parse(sandbox.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }).text);
  const sheet = name => env.sheets.get(name);
  /* the sheet as objects keyed by its header row */
  const table = name => { const [h, ...rows] = sheet(name).rows; return rows.map(r => Object.fromEntries(h.map((k, i) => [k, r[i] === undefined ? '' : r[i]]))); };
  return { env, sandbox, post, sheet, table };
}
