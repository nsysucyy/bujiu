// 全部的算法都在這裡：純函式、不碰畫面。定義看 docs/design.md，測試看 test/calc.test.mjs。
// 日期一律是 'YYYY-MM-DD' 字串（使用者手機上的日期），可以直接比大小。

export const MAX = 99_999_999, NEAR = 0.85;
const pad = n => String(n).padStart(2, '0');
const utc = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const str = t => { const d = new Date(t); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const sum = (l, f = x => x) => l.reduce((s, x) => s + f(x), 0);

export const addDays = (d, n) => str(utc(d) + n * 864e5);
export const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
export const monthOf = d => d.slice(0, 7);
/** 這一天在哪一週：星期一到星期日 */
export function weekOf(d) { const from = addDays(d, -((new Date(utc(d)).getUTCDay() + 6) % 7)); return [from, addDays(from, 6)]; }
export const monthEnd = m => str(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0));
export function addMonths(d, n) { // 31 號遇到小月就用月底
  const m = str(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1 + n, 1)).slice(0, 7), last = monthEnd(m);
  return m + '-' + pad(Math.min(+d.slice(8, 10), +last.slice(8, 10)));
}

/** 記一筆的鍵盤：'1200÷4+35' → 335。打到一半也先算出目前的數；算不出正整數就回 null。 */
export function evalExpr(s) {
  s = String(s).replace(/[+\-×÷]+$/, '');
  if (!/^\d+([+\-×÷]\d+)*$/.test(s)) return null;
  const terms = s.match(/[+-]?[^+-]+/g).map(t => {
    const p = t.replace(/^[+-]/, '').split(/([×÷])/);
    let v = +p[0];
    for (let i = 1; i < p.length; i += 2) v = p[i] === '×' ? v * p[i + 1] : v / p[i + 1];
    return t[0] === '-' ? -v : v;
  });
  const v = Math.round(sum(terms));
  return Number.isFinite(v) && v > 0 && v <= MAX ? v : null;
}

export const live = es => es.filter(e => !e.skip);
const manual = es => live(es).filter(e => !e.rec);
const firstDay = es => es.reduce((m, e) => e.date < m ? e.date : m, '9999');

/** 同一次出門的好幾筆＝一局。日期用最早那筆。 */
export function outings(es) {
  const by = new Map();
  for (const e of live(es)) if (e.kind === 'out') { const k = e.outing || e.id; by.has(k) ? by.get(k).push(e) : by.set(k, [e]); }
  return [...by].map(([id, items]) => ({id, items, date: firstDay(items), total: sum(items, e => e.amount), place: items.find(e => e.place)?.place || ''}));
}

const stat = (l, f) => { const total = sum(l, f); return {count: l.length, total, avg: l.length ? total / l.length : null}; };

function split(es, from, to) {
  const inside = x => x.date >= from && x.date <= to, mine = live(es).filter(e => e.kind === 'solo' && inside(e));
  const outs = outings(es).filter(inside), daily = mine.filter(e => !e.rec), fixed = sum(mine.filter(e => e.rec), e => e.amount);
  const solo = stat(daily, e => e.amount);
  return {outs, daily, mine, out: stat(outs, o => o.total), solo: {...solo, fixed, all: solo.total + fixed}};
}

/** 價目牌：一個不揪多少錢、一次好爽喔多少錢。近 90 天沒有就看全部。 */
export function prices(es, today, days = 90) {
  const near = split(es, addDays(today, 1 - days), today), all = split(es, '', today), pick = k => near[k].count ? near[k] : all[k];
  return {out: pick('out'), solo: pick('solo')};
}

