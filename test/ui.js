// node test/ui.js [只跑名字含這個字的]：開一份本機伺服器，用瀏覽器把每個功能實際操作一遍。日期固定在 2026-12-23。
// 每一項都用自己的帳號、自己的瀏覽器分頁，所以可以同時跑。任何頁面錯誤、CSP 擋下的東西、水平溢出都算失敗。
const {chromium, devices} = require('playwright'), {spawn} = require('node:child_process'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs');
const {defaultBrowserType, ...PHONE} = devices['iPhone 13'], DESK = {viewport: {width: 1280, height: 860}}, PORT = 8100 + process.pid % 800, URL_ = `http://127.0.0.1:${PORT}`, NOW = '2026-12-23T12:00:00+08:00';
const list = [], t = (name, fn, o = {}) => list.push({name, fn, ...o});
const only = process.argv[2] || '';

// ---- 操作 ----
const kind = {不揪: '.kind.out', 好爽喔: '.kind.solo', 收入: '.kind.in'};
async function key(p, v) { for (const k of String(v)) await p.click(`.sheet [data-key="${k}"]`); }
async function rec(p, v, k, {cat, note, open = true} = {}) {
  if (open) await p.click('[data-k=add]');
  if (k === '收入') await p.click('.sheet [data-v=yes]');
  await key(p, v); if (cat) await p.click(`.sheet .cats [data-v="${cat}"]`); if (note) await p.fill('.sheet .note', note);
  await p.click('.sheet ' + kind[k]); await p.waitForSelector('dialog', {state: 'detached'});
}
const text = (p, s) => p.locator(s).first().innerText(), tag = async (p, k) => (await p.locator(`.tag.${k} .price b`).innerText()).trim();
const sees = (p, s, want) => p.waitForFunction(([s, w]) => [...document.querySelectorAll(s)].some(e => e.innerText.replace(/\s+/g, ' ').includes(w)), [s, want], {timeout: 4000}).catch(async () => { throw Error(`${s} 沒有出現「${want}」，現在是「${(await p.locator(s).allInnerTexts()).join('｜').slice(0, 300)}」`); });
const go = async (p, h) => { await p.evaluate(h => { location.hash = '#/' + h; }, h); await p.waitForTimeout(60); };
const fits = async (p, at) => { const w = await p.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth, innerWidth]); assert.ok(w[0] <= w[1] && w[2] === p.viewportSize().width, `${at} 水平溢出 ${w}`); };
const hush = p => p.click('#toast p'); // 點一下提示就收起來
const saved = p => p.waitForFunction(() => !Object.keys(localStorage).some(k => k.startsWith('bujiu-wait')));
const data = async p => (await (await p.request.get(URL_ + '/api/data')).json()).items;
const sync = async (p, ops) => { const r = await p.request.post(URL_ + '/api/sync', {data: {user: p.who, ops}, headers: {Origin: URL_}}); assert.ok(r.ok(), await r.text()); };
const E = (id, k, amount, date, o = {}) => ({t: 'entry', id, d: {kind: k, amount, date, cat: k === 'in' ? '' : 'food', note: '', outing: '', place: '', rec: '', at: 1, ...o}});
const pay = (id, amount, o = {}) => ({t: 'rec', id, d: {kind: 'in', name: '打工', amount, cat: '', every: 1, start: '2027-01-05', nth: 1, total: 0, stop: '', ...o}});

