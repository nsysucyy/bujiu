// node --test test/calc.test.mjs
import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../public/js/calc.js';

const eq = assert.deepEqual, T = '2026-12-23';
let n = 0;
const e = (kind, amount, date, o = {}) => ({id: 'e' + ++n, kind, amount, date, cat: 'food', note: '', outing: '', place: '', rec: '', at: n, ...o});
const out = (a, d, o) => e('out', a, d, o), solo = (a, d, o) => e('solo', a, d, o), inc = (a, d, o) => e('in', a, d, {cat: '', ...o});
const rec = o => ({id: 'r' + ++n, kind: 'solo', name: 'x', amount: 100, cat: 'net', every: 1, start: '2026-12-05', nth: 1, total: 0, stop: '', ...o});
const place = o => ({id: 'p' + ++n, name: 'x', cost: 500, yearly: 12, cat: 'fun', at: n, ...o});
const S = o => ({entries: [], recs: [], places: [], set: {}, ...o});

test('日期：月底、跨年、閏年', () => {
  eq(C.addMonths('2026-01-31', 1), '2026-02-28');
  eq(C.addMonths('2026-01-31', 2), '2026-03-31');
  eq(C.addMonths('2027-12-31', 2), '2028-02-29');
  eq(C.addMonths('2026-12-05', 1), '2027-01-05');
  eq(C.addMonths('2026-01-15', -2), '2025-11-15');
  eq(C.addDays('2026-12-31', 1), '2027-01-01');
  eq(C.addDays('2026-03-01', -1), '2026-02-28');
  eq(C.daysBetween('2026-12-01', '2026-12-23'), 22);
  eq(C.monthEnd('2028-02'), '2028-02-29');
});

test('鍵盤算式：先乘除後加減、四捨五入、打到一半也算得出來', () => {
  eq(C.evalExpr('380'), 380);
  eq(C.evalExpr('1200÷4'), 300);
  eq(C.evalExpr('1000÷3'), 333);
  eq(C.evalExpr('65+120'), 185);
  eq(C.evalExpr('100+300÷3'), 200);
  eq(C.evalExpr('55×2+30'), 140);
  eq(C.evalExpr('500-120'), 380);
  eq(C.evalExpr('1200÷'), 1200);
  eq(C.evalExpr('0050'), 50);
  for (const bad of ['', '÷', '0', '5÷0', '30-50', 'abc', '1e9', '÷5']) eq(C.evalExpr(bad), null, bad);
  eq(C.evalExpr('99999999'), 99999999);
  eq(C.evalExpr('100000000'), null, '超過上限');
});

test('同一局的好幾筆算一個不揪', () => {
  const a = out(450, '2026-12-20'), es = [a, out(500, '2026-12-20', {outing: a.id, cat: 'gas'}), out(65, '2026-12-20', {outing: a.id, cat: 'drink'}), out(385, '2026-12-10')];
  const p = C.prices(es, T);
  eq([p.out.count, p.out.total, p.out.avg], [2, 1400, 700]);
});

test('固定支出算進自己的總額，不算進一次平均', () => {
  const p = C.prices([solo(100, T), solo(60, T), solo(1290, '2026-12-05', {rec: 'r', cat: 'inst'})], T);
  eq([p.solo.count, p.solo.avg, p.solo.total, p.solo.fixed, p.solo.all], [2, 80, 160, 1290, 1450]);
});

test('價錢看近 90 天；90 天內沒有才看全部；完全沒有就是 null', () => {
  eq(C.prices([out(300, '2026-12-01'), out(9000, '2026-01-01')], T).out.avg, 300);
  eq(C.prices([out(300, '2026-09-25')], T).out.avg, 300);
  eq(C.prices([out(900, '2026-01-01')], T).out.avg, 900);
  eq(C.prices([], T).out.avg, null);
  eq(C.prices([solo(30, T)], T).out.avg, null);
});

