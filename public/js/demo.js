// 沒登入時看到的示範資料：一個大學生最近一百天的帳。每次打開都從今天往回推，不會存起來。
import {addDays, addMonths} from './calc.js?v={v}';

export function demo(today) {
  let seed = 20261223, n = 0;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, one = l => l[Math.floor(rnd() * l.length)], id = p => p + String(++n).padStart(8, '0');
  const entries = [], add = (kind, cat, amount, note, ago, o = {}) => { const e = {id: id('d'), kind, cat, amount, note, date: addDays(today, -ago), outing: '', place: '', rec: '', at: n, ...o}; entries.push(e); return e; };
  const meals = [['便當', 95], ['滷肉飯和燙青菜', 75], ['鍋燒意麵', 80], ['水餃', 70], ['牛肉麵', 140], ['早餐店', 55], ['超商微波', 89], ['義大利麵', 130]];
  const teas = [['青茶', 35], ['珍奶', 60], ['冬瓜檸檬', 50], ['美式', 45], ['四季春', 35]];
  const outs = [[['fun', 380, 'KTV'], ['drink', 65, 'KTV 前買的飲料']], [['food', 420, '火鍋']], [['fun', 320, '看電影'], ['food', 130, '爆米花']], [['food', 360, '熱炒，慶祝考完']], [['food', 210, '逛夜市']], [['fun', 150, '打羽球'], ['drink', 55, '打完球的飲料']], [['food', 180, '咖啡廳趕報告']], [['food', 650, '生日聚餐']], [['shop', 390, '一起團購']], [['food', 240, '拉麵']]];
  const places = [{id: id('p'), name: '唱 KTV', cost: 450, yearly: 12, cat: 'fun', at: 1}, {id: id('p'), name: '墾丁兩天一夜', cost: 2400, yearly: 4, cat: 'move', at: 2}, {id: id('p'), name: '演唱會', cost: 3200, yearly: 2, cat: 'fun', at: 3}];
  for (let ago = 99; ago >= 0; ago--) {
    if (rnd() < 0.86) { const [t, a] = one(meals); add('solo', 'food', a, t, ago); }
    if (rnd() < 0.42) { const [t, a] = one(teas); add('solo', 'drink', a, t, ago); }
    if (ago % 9 === 4) add('solo', 'gas', 100 + Math.round(rnd() * 5) * 10, '機車加油', ago);
    if (ago % 23 === 11) add('solo', 'shop', 260 + Math.round(rnd() * 30) * 10, one(['洗髮精和日用品', '衣服', '課本']), ago);
    if (ago === 46) { const a = add('out', 'move', 640, '墾丁車錢', ago, {place: places[1].id}); add('out', 'other', 900, '民宿', ago, {outing: a.id, place: places[1].id}); add('out', 'food', 720, '兩天吃的', ago, {outing: a.id, place: places[1].id}); }
    else if (ago % 5 === 1) { const list = one(outs), k = list[0][2] === 'KTV' ? {place: places[0].id} : {}; let first; for (const [c, a, t] of list) { const e = add('out', c, a + Math.round((rnd() - .4) * 6) * 10, t, ago, {...k, outing: first?.id || ''}); first ||= e; } }
  }
  const last = day => { const d = today.slice(0, 8) + day; return d <= today ? d : addMonths(d, -1); }, back = (day, k) => addMonths(last(day), -k);
  const recs = [
    {id: id('r'), kind: 'in', name: '家裡給的', amount: 8000, cat: '', every: 1, start: back('01', 2), nth: 1, total: 0, stop: ''},
    {id: id('r'), kind: 'in', name: '打工', amount: 6400, cat: '', every: 1, start: back('05', 2), nth: 1, total: 0, stop: ''},
    {id: id('r'), kind: 'solo', name: '手機分期', amount: 1290, cat: 'inst', every: 1, start: back('08', 2), nth: 5, total: 24, stop: ''},
    {id: id('r'), kind: 'solo', name: 'Claude', amount: 650, cat: 'llm', every: 1, start: back('12', 2), nth: 1, total: 0, stop: ''},
    {id: id('r'), kind: 'solo', name: 'YT Premium', amount: 199, cat: 'net', every: 1, start: back('03', 2), nth: 1, total: 0, stop: ''},
    {id: id('r'), kind: 'solo', name: '手機月租', amount: 399, cat: 'net', every: 1, start: back('20', 2), nth: 1, total: 0, stop: ''}];
  return {entries, recs, places, cats: [], set: {saving: 1000, living: null, adhoc: null}};
}