// ---- 帳本 ----
t('第一次用：記好爽喔、記不揪，價目牌和貴多少', async p => {
  assert.equal(await tag(p, 'out'), '？'); await sees(p, '.month', '這個月花了 0 元');
  await rec(p, 95, '好爽喔', {note: '便當'}); await sees(p, '#toast', '記好了，好爽喔 95 元'); await sees(p, '.tag.solo', '95');
  await rec(p, 380, '不揪', {cat: 'fun', note: '看電影'}); await sees(p, '.tag.out', '380'); await sees(p, '.tag.out .burst', '貴 285 元'); assert.equal(await p.locator('.tag.solo .burst').count(), 0);
  await saved(p); await p.reload(); await sees(p, '.tag.out', '380'); await sees(p, '.item.out', '看電影');
  const d = await data(p); assert.deepEqual(d.entries, undefined); assert.equal(d.entry.length, 2); assert.equal(d.entry.find(e => e.kind === 'out').date, '2026-12-23');
});
t('同一局：接著再加一筆，算一個不揪', async p => {
  await rec(p, 380, '不揪', {note: '看電影'}); await p.click('#toast >> text=同一局再加一筆'); await rec(p, 120, '不揪', {note: '爆米花', open: false});
  await sees(p, '.tag.out', '500'); await sees(p, '.tag.out', '共 1 次'); await sees(p, '.party-head', '不揪，同一局 500'); await hush(p);
  await p.click('.party .more'); await rec(p, 100, '不揪', {open: false}); await sees(p, '.tag.out', '600'); await sees(p, '.tag.out', '共 1 次');
});
t('同一局：分開記的可以事後併', async p => {
  await rec(p, 300, '不揪', {note: '火鍋'}); await rec(p, 60, '不揪', {note: '飲料'}); await sees(p, '.tag.out', '共 2 次');
  await p.click('#toast >> text=跟「火鍋」同一局'); await sees(p, '.tag.out', '共 1 次'); await sees(p, '.tag.out', '360');
  await p.click('.party .item >> text=飲料'); await p.locator('.sheet .field', {hasText: '跟哪一筆同一局'}).locator('select').selectOption({label: '自己一局'}); await p.click('.sheet .btn.main'); await sees(p, '.tag.out', '共 2 次'); // 再拆開
});
t('復原、改金額（計算機）、換種類、刪掉', async p => {
  await rec(p, 95, '好爽喔', {note: '便當'}); await p.click('#toast >> text=復原'); await sees(p, '.ledger', '這個月還沒有紀錄'); await rec(p, 95, '好爽喔', {note: '便當'}); await hush(p);
  await p.click('.item'); await p.click('.sheet .amt'); await key(p, 12); await p.click('.sheet [data-key="00"]'); await key(p, '÷4+35'); await sees(p, '.sheet output', '= 335 元');
  await p.click('.sheet [data-v=out]'); await p.click('.sheet .btn.main'); await sees(p, '.tag.out', '335'); await sees(p, '.tag.solo', '？'); await hush(p);
  await p.click('.item'); await p.click('.sheet .btn.danger'); await sees(p, '.ledger', '這個月還沒有紀錄'); await p.click('#toast >> text=復原'); await sees(p, '.item.out', '便當');
  await saved(p); assert.equal((await data(p)).entry[0].amount, 335);
});
t('金額沒填不會存；算不出來也不會存', async p => {
  await p.click('[data-k=add]'); await p.click('.kind.solo'); assert.equal(await p.locator('dialog[open]').count(), 1); await key(p, '5-9'); await p.click('.kind.solo'); assert.equal(await p.locator('dialog[open]').count(), 1);
  await p.click('.sheet [aria-label=關閉]'); await p.waitForSelector('dialog', {state: 'detached'}); assert.equal((await data(p)).entry.length, 0);
});
t('補記昨天、上個月；翻月份', async p => {
  await p.click('[data-k=add]'); await p.fill('.sheet input[type=date]', '2026-12-22'); await sees(p, '.sheet .day', '昨天'); await rec(p, 70, '好爽喔', {open: false}); await sees(p, '.daybox h3', '昨天');
  await p.click('[data-k=add]'); await p.fill('.sheet input[type=date]', '2026-11-30'); await rec(p, 88, '好爽喔', {open: false, note: '上個月的'}); assert.equal(await p.locator('.item').count(), 1);
  await p.click('[data-k=prev]'); await sees(p, '.monthbar', '11 月'); await sees(p, '.item', '上個月的'); assert.equal(await p.locator('[data-k=next]').isDisabled(), false); await p.click('[data-k=next]'); assert.equal(await p.locator('[data-k=next]').isDisabled(), true);
});
t('收入：記一筆收入就能算還能被揪幾次', async p => {
  await rec(p, 500, '不揪'); await rec(p, 5000, '收入', {note: '打工'}); await sees(p, '.month', '還能被揪 9 次'); await sees(p, '.item.in', '+5,000');
  await p.click('.month summary'); await sees(p, '.sum', '已經花的'); await rec(p, 4800, '不揪'); await sees(p, '.month', '這個月爆了'); await p.waitForSelector('.month .balloon.pop');
});
t('不能記到未來；藏起來的類別不會是預設', async p => {
  await sync(p, [{t: 'cat', id: 'food', d: {name: '飲食', icon: 'food', hide: true, at: 0}}]); await p.reload(); await p.click('[data-k=add]'); assert.equal(await p.locator('.sheet .cats [aria-checked=true]').innerText(), '飲料'); assert.equal(await p.locator('.sheet .cats >> text=飲食').count(), 0);
  assert.equal(await p.getAttribute('.sheet input[type=date]', 'max'), '2026-12-23'); await p.fill('.sheet input[type=date]', '2027-01-05'); await sees(p, '.sheet .day', '今天'); assert.equal(await p.inputValue('.sheet input[type=date]'), '2026-12-23');
});
t('使用者打的字不會變成程式', async p => {
  await rec(p, 10, '不揪', {note: '<img src=x onerror=alert(1)>'}); await sees(p, '.item', '<img src=x onerror=alert(1)>'); assert.equal(await p.locator('main img').count(), 0);
});