test('刪掉的自動帳（skip）和收入都不算花費', () => {
  const p = C.prices([solo(100, T, {skip: true}), inc(9000, T), out(200, T, {skip: true}), solo(50, T)], T);
  eq([p.solo.count, p.solo.all, p.out.count], [1, 50, 0]);
});

test('比一比：哪個貴、貴多少、各類別', () => {
  const a = out(400, '2026-12-20'), r = C.compare([a, out(100, '2026-12-20', {outing: a.id, cat: 'drink'}), out(300, '2026-12-12'),
    solo(90, '2026-12-11'), solo(110, '2026-12-13'), solo(50, '2026-12-13', {cat: 'drink'}), solo(650, '2026-12-12', {cat: 'llm', rec: 'r'}), solo(999, '2026-11-30')], '2026-12-01', '2026-12-31');
  eq([r.dearer, r.out.avg, Math.round(r.solo.avg), r.diff], ['out', 400, 83, 317]);
  eq([r.out.total, r.solo.all, r.solo.fixed], [800, 900, 650]);
  const c = Object.fromEntries(r.cats.map(x => [x.cat, x]));
  eq([c.food.out.avg, c.food.out.count, c.food.solo.avg], [350, 2, 100]);
  eq([c.drink.out.avg, c.drink.solo.avg], [100, 50]);
  eq([c.llm.out, c.llm.solo, c.llm.fixed], [null, null, 650]);
  eq(r.cats[0].cat, 'food', '兩邊都有的排前面，花最多的先');
});

test('比一比：自己比較貴、只有一邊、一樣貴', () => {
  eq(C.compare([out(50, T), solo(200, T)], T, T).dearer, 'solo');
  eq(C.compare([solo(200, T)], T, T).dearer, null);
  eq(C.compare([out(200, T), solo(200, T)], T, T).dearer, 'same');
});

test('每個月的趨勢：沒花錢的月份也要有', () => {
  const m = C.months([out(300, '2026-12-01'), solo(100, '2026-10-05'), solo(199, '2026-10-03', {rec: 'r'}), inc(8000, '2026-12-05')], T, 3);
  eq(m, [{month: '2026-10', out: 0, solo: 299, income: 0}, {month: '2026-11', out: 0, solo: 0, income: 0}, {month: '2026-12', out: 300, solo: 0, income: 8000}]);
});

test('固定支出：到期的自動補記，不重複、不提早', () => {
  const r = rec({id: 'yt', start: '2026-10-31', amount: 199});
  const d = C.due([r], [], T);
  eq(d.map(x => [x.id, x.date, x.amount, x.kind, x.cat, x.rec]), [['yt.202610', '2026-10-31', 199, 'solo', 'net', 'yt'], ['yt.202611', '2026-11-30', 199, 'solo', 'net', 'yt']]);
  eq(C.due([r], d, T), []);
  eq(C.due([r], [{...d[0], skip: true}, d[1]], T), [], '刪掉的不會再長回來');
  eq(C.due([rec({start: '2027-01-05'})], [], T), []);
});

test('固定支出：停用後不再記、分期到最後一期就停、一年一次', () => {
  eq(C.due([rec({start: '2026-09-05', stop: '2026-11-01'})], [], T).map(x => x.date), ['2026-09-05', '2026-10-05']);
  eq(C.due([rec({start: '2026-10-05', nth: 23, total: 24})], [], T).map(x => x.date), ['2026-10-05', '2026-11-05']);
  eq(C.due([rec({start: '2025-12-20', every: 12})], [], T).map(x => x.date), ['2025-12-20', '2026-12-20']);
  eq(C.due([rec({kind: 'in', cat: '', start: '2026-12-05', amount: 8000})], [], T)[0].kind, 'in');
});

test('改扣款日不會在同一個月多記一筆', () => {
  const r = rec({id: 'a', start: '2026-12-05'}), got = C.due([r], [], T);
  eq(C.due([{...r, start: '2026-12-07'}], got, T), []);
});

