// 比一比：自己過比較貴，還是跟別人比較貴
import * as C from './calc.js?v={v}';
import {S, today, cat} from './data.js?v={v}';
import {h, icon, money, pick, swap} from './dom.js?v={v}';

const RANGE = [['w', '這週'], ['m', '這個月'], ['q', '近三個月'], ['y', '今年'], ['a', '全部']];
const span = (r, t) => r === 'w' ? C.weekOf(t) : r === 'm' ? [C.monthOf(t) + '-01', C.monthEnd(C.monthOf(t))] : r === 'q' ? [C.addDays(t, -89), t] : r === 'y' ? [t.slice(0, 4) + '-01-01', t] : ['0000-00-00', t];
const pct = (v, max) => (max ? v / max * 100 : 0).toFixed(2) + '%';
/** 刻度取整齊的數字 */
function scale(v, parts = 3) { const raw = Math.max(v, 1) / parts, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= raw), n = Math.ceil(v / step) || 1; return {max: step * n, ticks: Array.from({length: n + 1}, (_, i) => step * i)}; }
const legend = () => h('p', {class: 'legend'}, h('span', {class: 'out'}, '不揪'), h('span', {class: 'solo'}, '好爽喔'));

export function vs() {
  let range = 'q', shown = null; const box = h('div', {class: 'stack wide'});
  const bar = pick('期間', RANGE, range, r => { range = r; draw(); });

  function verdict(r) {
    const a = r.out.avg, b = r.solo.avg, total = r.out.total - r.solo.all;
    if (r.dearer == null) return [h('h2', {class: 'pop'}, '還比不出來'), h('p', {}, a == null && b == null ? '這段時間沒有紀錄。' : a == null ? '這段時間只有自己過的紀錄，記一次不揪就能比。' : '這段時間只有跟別人的紀錄，記一次好爽喔就能比。')];
    const sum = Math.abs(total) < 1 ? '加起來剛好花一樣多。' : (total > 0) === (r.dearer === 'out') || r.dearer === 'same' ? `加起來也是${total > 0 ? '跟別人' : '自己過'}花得多，多了 ${money(Math.abs(total))} 元。` : `但${total > 0 ? '跟別人' : '自己過'}的加起來反而花得多，多了 ${money(Math.abs(total))} 元。`;
    return [h('h2', {class: 'pop'}, {out: '跟別人比較貴', solo: '自己過比較貴', same: '兩邊一樣貴'}[r.dearer]), h('p', {}, r.dearer === 'same' ? `一次都是 ${money(a)} 元。` : `一次多 ${money(r.diff)} 元：不揪 ${money(a)}，好爽喔 ${money(b)}。`, sum), Math.min(r.out.count, r.solo.count) < 3 && h('p', {class: 'dim'}, '有一邊還不到 3 次，先參考就好。')];
  }

  function each(r) { // 兩邊都有的類別才能比：兩個點的距離就是差多少。只有單邊的另外列，不然一個民宿就把別的都壓扁了
    const l = r.cats.filter(c => c.out && c.solo), max = Math.max(0, ...l.flatMap(c => [c.out.avg, c.solo.avg]));
    const only = (k, title) => { const o = r.cats.filter(c => c[k] && !(c.out && c.solo)); return o.length > 0 && h('div', {}, h('dt', {}, title), h('dd', {}, o.map(c => `${cat(c.cat).name} ${money(c[k].avg)}`).join('、'))); };
    if (!r.cats.some(c => c.out || c.solo)) return null;
    return h('section', {class: 'chart'}, h('h3', {}, '各類別，一次多少錢'), l.length > 0 && legend(), h('div', {class: 'dumb'}, l.map(c => {
      const k = cat(c.cat), a = c.out.avg, b = c.solo.avg, lo = Math.min(a, b), id = 'd-' + c.cat, open = shown === c.cat;
      const dot = (cls, v, side) => h('span', {class: `dot ${cls} ${side}`, style: {left: pct(v, max)}}, h('b', {}, money(v)));
      return h('div', {class: 'drow'}, h('button', {type: 'button', 'aria-expanded': String(open), 'data-k': id, onclick: () => { shown = open ? null : c.cat; draw(); }}, h('span', {class: 'name'}, icon(k.icon), k.name), h('span', {class: 'track'}, h('span', {class: 'rail'}, h('i', {style: {left: pct(lo, max), width: pct(Math.abs(a - b), max)}}), dot('out', a, a < b ? 'l' : 'r'), dot('solo', b, a < b ? 'r' : 'l')))),
        open && h('p', {class: 'dim'}, `不揪 ${c.out.count} 次，共 ${money(c.out.total)} 元；好爽喔 ${c.solo.count} 次，共 ${money(c.solo.total)} 元${c.fixed ? `；另外固定扣款 ${money(c.fixed)} 元` : ''}。`));
    })), h('dl', {class: 'only'}, only('out', '只有跟別人花過：'), only('solo', '只有自己花過：')));
  }

  function total(r) {
    const max = Math.max(r.out.total, r.solo.all); if (!max) return null;
    return h('section', {class: 'chart'}, h('h3', {}, '加起來花了多少'), h('div', {class: 'sums'},
      h('div', {}, h('span', {class: 'name'}, '不揪'), h('span', {class: 'track'}, h('i', {class: 'out', style: {width: pct(r.out.total, max)}}), h('b', {}, money(r.out.total)))),
      h('div', {}, h('span', {class: 'name'}, '好爽喔'), h('span', {class: 'track'}, r.solo.total > 0 && h('i', {class: 'solo' + (r.solo.fixed ? ' cutoff' : ''), style: {width: pct(r.solo.total, max)}}), r.solo.fixed > 0 && h('i', {class: 'solo soft', style: {width: pct(r.solo.fixed, max)}}), h('b', {}, money(r.solo.all))))),
      r.solo.fixed > 0 && h('p', {class: 'legend'}, h('span', {class: 'solo'}, `平常花的 ${money(r.solo.total)}`), h('span', {class: 'solo soft'}, `固定扣款 ${money(r.solo.fixed)}`)));
  }

  let month = null;
  function trend(t) {
    const l = C.months(S.entries, t, 6), y = scale(Math.max(...l.flatMap(m => [m.out, m.solo]))); if (!l.some(m => m.out || m.solo)) return null;
    const on = l.find(m => m.month === month) || l.at(-1);
    return h('section', {class: 'chart'}, h('h3', {}, '每個月'), legend(), h('p', {class: 'read', 'aria-live': 'polite'}, h('b', {}, `${+on.month.slice(5)} 月`), ` 不揪 ${money(on.out)} 元，好爽喔 ${money(on.solo)} 元`),
      h('div', {class: 'plot'}, y.ticks.map(v => h('span', {class: 'grid', style: {bottom: pct(v, y.max)}}, h('small', {}, money(v)))), h('div', {class: 'cols'}, l.map(m => h('button', {type: 'button', 'data-k': 'm' + m.month, 'aria-pressed': String(m === on), 'aria-label': `${+m.month.slice(5)} 月，不揪 ${money(m.out)} 元，好爽喔 ${money(m.solo)} 元`, onclick: () => { month = m.month; draw(); }}, h('i', {class: 'out', style: {height: pct(m.out, y.max)}}), h('i', {class: 'solo', style: {height: pct(m.solo, y.max)}}))))),
      h('div', {class: 'months', 'aria-hidden': 'true'}, l.map(m => h('span', {class: m === on ? 'on' : ''}, `${+m.month.slice(5)} 月`))));
  }

  function top(from, to) {
    const l = C.outings(S.entries).filter(o => o.date >= from && o.date <= to).sort((a, b) => b.total - a.total).slice(0, 3); if (l.length < 2) return null;
    return h('section', {class: 'chart'}, h('h3', {}, '最貴的幾次不揪'), h('ol', {class: 'top3'}, l.map(o => h('li', {}, h('span', {class: 'what'}, h('b', {}, [...new Set(o.items.map(e => e.note || cat(e.cat).name))].join('、')), h('small', {}, `${+o.date.slice(5, 7)}/${+o.date.slice(8)}`)), h('span', {class: 'num'}, money(o.total))))));
  }

  function table(r) {
    if (!r.cats.length) return null; const v = x => x ? money(x) : '－', open = box.querySelector('.numbers')?.open;
    return h('details', {class: 'numbers', open: !!open}, h('summary', {}, '看全部數字'), h('div', {class: 'scroll'}, h('table', {}, h('thead', {}, h('tr', {}, ['類別', '不揪 一次', '不揪 共', '好爽喔 一次', '好爽喔 共', '固定扣款'].map(x => h('th', {scope: 'col'}, x)))), h('tbody', {}, r.cats.map(c => h('tr', {}, h('th', {scope: 'row'}, cat(c.cat).name), [c.out?.avg, c.out?.total, c.solo?.avg, c.solo?.total, c.fixed].map(x => h('td', {}, v(x)))))))));
  }

  function draw() { const t = today(), [from, to] = span(range, t), r = C.compare(S.entries, from, to); swap(box, h('section', {class: 'verdict'}, verdict(r)), each(r), total(r), trend(t), top(from, to), table(r)); }
  return {el: h('div', {class: 'view vs'}, bar, box), draw};
}