// 等帳本副本真的存好（waitForFunction 不會等非同步函式的結果，所以自己問）
const kept = async p => { for (let i = 0; i < 40; i++) { if (await p.evaluate(async () => !!(await (await caches.open('bujiu-copy')).match('/copy')))) return; await p.waitForTimeout(100); } throw Error('帳本副本沒有存下來'); };
const gone = async p => { for (let i = 0; i < 40; i++) { if (!(await p.evaluate(() => caches.has('bujiu-copy')))) return; await p.waitForTimeout(100); } throw Error('帳本副本還在'); };
const ready = async p => { await p.evaluate(async () => { const r = await navigator.serviceWorker.ready; if (r.active.state !== 'activated') await new Promise(f => r.active.addEventListener('statechange', f)); }); await kept(p); await p.waitForTimeout(350); };
const lost = /ERR_INTERNET_DISCONNECTED|ERR_FAILED|Failed to fetch/;
t('沒網路：關掉再打開還看得到帳、照樣記，連上自動送出', async (p, c, other) => {
  const q = await other();
  await rec(p, 95, '好爽喔', {note: '有網路'}); await saved(p); await ready(p); await c.setOffline(true); await p.goto('about:blank'); await p.goto(URL_ + '/#/add'); await p.waitForSelector('dialog'); await rec(p, 60, '好爽喔', {note: '沒網路', open: false});
  await sees(p, '.item', '有網路'); await sees(p, '#bar', '1 筆先存在這支手機上'); await p.reload(); await sees(p, '.item', '沒網路'); await sees(p, '.item', '有網路'); await sees(p, '#bar', '1 筆先存');
  await sync(q, [E('zzzzzzzz', 'solo', 30, '2026-12-22', {note: '別台記的'})]); await c.setOffline(false); await p.waitForFunction(() => !document.querySelector('#bar').innerText.trim(), null, {timeout: 9000}); assert.equal((await data(p)).entry.length, 3); await sees(p, '.item', '別台記的');
}, {sw: true, noise: lost});
t('沒網路：固定收支只先顯示，不會蓋掉別台改過的', async (p, c, other) => {
  const q = await other();
  await sync(p, [{t: 'rec', id: 'rrrrrrrr', d: {kind: 'solo', name: '月租', amount: 399, cat: 'net', every: 1, start: '2027-01-03', nth: 1, total: 0, stop: ''}}]); await p.reload(); await p.waitForSelector('#main .view'); await ready(p); await p.clock.setFixedTime('2027-01-04T12:00:00+08:00');
  await c.setOffline(true); await p.reload(); await sees(p, '.item', '月租'); assert.equal(await p.evaluate(() => Object.keys(localStorage).some(k => k.startsWith('bujiu-wait'))), false);
  await sync(q, [{t: 'rec', id: 'rrrrrrrr', d: null}]); await c.setOffline(false); await p.waitForFunction(() => !document.querySelector('.item') && !document.querySelector('#bar').innerText.trim(), null, {timeout: 9000}); assert.equal((await data(p)).entry.length, 0);
}, {sw: true, noise: lost});
t('裝了離線功能，停機頁還是會出現，恢復後照常', async (p, c) => {
  await ready(p); const seen = []; await c.route(u => u.pathname === '/', r => { seen.push(!!r.request().serviceWorker()); return r.fulfill({status: 503, contentType: 'text/html; charset=utf-8', body: '<title>停機</title><main id=main></main>'}); });
  await p.reload(); assert.equal(await p.title(), '停機'); assert.equal(seen.at(-1), false, '最後要由瀏覽器自己開'); await c.unrouteAll(); await p.reload(); await sees(p, '.tag', '不揪'); assert.equal(new URL(p.url()).search, '');
}, {sw: true, noise: /503/});
t('登出後副本會刪掉；換成別人登入看不到', async (p, c) => {
  await rec(p, 95, '好爽喔', {note: '我的帳'}); await saved(p); await ready(p); await c.clearCookies(); await p.reload(); await sees(p, '#bar', '示範資料'); await gone(p);
  await c.setOffline(true); await p.reload(); await sees(p, '#main', '暫時連不上');
}, {sw: true, noise: lost});
t('電腦預設不留帳本，要自己打開', async (p, c) => {
  await p.click('[data-k=add]'); await p.waitForTimeout(80); await p.keyboard.type('95'); await p.fill('.sheet .note', '電腦記的'); await p.click('.kind.solo'); await saved(p); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(400); assert.equal(await p.evaluate(() => caches.has('bujiu-copy')), false);
  await go(p, 'set'); await p.check('[data-k=offline]'); await ready(p); await c.setOffline(true); await p.reload(); await go(p, ''); await sees(p, '.item', '電腦記的'); await go(p, 'set'); await p.uncheck('[data-k=offline]'); await gone(p);
}, {on: DESK, sw: true, noise: lost});