test('分期進度：第幾期、還剩多少、到什麼時候', () => {
  const p = C.progress(rec({start: '2026-12-05', nth: 7, total: 24, amount: 1290}), T);
  eq(p, {paid: 7, total: 24, left: 17, owe: 21930, last: '2028-05-05'});
  eq(C.progress(rec({start: '2027-01-05', nth: 1, total: 3}), T).paid, 0);
  eq(C.progress(rec({start: '2026-10-05', nth: 23, total: 24}), T), {paid: 24, total: 24, left: 0, owe: 0, last: '2026-11-05'});
});

test('平常自己花：不含固定和想去的地方；資料不到 7 天不亂估', () => {
  eq(C.daily([solo(700, '2026-12-20')], T), null);
  const d = C.daily([solo(1000, '2026-12-04'), solo(1000, T), solo(5000, T, {rec: 'r'}), solo(5000, T, {place: 'p'}), out(5000, T)], T);
  eq(d, {days: 20, perDay: 100});
  eq(C.daily([solo(6000, '2026-11-01'), solo(9999, '2026-01-01')], T).perDay, 100, '只看近 60 天');
  eq(C.daily([solo(10, T), solo(1, '2026-01-01', {rec: 'r'})], T), null, '自動記的舊帳不能拿來當開始日');
});

test('可以撥的預算：收入 − 想存 − 固定 − 平常自己花', () => {
  const s = S({recs: [rec({kind: 'in', amount: 12000}), rec({amount: 1290, nth: 7, total: 24}), rec({amount: 1200, every: 12}), rec({amount: 500, stop: '2026-12-10'}), rec({amount: 777, start: '2026-10-05', nth: 23, total: 24})], set: {saving: 1000, living: 4500}});
  eq(C.pool(s, T), {income: 12000, incomeFrom: 'rec', saving: 1000, fixed: 1390, living: 4500, livingAuto: false, livingDays: 0, fun: 5110});
});

test('沒有固定收入就用最近幾個月的收入平均；完全沒有就說不知道', () => {
  const p = C.pool(S({entries: [inc(9000, '2026-11-05'), inc(3000, '2026-12-05'), solo(10, '2026-11-01')]}), T);
  eq([p.income, p.incomeFrom], [6000, 'avg']);
  const q = C.pool(S(), T); eq([q.income, q.fun], [null, null]);
});

test('頻率階梯和說法', () => {
  eq(C.step(12, 1), 24); eq(C.step(12, -1), 6); eq(C.step(0, -1), 0); eq(C.step(360, 1), 360); eq(C.step(50, 1), 60); eq(C.step(50, -1), 48);
  eq([0, 1, 2, 4, 6, 12, 48, 360].map(C.freqText), ['先不去', '一年 1 次', '半年 1 次', '三個月 1 次', '兩個月 1 次', '每月 1 次', '每月 4 次', '每天 1 次']);
});

test('臨時被揪：只算沒掛在清單上的局，頻率換算成每月', () => {
  const es = [];
  for (let i = 0; i < 9; i++) es.push(out(200, C.addDays(T, -i * 10 - 1)));
  es.push(out(2400, '2026-12-01', {place: 'kt'}), solo(10, C.addDays(T, -89)));
  eq(C.adhoc(S({entries: es}), T), {cost: 200, yearly: 36, auto: true, n: 9});
  eq(C.adhoc(S({entries: es, set: {adhoc: 72}}), T).yearly, 72);
  eq(C.adhoc(S(), T), {cost: 0, yearly: 0, auto: true, n: 0});
});

const rich = (o = {}) => S({recs: [rec({kind: 'in', amount: 10000})], set: {living: 5000, saving: 0}, ...o}); // 可以撥 5000

test('計畫：沒爆、快爆、爆', () => {
  eq(C.plan(rich({places: [place({cost: 1000, yearly: 24})]}), T).state, 'ok');
  eq(C.plan(rich({places: [place({cost: 1100, yearly: 48})]}), T).state, 'near');
  const p = C.plan(rich({places: [place({cost: 1000, yearly: 72})]}), T);
  eq([p.state, p.total, p.left, p.ratio], ['pop', 6000, -1000, 1.2]);
  eq(C.plan(rich({places: [place({cost: 1000, yearly: 60})]}), T).state, 'near', '剛好用完不算爆');
  eq(C.plan(S({places: [place()]}), T).state, 'none', '沒填收入不能亂講');
  eq(C.plan(rich({set: {living: 12000}, places: [place()]}), T).state, 'broke');
});

