/* Learners and the online copy of their progress (the Google Sheet server). */
import { Store } from './store.js';

export const SERVER = 'https://script.google.com/macros/s/AKfycbyuXw9Zk8jVGw9Nch-ZAH9CivOo2AEmFZRAOA6DGmfJqiwXx8Yz-AUDuTXK3zk3X6mn/exec';
export const HAS_SERVER = /^https:\/\/script\.google/.test(SERVER);
export const USER_KEY = 'tcm-user';
export function getUser(){ try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch (e) { return null; } }
export function deviceName(){ const u = navigator.userAgent; const k = /iPhone/.test(u) ? 'אייפון' : /iPad/.test(u) ? 'אייפד' : /Android/.test(u) ? 'אנדרואיד' : /Mac/.test(u) ? 'מק' : /Windows/.test(u) ? 'Windows' : 'אחר'; const s = matchMedia('(display-mode: standalone)').matches || navigator.standalone ? ' · מותקנת' : ''; return k + s; }
export async function api(body){
  const r = await fetch(SERVER, { method: 'POST', body: JSON.stringify({ ...body, device: deviceName() }) });
  if (!r.ok) throw new Error('net');
  return r.json();
}
export function mergeProgress(a, b){
  a = a || {}; b = b || {};
  const [top, base] = (a.t || 0) >= (b.t || 0) ? [a, b] : [b, a];
  const o = { learned: { ...(base.learned || {}), ...(top.learned || {}) }, ans: {}, t: Math.max(a.t || 0, b.t || 0) };
  const keys = new Set([...Object.keys(base.ans || {}), ...Object.keys(top.ans || {})]);
  keys.forEach(k => { o.ans[k] = { ...((base.ans || {})[k] || {}), ...((top.ans || {})[k] || {}) }; });
  return o;
}
export function readLocalProgress(){ try { return JSON.parse(localStorage.getItem('tcm-progress-v1') || 'null'); } catch (e) { return null; } }
export async function writeLocalProgress(p){ try { localStorage.setItem('tcm-progress-v1', JSON.stringify(p)); } catch (e) {} await Store.saveProgress(p).catch(() => {}); }