// ---- 固定 ----
t('分期付款：從之前的期數開始，補記、算還欠多少', async p => {
  await go(p, 'fixed'); await p.click('[data-k=newinst]'); await p.fill('.sheet [placeholder*=機車]', '手機'); await p.fill('.sheet [placeholder="0"]', '1290'); await p.fill('.sheet [aria-label=這次是第幾期]', '5'); await p.fill('.sheet input[type=date]', '2026-10-08');
  await p.click('.sheet .btn.main'); await sees(p, '.wrong', '總共幾期要填'); await p.fill('.sheet [aria-label=總共幾期]', '24'); await p.click('.sheet .btn.main');
  await sees(p, '#toast', '3 次'); await sees(p, '.item', '繳了 7／24 期，還欠 21,930 元，2028 年 5 月繳完'); await sees(p, '.verdict', '每月固定 1,290 元');
  await p.click('.split .item'); await sees(p, '.sheet .field', '第一筆是哪天扣的'); await p.click('.sheet [aria-label=關閉]'); await p.waitForSelector('dialog', {state: 'detached'}); await go(p, ''); await sees(p, '.item', '自動記的'); assert.equal(await tag(p, 'solo'), '？', '固定扣款不算進一次平均'); await saved(p); assert.equal((await data(p)).entry.length, 3);
  await p.reload(); await sees(p, '.item', '手機'); await saved(p); assert.equal((await data(p)).entry.length, 3, '重開不會重複記');
});
t('訂閱：改價錢只影響之後、停用、恢復、刪掉', async p => {
  await sync(p, [{t: 'rec', id: 'rrrrrrrr', d: {kind: 'solo', name: 'YT Premium', amount: 199, cat: 'net', every: 1, start: '2026-11-03', nth: 1, total: 0, stop: ''}}]); await p.reload(); await go(p, 'fixed'); await sees(p, '.item', 'YT Premium'); await saved(p);
  await p.click('.lists .item, .split .item'); await p.fill('.sheet [placeholder="0"]', '249'); await p.click('.sheet .btn.main'); await sees(p, '.verdict', '249'); await saved(p); assert.deepEqual((await data(p)).entry.map(e => e.amount), [199, 199]);
  await p.click('.split .item'); await p.click('.sheet >> text=先停用'); await sees(p, '.item.off', '停用中'); await sees(p, '.verdict', '每月固定 0 元'); await p.click('.split .item'); await p.click('.sheet >> text=恢復'); await sees(p, '.item', '下次 1/3');
  await p.click('.split .item'); await p.click('.sheet .btn.danger'); await sees(p, '#toast', '以前記的還在'); await saved(p); assert.equal((await data(p)).entry.length, 2);
});
t('每週的收入：補記、下次、換算；每月改成每週不會重複記', async p => {
  await go(p, 'fixed'); await p.click('[data-k=newin]'); await p.fill('.sheet [placeholder*=打工]', '打工'); await p.fill('.sheet [placeholder="0"]', '1500'); await p.fill('.sheet input[type=date]', '2026-12-09'); await p.click('.sheet [data-v=w1]'); await p.click('.sheet .btn.main');
  await sees(p, '#toast', '3 次'); await sees(p, '.item', '每週，下次 12/30，一個月約 6,500 元'); await sees(p, '.verdict', '每月收入 6,500 元'); await saved(p); assert.equal((await data(p)).entry.length, 3); assert.equal((await data(p)).rec[0].unit, 'w');
  await p.reload(); await sees(p, '.item', '打工'); await saved(p); assert.equal((await data(p)).entry.length, 3, '重開不會重複記');
  await p.click('.split .item'); assert.equal(await p.getAttribute('.sheet [data-v=w1]', 'aria-checked'), 'true'); await p.click('.sheet [data-v=m1]'); await p.click('.sheet .btn.main'); await sees(p, '.item', '每月，下次 1/9'); await saved(p); assert.equal((await data(p)).entry.length, 3, '改週期不會重複記');
});
t('比一比：可以只看這週', async p => {
  await sync(p, [E('aaaaaaaa', 'out', 500, '2026-12-21'), E('bbbbbbbb', 'solo', 100, '2026-12-22'), E('cccccccc', 'out', 900, '2026-12-20')]); await p.reload(); await go(p, 'vs'); await p.click('.chips [data-v=w]'); await sees(p, '.verdict', '不揪 500，好爽喔 100');
});
t('自動記的刪掉不會又長回來', async p => {
  await sync(p, [{t: 'rec', id: 'rrrrrrrr', d: {kind: 'solo', name: '月租', amount: 399, cat: 'net', every: 1, start: '2026-12-03', nth: 1, total: 0, stop: ''}}]); await p.reload(); await p.click('.item'); await p.click('.sheet .btn.danger'); await saved(p);
  await p.reload(); await sees(p, '.ledger', '這個月還沒有紀錄');
});
t('預算：每月想存、平常花費可以自己填', async p => {
  await sync(p, [pay('rrrrrrrr', 10000)]); await p.reload(); await go(p, 'fixed'); await p.fill('[data-k=saving]', '2000'); await p.locator('[data-k=saving]').blur(); await sees(p, '#toast', '存好了'); await p.fill('[data-k=living]', '3000'); await p.locator('[data-k=living]').blur();
  await go(p, 'go'); await sees(p, '.plan summary', '可以撥的 5,000 元'); await saved(p); assert.deepEqual((await data(p)).set[0], {id: 'me', saving: 2000, living: 3000, adhoc: null});
});

