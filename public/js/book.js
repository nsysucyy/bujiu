// 帳本：價目牌、這個月還能被揪幾次、每天的紀錄
import * as C from './calc.js?v={v}';
import {S, today, cat} from './data.js?v={v}';
import {h, s, icon, money, motion, swap} from './dom.js?v={v}';
import {balloon, cut} from './balloon.js?v={v}';
import {add, edit} from './entry.js?v={v}';

const NAME = {out: '不揪', solo: '好爽喔'}, WEEK = '日一二三四五六';
const md = d => `${+d.slice(5, 7)}/${+d.slice(8)}`;
const stroke = () => s('svg', {viewBox: '0 0 112 9', class: 'mark', 'aria-hidden': 'true'}, s('path', {d: 'M3 6C30 2 70 2 109 4'}));

/** 數字從舊的跳到新的 */
function roll(el, from, to) {
  if (from == null || to == null || from === to || !motion()) return;
  const t0 = performance.now(), tick = t => { const p = Math.min(1, (t - t0) / 650), k = 1 - (1 - p) ** 3; el.textContent = money(from + (to - from) * k); p < 1 && el.isConnected && requestAnimationFrame(tick); };
  el.textContent = money(from); requestAnimationFrame(tick);
}

export function book() {
  const board = h('section', {class: 'board', 'aria-label': '價目'}), month = h('section', {class: 'month'}), list = h('section', {class: 'ledger', 'aria-label': '紀錄'});
  const air = balloon('mini'), was = {out: null, solo: null}; let m = C.monthOf(today());

  function tags() {
    const p = C.prices(S.entries, today()), d = p.out.avg != null && p.solo.avg != null ? Math.round(p.out.avg) - Math.round(p.solo.avg) : 0;
    const tag = k => {
      const avg = p[k].avg, n = avg == null ? null : Math.round(avg), text = n == null ? '？' : money(n), digits = h('b', {}, text);
      roll(digits, was[k], n); was[k] = n;
      const wide = [...text].reduce((a, c) => a + (c === ',' ? .28 : c === '？' ? 1 : .76), 0);
      return h('a', {class: 'tag ' + k, href: '#/vs', 'aria-label': `${NAME[k]}，一次平均 ${text} 元`}, h('i'), h('h2', {}, NAME[k]), h('p', {class: 'price', style: {'--wide': wide}}, digits, h('small', {}, '元')), stroke(), h('p', {class: 'n'}, n == null ? k === 'out' ? '被揪一次就有價錢' : '記一筆就有價錢' : `一次平均，共 ${p[k].count} 次`),
        n && (d > 0) === (k === 'out') && d !== 0 && h('span', {class: 'burst'}, h('i', {style: {'clip-path': cut(13, .74, 7, .1)}}), h('span', {}, '貴', h('b', {class: money(Math.abs(d)).length > 3 ? 'long' : ''}, money(Math.abs(d))), '元')));
    };
    swap(board, tag('out'), tag('solo'));
  }

  function status() {
    const t = today(), x = C.monthStatus(S, t), mm = +t.slice(5, 7); air.set(x.ratio, x.state);
    const title = x.state === 'none' ? `這個月花了 ${money(x.spent)} 元` : x.state === 'pop' ? '這個月爆了' : x.times == null ? `還能花 ${money(x.left)} 元` : x.times ? `還能被揪 ${x.times} 次` : '被揪不起了';
    const sub = x.state === 'none' ? '填上收入，就知道還能被揪幾次。' : x.state === 'pop' ? `照平常的花法，月底會超過 ${money(-x.left)} 元。` : x.times == null ? '記下第一次不揪，就能算還能被揪幾次。' : `${mm} 月${x.daysLeft ? `剩 ${x.daysLeft} 天` : '最後一天'}，${money(x.left)} 元可以玩。`;
    const line = (k, v, minus) => h('div', {}, h('dt', {}, k), h('dd', {}, (minus && v ? '−' : '') + money(v)));
    const how = x.state !== 'none' && h('details', {}, h('summary', {}, '怎麼算的'), h('dl', {class: 'sum'}, line(`${mm} 月收入`, x.income), S.set.saving > 0 && line('想存', S.set.saving, 1), line('已經花的', x.spent, 1), x.fixedNext > 0 && line('還沒扣的固定支出', x.fixedNext, 1), x.reserve > 0 && line(`平常自己花，留 ${x.daysLeft} 天份`, x.reserve, 1), h('div', {class: 'total'}, h('dt', {}, x.left < 0 ? '超過' : '還有'), h('dd', {}, money(Math.abs(x.left))))));
    const open = month.querySelector('details')?.open;
    swap(month, air.el, h('div', {class: 'say'}, h('h2', {class: 'pop'}, title), h('p', {}, sub), x.state === 'none' ? h('a', {class: 'btn', href: '#/fixed'}, '填收入') : how));
    if (open && how) how.open = true;
  }

  function row(e, sub) {
    const c = e.kind === 'in' ? {name: '收入', icon: 'cash'} : cat(e.cat), place = e.place && S.places.find(p => p.id === e.place)?.name;
    const tail = [e.kind === 'out' && !sub && '不揪', e.note && c.name, place && place !== e.note && place, e.rec && '自動記的'].filter(Boolean).join('，');
    return h('button', {type: 'button', class: 'item ' + e.kind, 'data-k': e.id, onclick: () => edit(e)}, h('i', {}, icon(c.icon)), h('span', {class: 'what'}, h('b', {}, e.note || c.name), tail && h('small', {}, tail)), h('span', {class: 'num'}, (e.kind === 'in' ? '+' : '') + money(e.amount)));
  }

  function ledger() {
    const t = today(), es = C.live(S.entries).filter(e => C.monthOf(e.date) === m), now = m === C.monthOf(t), spent = es.reduce((a, e) => a + (e.kind === 'in' ? 0 : e.amount), 0), got = es.reduce((a, e) => a + (e.kind === 'in' ? e.amount : 0), 0);
    const go = n => { m = C.monthOf(C.addMonths(m + '-01', n)); ledger(); }, whole = new Map(C.outings(S.entries).map(o => [o.id, o])), days = new Map();
    for (const e of es) days.has(e.date) ? days.get(e.date).push(e) : days.set(e.date, [e]);
    const day = ([d, l]) => {
      const seen = new Set(), rows = []; l.sort((a, b) => b.at - a.at);
      for (const e of l) {
        const id = e.outing || e.id, o = e.kind === 'out' && whole.get(id); if (seen.has(id)) continue;
        if (!o || o.items.length < 2) { rows.push(row(e)); continue; }
        seen.add(id); const same = l.filter(x => x.kind === 'out' && (x.outing || x.id) === id).sort((a, b) => a.at - b.at);
        rows.push(h('div', {class: 'party'}, h('div', {class: 'party-head'}, h('b', {}, '不揪，同一局'), h('span', {class: 'num'}, money(o.total))), same.map(x => row(x, true)), h('button', {type: 'button', class: 'more', onclick: () => add({outing: id, date: d, place: o.place})}, icon('plus'), '再加一筆')));
      }
      const out = l.reduce((a, e) => a + (e.kind === 'in' ? 0 : e.amount), 0);
      return h('div', {class: 'daybox'}, h('h3', {}, h('span', {}, d === t ? '今天' : d === C.addDays(t, -1) ? '昨天' : md(d)), h('small', {}, `星期${WEEK[new Date(d + 'T00:00').getDay()]}`), out > 0 && h('span', {class: 'num'}, money(out))), rows);
    };
    const year = m.slice(0, 4) === t.slice(0, 4) ? '' : m.slice(0, 4) + ' 年 ';
    swap(list, h('div', {class: 'monthbar'}, h('button', {type: 'button', class: 'round', 'data-k': 'prev', 'aria-label': '上個月', onclick: () => go(-1)}, icon('left')), h('h2', {}, `${year}${+m.slice(5)} 月`), h('button', {type: 'button', class: 'round', 'data-k': 'next', 'aria-label': '下個月', disabled: now, onclick: () => go(1)}, icon('right')), h('p', {}, `花了 ${money(spent)} 元`, got > 0 && h('small', {}, `收入 ${money(got)}`))),
      es.length ? [...days].sort((a, b) => a[0] < b[0] ? 1 : -1).map(day) : h('p', {class: 'empty'}, now ? '這個月還沒有紀錄，按 ＋ 記一筆。' : '這個月沒有紀錄。'));
  }

  const el = h('div', {class: 'view book'}, h('div', {class: 'left'}, board, h('p', {class: 'fine'}, '近三個月的平均，固定扣款不算在內。'), month), list);
  return {el, draw() { tags(); status(); ledger(); }};
}
