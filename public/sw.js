// 沒網路也打得開：把網頁程式存一份在手機裡。帳本不經過這裡（/api/ 完全不碰），副本由 data.js 管。
// 檔案清單由伺服器填進來；網址帶 ?v=，每次改版都是一支新的，不會卡在舊版。
const V = '{v}', BOX = 'bujiu-app-' + V, FILES = {files};

self.addEventListener('install', e => e.waitUntil((async () => {
  const page = await fetch('/', {cache: 'reload'}); if (!page.ok || !(await page.clone().text()).includes('?v=' + V)) throw Error('版本對不上，下次再裝');
  const c = await caches.open(BOX); await c.addAll(FILES); await c.put('/', page); await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('bujiu-app-') && k !== BOX).map(k => caches.delete(k))))));

const saved = r => caches.open(BOX).then(c => c.match(r, {ignoreVary: true}));

/** 打開網頁：先用網路上最新的；斷線或 4 秒沒回應才用手機裡的。
 *  伺服器壞了要出現全站共用的停機頁（使用者指定），但 Cloudflare 只認瀏覽器自己開的網頁，經過這裡的不算，
 *  所以轉到 /?down，這個網址不攔，讓瀏覽器自己開。 */
async function open(req) {
  const mine = await saved('/'); if (!mine) return fetch(req);
  return Promise.race([fetch(req).then(r => r.status < 500 ? r : Response.redirect('/?down', 302), () => mine), new Promise(f => setTimeout(f, 4000, mine))]);
}

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate') { if (u.pathname === '/' && u.search !== '?down') e.respondWith(open(e.request)); }
  else if (u.search === '?v=' + V) e.respondWith(saved(e.request).then(r => r || fetch(e.request)));
});