// ---- 想去 ----
t('想去的地方：調到爆、照建議改就不爆、去了記進帳本', async p => {
  await sync(p, [pay('rrrrrrrr', 10000), {t: 'set', id: 'me', d: {saving: 0, living: 8000, adhoc: null}}]); await p.reload(); await go(p, 'go'); await sees(p, '.gauge', '不會爆');
  await p.click('.addplace'); await p.click('.sheet .btn.main'); await p.fill('.sheet [placeholder*=KTV]', '唱 KTV'); await p.fill('.sheet [placeholder="450"]', '450'); await p.click('.sheet .btn.main'); await sees(p, '.place', '每月 1 次');
  const id = await p.locator('.place [data-k$="+"]').last().getAttribute('data-k'); for (let i = 0; i < 3; i++) await p.click(`[data-k="${id}"]`); const y = () => p.evaluate(id => document.querySelector(`[data-k="${id}"]`).getBoundingClientRect().top + scrollY, id), y0 = await y();
  await sees(p, '.gauge', '快爆了'); await sees(p, '.place', '再多就爆了'); await p.click(`[data-k="${id}"]`); await sees(p, '.gauge', '爆了 每個月超過 250 元'); await p.waitForSelector('.gauge .balloon.pop'); await sees(p, '.place.over', '改成每月 4 次就不會爆'); assert.equal(await y(), y0, '爆掉的時候按鈕不能跑位'); await sees(p, '.fix', '唱 KTV 改成每月 4 次');
  await p.click('.fix'); await sees(p, '.gauge', '快爆了'); assert.equal(await p.locator('.gauge .balloon.pop').count(), 0);
  await p.click('.went'); assert.equal(await p.inputValue('.sheet .amt'), '450'); await p.click('.kind.out'); await sees(p, '.went', '又去了（這個月 1 次）'); await go(p, ''); await sees(p, '.item.out', '唱 KTV');
});
t('想去的地方：實際比較貴可以改用實際的', async p => {
  await sync(p, [{t: 'place', id: 'pppppppp', d: {name: '拉麵', cost: 200, yearly: 12, cat: 'food', at: 1}}, E('aaaaaaaa', 'out', 280, '2026-12-01', {place: 'pppppppp'}), E('bbbbbbbb', 'solo', 320, '2026-12-09', {place: 'pppppppp'})]); await p.reload(); await go(p, 'go');
  await p.click('text=實際平均 300 元，改用這個'); await sees(p, '.place', '一次 300 元'); await sees(p, '.gauge', '會不會爆？'); await p.click('.gauge .btn'); await sees(p, '.group', '收入');
});

// ---- 比一比 ----
t('比一比：各類別、總共、期間、點月份、全部數字', async p => {
  await sync(p, [E('aaaaaaaa', 'out', 400, '2026-12-01'), E('bbbbbbbb', 'out', 100, '2026-12-01', {outing: 'aaaaaaaa', cat: 'drink'}), E('cccccccc', 'solo', 100, '2026-12-02'), E('dddddddd', 'solo', 50, '2026-11-02', {cat: 'drink'}), E('eeeeeeee', 'solo', 900, '2026-08-01', {cat: 'shop'})]); await p.reload(); await go(p, 'vs');
  await sees(p, '.verdict', '跟別人比較貴'); await sees(p, '.verdict', '一次多 425 元：不揪 500，好爽喔 75。加起來也是跟別人花得多，多了 350 元。'); await sees(p, '.verdict', '不到 3 次'); assert.equal(await p.locator('.drow').count(), 2); assert.equal(await p.locator('.only', {hasText: '購物'}).count(), 0);
  await p.click('.drow button'); await sees(p, '.drow p', '不揪 1 次，共 400 元；好爽喔 1 次，共 100 元'); await p.click('.cols button:nth-child(5)'); await sees(p, '.read', '11 月 不揪 0 元，好爽喔 50 元');
  await p.click('.chips [data-v=a]'); await sees(p, '.only', '只有自己花過：購物 900'); await sees(p, '.verdict', '但自己過的加起來反而花得多'); await p.click('.numbers summary'); await sees(p, '.numbers table', '固定扣款'); await p.click('.chips [data-v=m]'); await sees(p, '.verdict', '不揪 500，好爽喔 100');
});

