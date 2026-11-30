/* The content and the progress, kept on the device (IndexedDB). */
export const Store = (() => {
  let dbp = null;
  function db(){
    return dbp || (dbp = new Promise((res, rej) => {
      const r = indexedDB.open('tcm-study', 1);
      r.onupgradeneeded = () => { const d = r.result; ['meta', 'chapters', 'figs', 'progress'].forEach(s => { if (!d.objectStoreNames.contains(s)) d.createObjectStore(s); }); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('blocked'));
    }));
  }
  const done = t => new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('abort')); });
  async function get(store, key){ const d = await db(); return new Promise((res, rej) => { const q = d.transaction(store).objectStore(store).get(key); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); }
  async function put(store, key, val){ const d = await db(); const t = d.transaction(store, 'readwrite'); t.objectStore(store).put(val, key); return done(t); }
  function figNames(x, out){ if (Array.isArray(x)) x.forEach(y => figNames(y, out)); else if (x && typeof x === 'object') { if (typeof x.f === 'string' && 'w' in x) out.add(x.f); for (const k in x) figNames(x[k], out); } return out; }
  function setFigs(x, map){ if (Array.isArray(x)) x.forEach(y => setFigs(y, map)); else if (x && typeof x === 'object') { if (typeof x.f === 'string' && map[x.f]) x.d = map[x.f]; for (const k in x) if (k !== 'd') setFigs(x[k], map); } }
  async function chapter(num){
    const doc = await get('chapters', num);
    if (!doc) throw new Error('missing');
    const names = [...figNames(doc, new Set())], d = await db(), map = {};
    if (names.length) {
      const t = d.transaction('figs'), s = t.objectStore('figs');
      names.forEach(n => { const q = s.get(n); q.onsuccess = () => { if (q.result) map[n] = q.result; }; });
      await done(t);
    }
    setFigs(doc, map);
    return doc;
  }
  async function importPack(p, step){
    const d = await db();
    let t = d.transaction(['meta', 'chapters', 'figs'], 'readwrite');
    ['meta', 'chapters', 'figs'].forEach(s => t.objectStore(s).clear());
    await done(t);
    const ch = Object.entries(p.content), fg = Object.entries(p.figs || {}), all = ch.length + fg.length;
    let n = 0;
    for (let i = 0; i < ch.length; i += 10) { t = d.transaction('chapters', 'readwrite'); ch.slice(i, i + 10).forEach(([k, v]) => t.objectStore('chapters').put(v, k)); await done(t); n += Math.min(10, ch.length - i); step && step(n / all); }
    for (let i = 0; i < fg.length; i += 50) { t = d.transaction('figs', 'readwrite'); fg.slice(i, i + 50).forEach(([k, v]) => t.objectStore('figs').put(v, k)); await done(t); n += Math.min(50, fg.length - i); step && step(n / all); }
    const parts = p.book.parts.map(pt => ({ ...pt, chapters: pt.chapters.map(c => { const x = p.content[c.num]; return x ? { ...c, qids: x.qa.map(q => q.id) } : c; }) }));
    const nq = Object.values(p.content).reduce((s, c) => s + c.qa.length, 0);
    await put('meta', 'index', { parts, version: p.version, date: p.date, title: p.title, subtitle: p.subtitle, notes: p.notes || '', bookId: p.bookId, nq, nfig: fg.length, importedAt: Date.now() });
  }
  return { get, put, chapter, importPack, index: () => get('meta', 'index'), progress: () => get('progress', 'state'), saveProgress: s => put('progress', 'state', JSON.parse(JSON.stringify(s))) };
})();