/** 比一比：一段期間內，跟別人和自己各花多少、各類別一次多少。 */
export function compare(es, from, to) {
  const {outs, daily, mine, out, solo} = split(es, from, to), cats = new Map();
  const at = c => { if (!cats.has(c)) cats.set(c, {cat: c, o: [], s: [], fixed: 0}); return cats.get(c); };
  for (const o of outs) {
    const by = new Map();
    for (const e of o.items) by.set(e.cat, (by.get(e.cat) || 0) + e.amount);
    for (const [c, v] of by) at(c).o.push(v);
  }
  for (const e of daily) at(e.cat).s.push(e.amount);
  for (const e of mine) if (e.rec) at(e.cat).fixed += e.amount;
  const list = [...cats.values()].map(({cat, o, s, fixed}) => ({cat, out: o.length ? stat(o) : null, solo: s.length ? stat(s) : null, fixed}));
  const spent = c => (c.out?.total || 0) + (c.solo?.total || 0) + c.fixed;
  list.sort((a, b) => !!(b.out && b.solo) - !!(a.out && a.solo) || spent(b) - spent(a));
  const d = out.avg != null && solo.avg != null ? Math.round(out.avg) - Math.round(solo.avg) : null;
  return {out, solo, cats: list, diff: d == null ? null : Math.abs(d), dearer: d == null ? null : d > 0 ? 'out' : d < 0 ? 'solo' : 'same'};
}

/** 最近 n 個月，每個月跟別人、自己（含固定）各花多少。 */
export function months(es, today, n) {
  const list = Array.from({length: n}, (_, i) => ({month: monthOf(addMonths(monthOf(today) + '-01', i + 1 - n)), out: 0, solo: 0, income: 0})), by = Object.fromEntries(list.map(m => [m.month, m]));
  for (const o of outings(es)) if (by[monthOf(o.date)]) by[monthOf(o.date)].out += o.total;
  for (const e of live(es)) { const m = by[monthOf(e.date)]; if (m && e.kind === 'solo') m.solo += e.amount; if (m && e.kind === 'in') m.income += e.amount; }
  return list;
}

// ---- 固定支出與固定收入 ----

/** 第 k 次的日期。unit 是 'w' 就是每 every 週，沒寫是每 every 個月 */
const weekly = r => r.unit === 'w', nthDate = (r, k) => weekly(r) ? addDays(r.start, k * r.every * 7) : addMonths(r.start, k * r.every);

/** 這個固定項目在 from～to 之間會扣款的日期 */
export function occurrences(r, from, to) {
  const l = [];
  for (let k = 0; k < 2400; k++) {
    const d = nthDate(r, k);
    if (d > to || (r.total && r.nth + k > r.total) || (r.stop && d > r.stop)) break;
    if (d >= from) l.push(d);
  }
  return l;
}
/** 今天之後的下一次，沒有就是空字串 */
export const upcoming = (r, today) => occurrences(r, addDays(today, 1), weekly(r) ? addDays(today, r.every * 7) : addMonths(today, r.every + 1))[0] || (r.start > today && !r.stop ? r.start : '');
export const active = (r, today) => !!upcoming(r, today);
/** 換算成一個月：一年 52 週、12 個月 */
export const perMonth = r => Math.round(weekly(r) ? r.amount * 52 / 12 / r.every : r.amount / r.every);

/** 已經到期、還沒記進帳本的固定項目。id 帶年月（每週的帶到日），所以重跑或兩台裝置同時跑都不會重複。 */
export function due(recs, es, today) {
  const have = new Set(es.map(e => e.id)), l = [];
  for (const r of recs) for (const date of occurrences(r, r.start, today)) {
    const id = r.id + '.' + date.slice(0, 4) + date.slice(5, 7) + (weekly(r) ? date.slice(8) : '');
    if (!have.has(id)) l.push({id, kind: r.kind, amount: r.amount, date, cat: r.cat, note: r.name, outing: '', place: '', rec: r.id, at: utc(date)});
  }
  return l;
}

/** 停用的恢復：從今天之後的下一次開始，中間停掉的不補 */
export function resume(r, today) {
  let k = 0; while (nthDate(r, k) <= today) k++;
  return {...r, start: nthDate(r, k), nth: r.total ? r.nth + k : r.nth, stop: ''};
}

