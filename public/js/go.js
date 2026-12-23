// 想去的地方：調頻率，看氣球會不會爆
import * as C from './calc.js?v={v}';
import {S, commit, put, drop, setting, newId, today, cats, cat} from './data.js?v={v}';
import {h, icon, money, toast, sheet, head, pick, field, number, swap} from './dom.js?v={v}';
import {balloon} from './balloon.js?v={v}';
import {add} from './entry.js?v={v}';

const TITLE = {ok: '不會爆', near: '快爆了', pop: '爆了', broke: '還沒出門就爆了', none: '會不會爆？'};

/** 新增或修改一個想去的地方 */
function openPlace(old) {
  let y = old?.yearly ?? 12, c = old?.cat ?? 'fun';
  sheet(old ? '改想去的地方' : '想去的地方', close => {
    const name = h('input', {type: 'text', maxlength: 30, value: old?.name || '', placeholder: '唱 KTV、去墾丁…', required: true}), price = number(old?.cost, {placeholder: '450'}), often = h('div', {class: 'step'});
    const draw = () => swap(often, h('button', {type: 'button', class: 'round', 'data-k': '-', 'aria-label': '少去一點', disabled: y === 0, onclick: () => { y = C.step(y, -1); draw(); }}, icon('minus')), h('output', {}, C.freqText(y)), h('button', {type: 'button', class: 'round', 'data-k': '+', 'aria-label': '多去一點', disabled: y === 360, onclick: () => { y = C.step(y, 1); draw(); }}, icon('plus')));
    const save = () => {
      const n = name.value.trim(), v = +price.value; if (!n) return name.focus(); if (!(v > 0 && v <= C.MAX)) return price.focus();
      commit([put('place', {id: old?.id || newId(), name: n, cost: v, yearly: y, cat: c, at: old?.at ?? Date.now()})]); close(); toast(old ? '改好了' : `加好了，${n}`);
    };
    const remove = () => { const undo = commit([drop('place', old.id)]); close(); toast(`拿掉了「${old.name}」，去過的紀錄還在`, [['復原', () => commit(undo)]]); };
    draw();
    return [head(old ? '改想去的地方' : '想去哪裡？', close), h('div', {class: 'stack'}, field('想做什麼、去哪裡', name), field('一次大概多少錢', h('span', {class: 'unit'}, price, '元'), '算你自己出的那份。'), h('div', {class: 'field'}, h('span', {}, '多常去'), often), h('div', {class: 'field'}, h('span', {}, '去的時候記在哪一類'), pick('類別', cats().map(x => [x.id, x.name, x.icon]), c, x => { c = x; }, 'cats'))),
      h('div', {class: 'row'}, old && h('button', {type: 'button', class: 'btn danger', onclick: remove}, icon('trash'), '拿掉'), h('button', {type: 'button', class: 'btn main grow', onclick: save}, old ? '存起來' : '加進來'))];
  });
}

