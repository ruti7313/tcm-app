/* Content update files (.tcm = gzip JSON): reading, installing, and downloading the latest one from the server. */
import { Store } from './store.js';
import { api } from './sync.js';

export async function readPack(blob){
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  let text;
  if (head[0] === 0x1f && head[1] === 0x8b) {
    if (!('DecompressionStream' in window)) throw new Error('הדפדפן הזה ישן מדי לפתיחת קובץ העדכון. כדאי לעדכן אותו או לפתוח בכרום.');
    text = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).text();
  } else text = await blob.text();
  let p; try { p = JSON.parse(text); } catch (e) { throw new Error('זה לא נראה כמו קובץ עדכון של האפליקציה.'); }
  if (!p || p.format !== 'tcm-pack' || !p.content || !p.book) throw new Error('זה לא נראה כמו קובץ עדכון של האפליקציה.');
  if (p.formatVersion > 1) throw new Error('קובץ העדכון חדש יותר מהאפליקציה. צריך קודם להוריד גרסה חדשה של האפליקציה.');
  return p;
}
export async function installPack(blob, status){
  const say = t => { if (status) status.textContent = t; };
  say('קוראת את הקובץ…');
  const p = await readPack(blob);
  const cur = await Store.index().catch(() => null);
  if (cur && cur.bookId && p.bookId && cur.bookId !== p.bookId) throw new Error('הקובץ שייך לספר אחר.');
  await Store.importPack(p, f => say(`שומרת את התוכן במכשיר… ${Math.round(f * 100)}%`));
  try { await navigator.storage?.persist?.(); } catch (e) {}
  try { sessionStorage.setItem('tcm-installed', JSON.stringify({ date: p.date, version: p.version, notes: p.notes || '', was: cur ? cur.date : '' })); } catch (e) {}      // the install itself succeeded; only the "what is new" note is lost
  say('התוכן הותקן.');
  return p;
}
export function vnum(v){ return String(v || '').replace(/\D/g, '') || '0'; }
/* content updates published on the server arrive in pieces and are joined here */
export async function downloadLatest(code, st){
  const say = x => { if (st) st.textContent = x; };
  const first = await api({ action: 'chunk', code, i: 0 });
  if (!first.ok) throw new Error('ההורדה נכשלה.');
  const parts = [first]; let got = 1; say(`מורידה את העדכון… 1 מתוך ${first.n}`);
  const one = async i => { for (let t = 0; t < 3; t++) { try { const r = await api({ action: 'chunk', code, i }); if (r.ok) return r; } catch (e) {} } throw new Error('ההורדה נכשלה. כדאי לנסות שוב.'); };
  for (let i = 1; i < first.n; i += 3) {
    const idx = []; for (let j = i; j < Math.min(i + 3, first.n); j++) idx.push(j);
    (await Promise.all(idx.map(j => one(j).then(r => { got++; say(`מורידה את העדכון… ${got} מתוך ${first.n}`); return r; })))).forEach((r, k) => { parts[idx[k]] = r; });
  }
  const bytes = parts.map(p => Uint8Array.from(atob(p.data), c => c.charCodeAt(0)));
  return installPack(new Blob(bytes), st);
}