/** 改週期或日期：跟「每週」有關的，自動記帳的 id 會不一樣，照新的重算會把過去重複記一遍，所以從下一次才開始用新的 */
export function revise(old, r, today) {
  const same = weekly(old) === weekly(r) && old.every === r.every && old.start === r.start;
  return same || !(weekly(old) || weekly(r)) ? r : {...resume(r, today), stop: r.stop};
}

/** 分期繳到第幾期 */
export function progress(r, today) {
  const all = occurrences(r, r.start, '9999-12-31'), paid = r.nth - 1 + all.filter(d => d <= today).length, left = r.total - paid;
  return {paid, total: r.total, left, owe: left * r.amount, last: all.at(-1) || ''};
}

// ---- 預算 ----

/** 平常自己一天花多少：近 60 天，不含固定支出和想去的地方。不到 7 天的資料不估。 */
export function daily(es, today) {
  const l = manual(es).filter(e => e.date <= today); if (!l.length) return null;
  const first = firstDay(l), back = addDays(today, -59), from = first > back ? first : back, days = daysBetween(from, today) + 1;
  return days < 7 ? null : {days, perDay: sum(l.filter(e => e.kind === 'solo' && !e.place && e.date >= from), e => e.amount) / days};
}

function monthlyIncome(s, today) {
  const recs = s.recs.filter(r => r.kind === 'in' && active(r, today));
  if (recs.length) return {income: sum(recs, perMonth), incomeFrom: 'rec'};
  const l = manual(s.entries), got = l.filter(e => e.kind === 'in'); if (!got.length) return {income: null, incomeFrom: null};
  const from = monthOf(addMonths(monthOf(today) + '-01', -2)), first = monthOf(firstDay(l)), start = first > from ? first : from;
  const n = (+today.slice(0, 4) - +start.slice(0, 4)) * 12 + +today.slice(5, 7) - +start.slice(5, 7) + 1;
  const total = sum(got.filter(e => monthOf(e.date) >= start && monthOf(e.date) <= monthOf(today)), e => e.amount);
  return total ? {income: Math.round(total / n), incomeFrom: 'avg'} : {income: null, incomeFrom: null};
}

/** 每個月可以撥去玩的錢，和它怎麼來的 */
export function pool(s, today) {
  const inc = monthlyIncome(s, today), d = daily(s.entries, today), auto = s.set.living == null;
  const saving = s.set.saving || 0, fixed = sum(s.recs.filter(r => r.kind === 'solo' && active(r, today)), perMonth), living = auto ? Math.round((d?.perDay || 0) * 30) : s.set.living;
  return {...inc, saving, fixed, living, livingAuto: auto, livingDays: auto && d ? d.days : 0, fun: inc.income == null ? null : inc.income - saving - fixed - living};
}

/** 頻率用「一年幾次」存；按加減就在這些刻度上移動 */
export const LADDER = [0, 1, 2, 4, 6, 12, 24, 36, 48, 60, 72, 96, 120, 144, 180, 240, 360];
const WORDS = {0: '先不去', 1: '一年 1 次', 2: '半年 1 次', 4: '三個月 1 次', 6: '兩個月 1 次', 360: '每天 1 次'};
export const step = (y, dir) => (dir > 0 ? LADDER.find(x => x > y) : LADDER.findLast(x => x < y)) ?? y;
export const freqText = y => WORDS[y] ?? `每月 ${Math.round(y / 12)} 次`;
const snap = y => LADDER.reduce((a, b) => Math.abs(b - y) < Math.abs(a - y) ? b : a);

/** 臨時被揪：沒掛在「想去的地方」的局。一次多少、多常，都從近 90 天的紀錄算。 */
export function adhoc(s, today) {
  const from = addDays(today, -89), l = outings(s.entries).filter(o => !o.place && o.date <= today), near = l.filter(o => o.date >= from);
  if (!l.length) return {cost: 0, yearly: s.set.adhoc ?? 0, auto: s.set.adhoc == null, n: 0};
  const first = firstDay(manual(s.entries)), days = Math.max(7, daysBetween(first > from ? first : from, today) + 1), use = near.length ? near : l;
  return {cost: Math.round(stat(use, o => o.total).avg), yearly: s.set.adhoc ?? snap(near.length / days * 360), auto: s.set.adhoc == null, n: near.length};
}