// ---- 設定 ----
t('類別：新增、改名、藏起來；外觀', async p => {
  await go(p, 'set'); await p.click('.group .text'); await p.fill('.sheet input', '貓'); await p.click('.sheet .icons [data-v=paw]'); await p.click('.sheet .btn.main'); await sees(p, '.catlist', '貓'); await p.click('.catlist >> text=加油'); await p.check('.sheet .check input'); await p.click('.sheet .btn.main'); await sees(p, '.catlist .off', '加油');
  await p.click('[data-k=add]'); await sees(p, '.sheet .cats', '貓'); assert.equal(await p.locator('.sheet .cats >> text=加油').count(), 0); await key(p, 200); await p.click('.sheet .cats >> text=貓'); await p.click('.kind.solo'); await go(p, ''); await sees(p, '.item', '貓');
  await go(p, 'set'); await p.click('.chips [data-v=dark]'); assert.equal(await p.evaluate(() => getComputedStyle(document.body).colorScheme + getComputedStyle(document.documentElement).backgroundColor), 'darkrgb(15, 20, 32)'); await p.reload(); assert.equal(await p.evaluate(() => document.documentElement.dataset.look), 'dark');
});
t('匯出 CSV、全部刪除', async p => {
  await rec(p, 380, '不揪', {note: '=1+1,"火鍋"'}); await saved(p); await hush(p); await go(p, 'set'); const [f] = await Promise.all([p.waitForEvent('download'), p.click('text=匯出 CSV')]); assert.equal(f.suggestedFilename(), '不揪-2026-12-23.csv');
  assert.equal(fs.readFileSync(await f.path(), 'utf8'), '\ufeff日期,種類,類別,金額,備註\r\n2026-12-23,不揪,飲食,380,"\'=1+1,""火鍋"""\r\n');
  await p.click('.settings .btn.danger'); await sees(p, 'dialog', '救不回來'); await p.click('dialog >> text=先不要'); await p.waitForSelector('dialog', {state: 'detached'}); assert.equal((await data(p)).entry.length, 1); await p.click('.settings .btn.danger'); await p.click('dialog .btn.danger'); await sees(p, '#toast', '全部刪掉了'); assert.equal((await data(p)).entry.length, 0);
});

