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
  /* fills in the figures of one piece of content (a question that the search found), as chapter() does for a chapter */
  async function fill(x){
    const names = [...figNames(x, new Set())], map = {};
    if (!names.length) return x;
    const d = await db(), t = d.transaction('figs'), s = t.objectStore('figs');
    names.forEach(n => { const q = s.get(n); q.onsuccess = () => { if (q.result) map[n] = q.result; }; });
    await done(t);
    setFigs(x, map);
    return x;
  }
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
  /* Replaces the content in ONE transaction: if the phone locks, the tab closes or the storage fills up midway,
     the browser rolls the whole thing back and the content that was installed before stays as it was. */
  async function importPack(p, step){
    const d = await db();
    const ch = Object.entries(p.content), fg = Object.entries(p.figs || {}), all = ch.length + fg.length;
    const parts = p.book.parts.map(pt => ({ ...pt, chapters: pt.chapters.map(c => { const x = p.content[c.num]; return x ? { ...c, qids: x.qa.map(q => q.id) } : c; }) }));
    const nq = Object.values(p.content).reduce((s, c) => s + c.qa.length, 0);
    const index = { parts, version: p.version, date: p.date, title: p.title, subtitle: p.subtitle, notes: p.notes || '', bookId: p.bookId, names: Array.isArray(p.names) ? p.names : [], nq, nfig: fg.length, importedAt: Date.now() };
    const t = d.transaction(['meta', 'chapters', 'figs'], 'readwrite'), finished = done(t);
    let n = 0;
    const tick = () => { n++; if (step && (n % 25 === 0 || n === all)) step(n / all); };
    try {
      ['meta', 'chapters', 'figs'].forEach(s => t.objectStore(s).clear());
      ch.forEach(([k, v]) => { t.objectStore('chapters').put(v, k).onsuccess = tick; });
      fg.forEach(([k, v]) => { t.objectStore('figs').put(v, k).onsuccess = tick; });
      t.objectStore('meta').put(index, 'index');
    } catch (e) { finished.catch(() => {}); try { t.abort(); } catch (x) {} throw e; }
    await finished;
  }
  return { get, put, chapter, fill, importPack, index: () => get('meta', 'index'), progress: () => get('progress', 'state'), saveProgress: s => put('progress', 'state', JSON.parse(JSON.stringify(s))) };
})();
