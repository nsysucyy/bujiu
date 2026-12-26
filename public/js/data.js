// 帳本的資料：先改畫面，再送伺服器。送不出去的留在這支手機的「待送」，連上自動補送，不會漏記。
import * as C from './calc.js?v={v}';
import {demo} from './demo.js?v={v}';

const BOX = {entry: 'entries', rec: 'recs', place: 'places', cat: 'cats'}, SET = {saving: 0, living: null, adhoc: null};
export const S = {ready: false, mode: '', user: '', name: '', entries: [], recs: [], places: [], cats: [], set: {...SET}, waiting: 0, trouble: ''};
const subs = new Set(), tell = () => subs.forEach(f => f());
export const watch = f => subs.add(f);
let say = () => {};
export const onProblem = f => { say = f; };

export function today() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => (b % 36).toString(36)).join('');
const bare = ({id, ...d}) => d;
export const put = (t, o) => ({t, id: o.id, d: bare(o)}), drop = (t, id) => ({t, id, d: null});

function apply(ops) {
  for (const {t, id, d} of ops) {
    if (t === 'set') { S.set = {...SET, ...d}; continue; }
    const k = BOX[t], i = S[k].findIndex(x => x.id === id), l = [...S[k]];
    if (d) i < 0 ? l.push({...d, id}) : l[i] = {...d, id}; else if (i >= 0) l.splice(i, 1);
    S[k] = l;
  }
}

/** 存一批改動，回傳「復原」用的反向改動 */
export function commit(ops) {
  const undo = ops.map(({t, id}) => { const old = t === 'set' ? {id, ...S.set} : S[BOX[t]].find(x => x.id === id); return old ? put(t, old) : drop(t, id); }).reverse();
  apply(ops); rev++; if (S.mode === 'user') queue(ops); tell();
  return undo;
}
export const setting = o => commit([{t: 'set', id: 'me', d: {...S.set, ...o}}]);

/** 到期的固定支出自動記進來 */
function catchUp() {
  const ops = C.due(S.recs, S.entries, today()).map(e => put('entry', e)); if (!ops.length) return;
  stale ? apply(ops) : commit(ops); // 手機裡的副本可能是舊的（別台已經停用或改過），只先顯示，連上重讀之後才真的記
}

// ---- 沒網路時用的副本 ----
// 放在這台裝置的 Cache Storage。電腦可能是公用的，預設只有手機和平板會留；登出後再打開網站就刪掉。
const COPY = 'bujiu-copy'; let stale = false, saving = 0; // stale：畫面上是副本，還沒跟伺服器對過
export const offline = {
  on() { let v = null; try { v = localStorage.getItem('bujiu-offline'); } catch {} return !!globalThis.caches && (v == null ? matchMedia('(pointer: coarse) and (hover: none)').matches : v === '1'); },
  set(v) { try { localStorage.setItem('bujiu-offline', v ? '1' : '0'); } catch {} v ? keepCopy() : forget(); }};
async function forget() { clearTimeout(saving); saving = 0; try { await caches.delete(COPY); } catch {} }
function keepCopy() {
  if (S.mode !== 'user' || !S.ready || saving || !offline.on()) return;
  saving = setTimeout(async () => {
    saving = 0;
    try { const {user, name, entries, recs, places, cats, set} = S, c = await caches.open(COPY); await c.put('/copy', new Response(JSON.stringify({user, name, entries, recs, places, cats, set}))); if (!offline.on()) await forget(); } catch {}
  }, 200);
}
async function readCopy() { try { return offline.on() ? await (await (await caches.open(COPY)).match('/copy'))?.json() : null; } catch { return null; } }
function openCopy(c) {
  if (!c || (S.user && S.user !== c.user)) return false;
  Object.assign(S, c, {set: {...SET, ...c.set}}); openBox(); apply(box); stale = true; S.mode = 'user'; S.trouble = 'offline'; catchUp(); again();
  return true;
}
subs.add(keepCopy);

// ---- 待送 ----
let box = [], busy = false, timer = 0, wait = 2000, many = 400, refused = false, rev = 0; // rev：讀資料的途中有新改動就重讀，才不會拿舊的蓋掉
const key = () => 'bujiu-wait:' + S.user;
function openBox() { try { box = JSON.parse(localStorage.getItem(key())) || []; } catch { box = []; } S.waiting = box.length; }
function again() { clearTimeout(timer); timer = setTimeout(retry, wait); wait = Math.min(wait * 2, 60000); }
function keep() { S.waiting = box.length; try { box.length ? localStorage.setItem(key(), JSON.stringify(box)) : localStorage.removeItem(key()); } catch {} }
function queue(ops) { for (const o of ops) { box = box.filter(b => b.t !== o.t || b.id !== o.id); box.push(o); } keep(); flush(); }