export function go() {
  const air = balloon(), say = h('div', {class: 'say', 'aria-live': 'polite'}), rows = h('div', {class: 'places'}), how = h('div', {});
  const setYearly = (id, y) => id === 'adhoc' ? setting({adhoc: y}) : commit([put('place', {...S.places.find(p => p.id === id), yearly: y})]);

  function place(r, fun) {
    const mine = r.id === 'adhoc', v = mine ? null : C.visits(S.entries, r.id, today()), far = v?.n >= 2 && Math.abs(v.avg - r.cost) / r.cost > .1;
    const less = fun != null && r.max != null && r.max < r.yearly;
    const limit = fun == null ? '' : less ? h('button', {type: 'button', class: 'text', 'data-k': r.id + 'x', onclick: () => setYearly(r.id, r.max)}, r.max ? `改成${C.freqText(r.max)}就不會爆` : '先不去就不會爆') : r.max == null ? '只改這個還是會爆' : r.max === 360 ? '天天去都不會爆' : r.max === r.yearly ? '再多就爆了' : `最多可以到${C.freqText(r.max)}`;
    if (mine && !r.cost) return h('article', {class: 'place'}, h('div', {class: 'top'}, h('h3', {}, r.name), h('p', {}, '記下第一次不揪之後，這裡會自動算。')));
    return h('article', {class: 'place' + (fun != null && (r.max == null || r.max < r.yearly) ? ' over' : '')},
      h('div', {class: 'top'}, h('h3', {}, r.name), h('p', {}, mine ? `一次平均 ${money(r.cost)} 元，從帳本算的` : `一次 ${money(r.cost)} 元`), !mine && h('button', {type: 'button', class: 'round', 'aria-label': `改「${r.name}」`, 'data-k': r.id + 'e', onclick: () => openPlace(S.places.find(p => p.id === r.id))}, icon('pencil'))),
      h('div', {class: 'step'}, h('button', {type: 'button', class: 'round', 'data-k': r.id + '-', 'aria-label': `${r.name}少去一點`, disabled: r.yearly === 0, onclick: () => setYearly(r.id, C.step(r.yearly, -1))}, icon('minus')), h('output', {}, C.freqText(r.yearly)), h('button', {type: 'button', class: 'round', 'data-k': r.id + '+', 'aria-label': `${r.name}多去一點`, disabled: r.yearly === 360, onclick: () => setYearly(r.id, C.step(r.yearly, 1))}, icon('plus')), h('span', {class: 'num'}, h('b', {}, money(r.month)), '一個月')),
      h('div', {class: 'foot'}, h('p', {}, limit, mine && !r.auto && h('button', {type: 'button', class: 'text', 'data-k': 'auto', onclick: () => setting({adhoc: null})}, '改回自動算'), far && h('button', {type: 'button', class: 'text', onclick: () => commit([put('place', {...S.places.find(p => p.id === r.id), cost: v.avg})])}, `實際平均 ${money(v.avg)} 元，改用這個`)), !mine && h('button', {type: 'button', class: 'btn went', 'data-k': r.id + 'w', onclick: () => add({amount: r.cost, cat: r.cat, note: r.name, place: r.id})}, icon('check'), v.month ? `又去了（這個月 ${v.month} 次）` : '去了')));
  }

  function draw() {
    const p = C.plan(S, today()), f = p.fixes[0]; air.set(p.ratio, p.state);
    const text = {none: '填上每月收入，就能看照這個頻率去會不會爆。', broke: `光是固定支出和平常花費，每月就超過 ${money(-p.fun)} 元。`, pop: `每個月超過 ${money(-p.left)} 元。`, near: p.left ? `每個月只剩 ${money(p.left)} 元。` : '每個月剛好花完。', ok: `每個月還能再排 ${money(p.left)} 元。`}[p.state];
    swap(say, h('h2', {class: 'pop'}, TITLE[p.state]), h('p', {}, text), p.fun > 0 && h('p', {class: 'dim'}, `排了 ${money(p.total)}，可以撥 ${money(p.fun)}`), p.state === 'none' && h('a', {class: 'btn', href: '#/fixed'}, '填收入'),
      f && h('button', {type: 'button', class: 'btn fix', 'data-k': 'fix', onclick: () => setYearly(f.id, f.to)}, h('span', {}, f.name), h('span', {}, `改成${C.freqText(f.to)}`))); // 高度要跟沒爆的時候一樣，不然連按 ＋ 會按錯
    swap(rows, p.rows.map(r => place(r, p.fun)), h('button', {type: 'button', class: 'addplace', onclick: () => openPlace()}, icon('plus'), '加一個想去的地方'));
    const open = how.querySelector('details')?.open, line = (k, v, minus) => h('div', {}, h('dt', {}, k), h('dd', {}, (minus && v ? '−' : '') + money(v)));
    swap(how, p.fun != null && h('details', {open: !!open}, h('summary', {}, `可以撥的 ${money(p.fun)} 元怎麼來的`), h('dl', {class: 'sum'}, line(p.incomeFrom === 'rec' ? '每月收入' : '收入（最近幾個月平均）', p.income), p.saving > 0 && line('想存', p.saving, 1), line('固定支出', p.fixed, 1), line(p.livingAuto ? p.livingDays ? `平常自己花（照近 ${p.livingDays} 天估）` : '平常自己花（記滿 7 天才會估）' : '平常自己花', p.living, 1), h('div', {class: 'total'}, h('dt', {}, '可以撥'), h('dd', {}, money(p.fun)))), h('a', {class: 'text', href: '#/fixed'}, '改收入、固定支出或平常花費')));
  }
  return {el: h('div', {class: 'view go'}, h('section', {class: 'gauge'}, air.el, say), h('section', {class: 'plan'}, rows, how)), draw};
}