test('每個地方最多可以去到多頻繁', () => {
  const p = C.plan(rich({places: [place({id: 'ktv', cost: 500, yearly: 24}), place({id: 'trip', cost: 6000, yearly: 4})]}), T);
  eq(p.total, 3000);
  const m = Object.fromEntries(p.rows.map(r => [r.id, r.max]));
  eq([m.ktv, m.trip], [72, 6]);
  const q = C.plan(rich({places: [place({id: 'a', cost: 6000, yearly: 12}), place({id: 'b', cost: 100, yearly: 12})]}), T);
  eq(q.rows.find(r => r.id === 'b').max, null, '別的地方已經爆了，這個不去也沒用');
});

test('爆了會建議改哪一個，改了真的不會爆', () => {
  const s = rich({places: [place({id: 'ktv', name: 'KTV', cost: 500, yearly: 96}), place({id: 'trip', cost: 6000, yearly: 4})]}), p = C.plan(s, T);
  eq(p.state, 'pop'); assert.ok(p.fixes.length >= 1 && p.fixes.length <= 2);
  for (const f of p.fixes) { const after = {...s, places: s.places.map(x => x.id === f.id ? {...x, yearly: f.to} : x)}; assert.notEqual(C.plan(after, T).state, 'pop', f.id); }
  eq(C.plan(rich({places: [place({cost: 20000, yearly: 12}), place({cost: 20000, yearly: 12})]}), T).fixes, [], '改一個不夠就不要亂建議');
});

test('這個月還能被揪幾次', () => {
  const s = S({
    entries: [inc(12000, '2026-12-05', {rec: 'pay'}), out(300, '2026-12-10'), solo(2000, '2026-12-11'), solo(199, '2026-12-03', {rec: 'yt'})],
    recs: [rec({id: 'pay', kind: 'in', amount: 12000}), rec({id: 'yt', amount: 199, start: '2026-12-03'}), rec({id: 'ph', amount: 1290, start: '2026-12-28'})], set: {saving: 1000, living: 3000}});
  const m = C.monthStatus(s, T);
  eq([m.income, m.spent, m.fixedNext, m.daysLeft, m.reserve], [12000, 2499, 1290, 8, 800]);
  eq([m.left, m.times, m.state], [12000 - 1000 - 2499 - 1290 - 800, 21, 'ok']);
});

test('這個月：還沒入帳的薪水也算；超過就是爆；沒收入就不判斷', () => {
  eq(C.monthStatus(S({recs: [rec({kind: 'in', amount: 9000, start: '2026-12-31'})], set: {living: 0}}), T).left, 9000);
  const m = C.monthStatus(S({entries: [inc(1000, T), out(1500, T)], set: {living: 0}}), T);
  eq([m.state, m.left, m.times], ['pop', -500, 0]);
  eq(C.monthStatus(S({entries: [out(1500, T)]}), T).state, 'none');
});

test('想去的地方：實際去了幾次、實際平均', () => {
  const a = out(500, '2026-12-02', {place: 'k'}), es = [a, out(100, '2026-12-02', {place: 'k', outing: a.id}), solo(400, '2026-11-02', {place: 'k'}), out(9, T)];
  eq(C.visits(es, 'k', T), {n: 2, avg: 500, month: 1, last: '2026-12-02'});
  eq(C.visits(es, 'zz', T), {n: 0, avg: null, month: 0, last: ''});
});