export async function flush() {
  clearTimeout(timer); if (busy || !box.length || S.mode !== 'user') return;
  busy = true; const sent = box.slice(0, many); let more = false;
  try {
    const r = await fetch('/api/sync', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({user: S.user, ops: sent}), signal: AbortSignal.timeout(30000)});
    if (r.ok) { box = box.filter(o => !sent.includes(o)); rev++; wait = 2000; S.trouble = ''; many = refused ? many : 400; more = box.length > 0; }
    else if (r.status === 401) S.trouble = 'login';
    else if (r.status === 409) return location.reload(); // 同一台電腦換人登入了；沒送出的還留在原本那個人名下
    else if (r.status === 400 || r.status === 413) { // 內容有問題：一筆一筆送，找出是哪一筆，其他的照樣存
      if (sent.length > 1) { many = 1; more = true; }
      else { box = box.filter(o => o !== sent[0]); refused = true; say((await r.json().catch(() => ({}))).error || '有一筆沒存成功'); more = box.length > 0; }
    } else throw Error(r.status);
  } catch { S.trouble = 'offline'; again(); }
  busy = false; keep(); tell(); if (more) return flush();
  if (refused && !box.length) { refused = false; many = 400; load().catch(() => {}); } // 被退的那筆還在畫面上，重讀一次
  else if (stale && !box.length && !S.trouble) reload();
}

let loaded = 0;
export async function load(tries = 3) {
  const at = rev, r = await fetch('/api/data', {signal: AbortSignal.timeout(20000)}); if (r.status === 401) { S.trouble = 'login'; return tell(); } if (!r.ok) throw Error(r.status);
  const {user, items} = await r.json(); if (user !== S.user) return location.reload(); if (at !== rev && tries) return load(tries - 1);
  for (const [t, k] of Object.entries(BOX)) S[k] = items[t];
  S.set = {...SET, ...items.set[0]}; delete S.set.id; loaded = Date.now(); stale = false; if (S.trouble !== 'login' || !box.length) S.trouble = '';
  apply(box); S.ready = true; catchUp(); tell(); flush();
}

const reload = () => load().catch(() => { S.trouble = 'offline'; if (stale) again(); tell(); });
/** 再試一次：有待送的就送，沒有就重讀 */
export const retry = () => box.length ? flush() : S.mode === 'user' && reload();

export async function boot() {
  let copy = null;
  try {
    if (document.documentElement.dataset.demo != null) throw 'demo';
    copy = await readCopy(); const r = await fetch('/api/me', {signal: AbortSignal.timeout(copy ? 4000 : 20000)}); if (!r.ok) throw Error(r.status);
    const me = await r.json(); if (!me.user) { forget(); throw 'demo'; }
    S.user = me.user; S.name = me.name; openBox(); S.mode = 'user'; await load(); // 先設 mode，load 補記的固定支出才會送到伺服器
  } catch (e) {
    if (e === 'demo') { Object.assign(S, demo(today()), {mode: 'demo'}); catchUp(); } else if (!openCopy(copy)) S.mode = 'down';
  }
  S.ready = true; tell();
}

/** 全部刪除（伺服器上也刪） */
export async function clear() {
  const r = await fetch('/api/wipe', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({user: S.user, sure: '全部刪除'})}); if (!r.ok) throw Error(r.status);
  box = []; keep(); rev++; Object.assign(S, {entries: [], recs: [], places: [], cats: [], set: {...SET}}); tell();
}

// 回到這個分頁：換日了要重算、別台裝置記的要看得到
addEventListener('online', retry);
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (S.mode === 'user' && Date.now() - loaded > 30000) reload(); else if (S.ready) { catchUp(); tell(); } flush(); });

// ---- 類別 ----
export const CATS = [['food', '飲食', 'food'], ['drink', '飲料', 'drink'], ['gas', '加油', 'gas'], ['move', '交通', 'move'], ['fun', '玩樂', 'fun'], ['shop', '購物', 'shop'], ['inst', '分期付款', 'inst'], ['llm', '語言模型', 'llm'], ['net', '網路服務', 'net'], ['other', '其他', 'other']];
/** 全部類別：預設的（改過就用改過的）＋自己加的，「其他」永遠在最後 */
export function cats(all = false) {
  const mine = Object.fromEntries(S.cats.map(c => [c.id, c])), base = CATS.map(([id, name, ic]) => mine[id] || {id, name, icon: ic, hide: false, at: 0});
  const extra = S.cats.filter(c => !CATS.some(b => b[0] === c.id)).sort((a, b) => a.at - b.at), l = [...base.slice(0, -1), ...extra, base.at(-1)];
  return all ? l : l.filter(c => !c.hide);
}
export const cat = id => cats(true).find(c => c.id === id) || {id, name: '其他', icon: 'other'};