const cost = (r, y = r.yearly) => r.cost * y / 12;

/** 照這個頻率去會不會爆、每個地方最多可以多頻繁、爆了改哪一個 */
export function plan(s, today) {
  const p = pool(s, today), a = adhoc(s, today), fun = p.fun;
  const rows = [{id: 'adhoc', name: '臨時被揪', ...a}, ...s.places].map(r => ({...r, month: Math.round(cost(r))})), total = Math.round(sum(rows, r => cost(r)));
  for (const r of rows) r.max = fun == null ? null : LADDER.findLast(y => total - cost(r) + cost(r, y) <= fun) ?? null;
  const state = fun == null ? 'none' : fun <= 0 ? 'broke' : total > fun ? 'pop' : total >= fun * NEAR ? 'near' : 'ok';
  const fixes = state !== 'pop' ? [] : rows.filter(r => r.max != null && r.max < r.yearly).map(r => ({id: r.id, name: r.name, from: r.yearly, to: r.max, save: Math.round(cost(r) - cost(r, r.max))})).sort((x, y) => x.save - y.save || y.to - x.to).slice(0, 2);
  return {...p, total, left: fun == null ? null : fun - total, ratio: fun > 0 ? total / fun : null, state, rows, fixes};
}

/** 這個月：還能被揪幾次、會不會爆 */
export function monthStatus(s, today) {
  const m = monthOf(today), end = monthEnd(m), l = live(s.entries).filter(e => monthOf(e.date) === m), next = addDays(today, 1);
  const coming = k => sum(s.recs.filter(r => r.kind === k), r => occurrences(r, next, end).length * r.amount);
  const income = sum(l.filter(e => e.kind === 'in'), e => e.amount) + coming('in'), spent = sum(l.filter(e => e.kind !== 'in'), e => e.amount), fixedNext = coming('solo');
  const daysLeft = daysBetween(today, end), perDay = s.set.living != null ? s.set.living / 30 : daily(s.entries, today)?.perDay || 0, reserve = Math.round(perDay * daysLeft);
  const base = {income, spent, fixedNext, daysLeft, reserve}; if (!income) return {...base, state: 'none', left: null, times: null, ratio: null};
  const cap = income - (s.set.saving || 0), left = cap - spent - fixedNext - reserve, avg = prices(s.entries, today).out.avg, ratio = cap > 0 ? (cap - left) / cap : 9;
  return {...base, left, ratio, times: avg ? Math.max(0, Math.floor(left / avg)) : null, state: left < 0 ? 'pop' : ratio >= NEAR ? 'near' : 'ok'};
}

/** 一個想去的地方：實際去了幾次、平均多少、這個月去了幾次 */
export function visits(es, place, today) {
  const by = new Map();
  for (const e of live(es)) if (e.place === place && e.kind !== 'in') { const k = e.outing || e.id, v = by.get(k) || {total: 0, date: e.date}; v.total += e.amount; if (e.date < v.date) v.date = e.date; by.set(k, v); }
  const l = [...by.values()];
  return {n: l.length, avg: l.length ? Math.round(stat(l, v => v.total).avg) : null, month: l.filter(v => monthOf(v.date) === monthOf(today)).length, last: l.reduce((m, v) => v.date > m ? v.date : m, '')};
}

const KIND = {out: '不揪', solo: '好爽喔', in: '收入'};
export function toCSV(es, catName) {
  const cell = v => { v = String(v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return /[",\r\n]/.test(v) ? '"' + v.replaceAll('"', '""') + '"' : v; };
  const rows = live(es).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.at - b.at).map(e => [e.date, KIND[e.kind], e.kind === 'in' ? '' : catName(e.cat), e.amount, e.note].map(cell).join(','));
  return '\ufeff' + ['日期,種類,類別,金額,備註', ...rows].join('\r\n') + '\r\n';
}