// ---- 存檔 ----
t('斷線：先存在手機上，連上自動送出', async (p, c) => {
  await c.setOffline(true); await rec(p, 95, '好爽喔', {note: '沒網路'}); await sees(p, '#bar', '現在連不上，1 筆先存在這支手機上'); await rec(p, 60, '好爽喔'); await sees(p, '#bar', '2 筆'); await sees(p, '.item', '沒網路');
  await c.setOffline(false); await p.waitForFunction(() => !document.querySelector('#bar').innerText.trim()); assert.equal((await data(p)).entry.length, 2);
}, {noise: /ERR_INTERNET_DISCONNECTED/});
t('登入過期：帳留著，重新登入後補送', async p => {
  await p.route('**/api/sync', r => r.fulfill({status: 401, json: {error: '請先登入'}})); await rec(p, 95, '好爽喔'); await sees(p, '#bar', '登入過期了，1 筆先存在這支手機上'); assert.match(await p.locator('#bar a').getAttribute('href'), /^https:\/\/sso\.onlte\.com\/\?redirect=/);
  await p.unroute('**/api/sync'); await p.reload(); await saved(p); await sees(p, '.item', '飲食'); assert.equal((await data(p)).entry.length, 1); assert.equal((await text(p, '#bar')).trim(), '');
}, {noise: /401/});
t('有一筆伺服器不收：只退那一筆，其他照存', async (p, c) => {
  // 假斷線在離開頁面那一刻會漏，兩筆會先存成功；所以直接關掉 fetch
  await c.setOffline(true); await p.evaluate(() => { window.fetch = () => Promise.reject(Error('斷線')); }); await rec(p, 95, '好爽喔'); await rec(p, 60, '好爽喔'); await p.goto('about:blank');
  await p.addInitScript(() => { if (sessionStorage.once) return; sessionStorage.once = 1; const k = Object.keys(localStorage).find(k => k.startsWith('bujiu-wait')), l = JSON.parse(localStorage[k]); l[0].d.amount = -1; localStorage[k] = JSON.stringify(l); });
  await c.setOffline(false); await p.goto(URL_); await sees(p, '#toast', '有一筆的內容不對'); await p.waitForFunction(() => document.querySelectorAll('.item').length === 1); assert.deepEqual((await data(p)).entry.map(e => e.amount), [60]);
}, {noise: /ERR_INTERNET_DISCONNECTED|400/});
t('兩台裝置：回到分頁就看到另一台記的', async (p, c, more) => {
  const q = await more(); await rec(p, 95, '好爽喔', {note: '手機記的'}); await saved(p); await q.clock.setFixedTime('2026-12-23T12:05:00+08:00'); await q.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await sees(q, '.item', '手機記的');
});
t('頁面開著時換別人登入：帳不會記到別人那裡，自己登入後還在', async (p, c) => {
  await c.addCookies([{name: 'on4g_sso', value: 'u-someoneelse', url: URL_}]); await p.evaluate(() => { window.old = 1; }); await rec(p, 95, '好爽喔', {note: '我的便當'}); await p.waitForFunction(() => !window.old && document.querySelector('.ledger')); await sees(p, '.ledger', '還沒有紀錄'); assert.equal((await data(p)).entry.length, 0);
  await c.addCookies([{name: 'on4g_sso', value: 'u-' + p.who, url: URL_}]); await p.reload(); await sees(p, '.item', '我的便當'); await saved(p); assert.equal((await data(p)).entry.length, 1);
}, {noise: /409/});
t('讀不到新資料時按「再試一次」', async (p, c) => {
  await c.setOffline(true); await p.clock.setFixedTime('2026-12-23T12:05:00+08:00'); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await sees(p, '#bar', '現在連不上，連上會自動送出'); await p.route('**/api/data', r => r.abort()); await c.setOffline(false); await p.waitForTimeout(150); await sees(p, '#bar', '現在連不上'); await p.unroute('**/api/data');
  await p.click('#bar button'); await p.waitForFunction(() => !document.querySelector('#bar').innerText.trim());
}, {noise: /ERR_/});
t('還在載入就按 ＋：載入好自動打開，照樣存得到', async p => {
  let go; const hold = new Promise(r => { go = r; }); await p.route('**/api/data', async r => { await hold; await r.continue(); }); await p.goto('about:blank'); await p.goto(URL_ + '/#/'); await p.click('[data-k=add]'); await p.waitForTimeout(120); assert.equal(await p.locator('dialog').count(), 0); go();
  await rec(p, 95, '好爽喔', {open: false}); await sees(p, '.tag.solo', '95'); await saved(p); assert.equal((await data(p)).entry.length, 1);
  await p.goto('about:blank'); await p.goto(URL_ + '/#/add'); await p.waitForSelector('dialog.entry'); assert.equal(await p.evaluate(() => location.hash), '#/');
});
t('伺服器掛了：說清楚，不會把示範資料當成你的帳', async p => {
  const copy = on => p.evaluate(v => localStorage.setItem('bujiu-offline', v), on ? '1' : '0'), down = () => p.route('**/api/**', r => r.fulfill({status: 503, json: {error: 'x'}}));
  // 沒留副本（電腦預設）：直接說連不上
  await rec(p, 95, '好爽喔', {note: '我的便當'}); await saved(p); await copy(false); await p.waitForTimeout(300); await p.evaluate(() => caches.delete('bujiu-copy')); await down(); await p.reload(); await sees(p, '#main', '暫時連不上'); assert.equal(await p.locator('.tag').count(), 0);
  // 有留副本（手機預設）：看到自己的帳，並說現在連不上
  await p.unroute('**/api/**'); await copy(true); await p.reload(); await sees(p, '.item', '我的便當'); await kept(p);
  await down(); await p.reload(); await sees(p, '#bar', '現在連不上'); await sees(p, '.item', '我的便當'); assert.equal(await p.locator('.item').count(), 1);
}, {noise: /503/});
t('示範模式：可以玩，不會送出任何東西', async p => {
  const sent = []; p.on('request', r => r.method() !== 'GET' && sent.push(r.url())); await sees(p, '#bar', '示範資料'); await sees(p, '.month', '還能被揪'); const n = +(await tag(p, 'out')).replace(',', ''); assert.ok(n > 100, '示範的不揪要百元起跳'); await rec(p, 95, '好爽喔', {note: '試一筆'}); await sees(p, '.item', '試一筆');
  await go(p, 'set'); await sees(p, '.settings', '示範資料'); assert.equal(await p.locator('text=全部刪除').count(), 0); assert.deepEqual(sent, []); assert.equal(await p.evaluate(() => Object.keys(localStorage).length), 0);
}, {user: ''});

// ---- 版面 ----
const HUGE = [E('aaaaaaaa', 'out', 99999999, '2026-12-22', {note: 'W'.repeat(80)}), E('bbbbbbbb', 'out', 88888888, '2026-12-22', {note: '很長的備註'.repeat(16), outing: 'aaaaaaaa'}), E('cccccccc', 'solo', 77777777, '2026-12-21', {note: '長'.repeat(80), cat: 'drink'}), pay('rrrrrrrr', 99999999, {name: '很長的收入名稱'.repeat(4)}), {t: 'rec', id: 'ssssssss', d: {kind: 'solo', name: 'W'.repeat(30), amount: 99999999, cat: 'inst', every: 1, start: '2027-01-01', nth: 100, total: 999, stop: ''}},
  {t: 'place', id: 'pppppppp', d: {name: 'W'.repeat(30), cost: 99999999, yearly: 360, cat: 'fun', at: 1}}, {t: 'cat', id: 'kkkkkkkk', d: {name: 'WWWWWWWWWWWW', icon: 'paw', hide: false, at: 1}}];