test('匯出 CSV：逗號、引號、換行、公式都不會出事', () => {
  const csv = C.toCSV([out(380, '2026-12-20', {note: '火鍋, "辣"'}), solo(1, T, {note: '=1+1'}), inc(9, T), solo(5, T, {skip: true})], c => ({food: '飲食'})[c] || '');
  assert.ok(csv.startsWith('\ufeff日期,種類,類別,金額,備註\r\n'));
  assert.ok(csv.includes('2026-12-20,不揪,飲食,380,"火鍋, ""辣"""'));
  assert.ok(csv.includes("'=1+1"));
  assert.ok(csv.includes('收入'));
  eq(csv.trim().split('\r\n').length, 4);
});

test('停用後再恢復：中間停的月份不會補記，之後照原本的日子', () => {
  const r = rec({id: 'n', start: '2026-08-31', stop: '2026-10-05'}), had = C.due([r], [], T);
  eq(had.map(x => x.date), ['2026-08-31', '2026-09-30']);
  const back = C.resume(r, T); eq([back.start, back.stop], ['2026-12-31', '']);
  eq(C.due([back], had, T), []); eq(C.due([back], had, '2027-02-28').map(x => x.date), ['2026-12-31', '2027-01-31', '2027-02-28']);
});

test('每週、每兩週：日期、換算成一個月、下一次', () => { // 2026-12-23 是星期三
  const w = rec({unit: 'w', start: '2026-12-02', amount: 1500}), w2 = rec({unit: 'w', every: 2, start: '2026-12-02', amount: 1500});
  eq(C.due([w], [], '2026-12-23').map(e => [e.id, e.date]), ['02', '09', '16', '23'].map(d => [`${w.id}.202612${d}`, `2026-12-${d}`]));
  eq(C.due([w2], [], '2026-12-23').map(e => e.date), ['2026-12-02', '2026-12-16']);
  eq(C.due([w], C.due([w], [], '2026-12-23'), '2026-12-23'), []);
  eq([C.perMonth(w), C.perMonth(w2)], [6500, 3250]);
  eq([C.upcoming(w, '2026-12-23'), C.upcoming(w2, '2026-12-23'), C.upcoming({...w, stop: '2026-12-23'}, '2026-12-23'), C.upcoming({...w, start: '2027-02-01'}, '2026-12-23')], ['2026-12-30', '2026-12-30', '', '2027-02-01']);
  eq([C.active(w, '2026-12-23'), C.active({...w, stop: '2026-12-23'}, '2026-12-23')], [true, false]);
});

test('每週的收入：這個月照實際次數算，預算照 52÷12 算', () => {
  const pay = rec({kind: 'in', unit: 'w', start: '2026-12-02', amount: 1500}), s = {entries: C.due([pay], [], '2026-12-23'), recs: [pay], places: [], set: {saving: 0, living: 0, adhoc: null}};
  eq(C.monthStatus(s, '2026-12-23').income, 7500); eq(C.pool(s, '2026-12-23').income, 6500);
});

test('改成每週、改回每月、改每週的日期：過去的不會重複記', () => {
  const t = '2026-12-23', m = rec({start: '2026-10-05'}), had = C.due([m], [], t); eq(had.length, 3);
  const w = C.revise(m, {...m, unit: 'w'}, t); eq([w.start, C.due([w], had, t)], ['2026-12-28', []]);
  const {unit, ...back} = w, m2 = C.revise(w, {...back, start: '2026-12-10'}, t); eq([m2.start, C.due([m2], had, t)], ['2027-01-10', []]);
  const moved = C.revise({...w, start: '2026-12-02'}, {...w, start: '2026-12-01'}, t); eq(moved.start, '2026-12-29');
  eq(C.revise({...w, stop: t}, {...w, every: 2, stop: t}, t).stop, t);
  eq(C.revise(m, {...m, start: '2026-10-08'}, t).start, '2026-10-08'); eq(C.revise(w, {...w, amount: 9}, t).start, w.start);
});

test('一週是星期一到星期日', () => { for (const d of ['2026-12-21', '2026-12-23', '2026-12-27']) eq(C.weekOf(d), ['2026-12-21', '2026-12-27']); eq(C.weekOf('2027-01-01'), ['2026-12-28', '2027-01-03']); });