for (const w of [320, 390, 768, 1280]) t(`超長文字、超大金額也不會撐破：${w}px`, async p => {
  await sync(p, HUGE); await p.setViewportSize({width: w, height: 720}); await p.reload(); for (const h of ['', 'vs', 'go', 'fixed', 'set']) { await go(p, h); await p.waitForTimeout(80); await fits(p, '#/' + h); }
  await go(p, ''); await p.click('.item'); await p.waitForTimeout(350); await fits(p, '改一筆'); const s = await p.evaluate(() => { const i = document.querySelector('.sheet .in'); return [i.scrollWidth, i.clientWidth]; }); assert.ok(s[0] <= s[1], '面板溢出 ' + s);
});
t('每個按鈕都有名字、手指按得到', async p => {
  for (const h of ['', 'vs', 'go', 'fixed', 'set']) {
    await go(p, h); await p.waitForTimeout(60);
    const bad = await p.evaluate(() => [...document.querySelectorAll('button,a')].filter(e => e.offsetParent).flatMap(e => { const r = e.getBoundingClientRect(), n = (e.getAttribute('aria-label') || e.textContent).trim(); return !n ? ['沒名字 ' + e.outerHTML.slice(0, 90)] : r.height < 40 || r.width < 40 && !e.closest('.cols') ? [`太小 ${n} ${r.width | 0}x${r.height | 0}`] : []; })); assert.deepEqual(bad, [], '#/' + h);
  }
}, {user: ''});
t('電腦：直接打字、Enter 存檔、Esc 關掉', async p => {
  await p.click('[data-k=add]'); await p.waitForTimeout(80); assert.equal(await p.locator('.pad').isVisible(), false); await p.keyboard.type('120*3'); await sees(p, '.sheet output', '= 360 元'); await p.click('.kind.out'); await sees(p, '.tag.out', '360');
  await p.click('.item'); await p.waitForTimeout(80); await p.fill('.sheet .amt', '400'); await p.press('.sheet .amt', 'Enter'); await sees(p, '.tag.out', '400'); await p.click('.item'); await p.keyboard.press('Escape'); await p.waitForSelector('dialog', {state: 'detached'});
  await go(p, 'go'); await p.click('.addplace'); await p.fill('.sheet [placeholder*=KTV]', '看展'); await p.press('.sheet [placeholder*=KTV]', 'Enter'); assert.equal(await p.evaluate(() => document.activeElement.placeholder), '450'); await p.keyboard.type('350'); await p.keyboard.press('Enter'); await sees(p, '.place', '看展');
}, {on: DESK});

(async () => {
  const srv = spawn('python3', [path.join(__dirname, 'dev.py'), String(PORT)], {stdio: ['ignore', 'pipe', 'inherit']}); await new Promise(r => srv.stdout.once('data', r));
  const b = await chromium.launch({env: {...process.env, LC_ALL: 'C.UTF-8'}}), todo = list.filter(x => x.name.includes(only)).map((x, i) => ({...x, id: x.user ?? 'test' + i})), bad = []; let done = 0;
  const run = async x => {
    const noise = [], open = async () => {
      const c = await b.newContext({...(x.on || PHONE), deviceScaleFactor: 1, locale: 'zh-TW', timezoneId: 'Asia/Taipei', acceptDownloads: true, serviceWorkers: x.sw ? 'allow' : 'block'}); if (x.id) await c.addCookies([{name: 'on4g_sso', value: 'u-' + x.id, url: URL_}]);
      const p = await c.newPage(); p.setDefaultTimeout(4000); p.who = x.id; await p.clock.setFixedTime(NOW); p.on('pageerror', e => noise.push('頁面錯誤 ' + e.message)); p.on('console', m => m.type() === 'error' && !x.noise?.test(m.text()) && noise.push('console ' + m.text()));
      await p.goto(URL_); await p.waitForSelector('#main .view'); return [p, c];
    };
    const [p, c] = await open(), all = [c];
    try { await x.fn(p, c, async () => { const [q, d] = await open(); all.push(d); return q; }); if (await p.locator('#main .view').count()) await fits(p, '結束時'); assert.deepEqual(noise, []); done++; }
    catch (e) { bad.push(`✗ ${x.name}\n    ${e.message.split('\n').filter((l, i) => i < 5 || /intercepts/.test(l)).slice(0, 7).join('\n    ')}`); await p.screenshot({path: path.join(require('node:os').tmpdir(), `bujiu-${x.id || 'demo'}.png`)}).catch(() => {}); }
    await Promise.all(all.map(c => c.close()));
  };
  await Promise.all(Array.from({length: 6}, async () => { for (let x; (x = todo.shift());) await run(x); }));
  await b.close(); srv.kill(); console.log(bad.join('\n') + (bad.length ? '\n' : '') + `${done} 通過，${bad.length} 失敗`); process.exit(bad.length ? 1 : 0);
})();
