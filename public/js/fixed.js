// 收入與固定支出：設一次，之後時間到自己記進帳本
import * as C from './calc.js?v={v}';
import {S, commit, put, drop, setting, newId, today, cats, cat} from './data.js?v={v}';
import {h, icon, money, toast, sheet, head, pick, field, number, swap} from './dom.js?v={v}';

const EVERY = {w1: '每週', w2: '每兩週', m1: '每月', m2: '每兩個月', m3: '每三個月', m6: '每半年', m12: '每年'}, beat = r => (r.unit || 'm') + r.every, md = d => `${+d.slice(5, 7)}/${+d.slice(8)}`;
const TYPE = {
  sub: {title: '訂閱', name: 'YT Premium、Claude、月租…', amount: '一次扣多少', day: '最近一次扣款日', cat: 'net'},
  inst: {title: '分期付款', name: '手機、機車…', amount: '一期多少', day: '最近一次扣款日', cat: 'inst'},
  in: {title: '收入', name: '打工、家裡給的…', amount: '一次多少', day: '最近一次入帳日', cat: ''}};
const typeOf = r => r.kind === 'in' ? 'in' : r.total ? 'inst' : 'sub';

function openRec(type, old) {
  const w = TYPE[type], t = today(); let every = old ? beat(old) : 'm1', c = old?.cat || w.cat;
  sheet(w.title, close => {
    const name = h('input', {type: 'text', maxlength: 30, value: old?.name || '', placeholder: w.name}), price = number(old?.amount, {placeholder: '0'}), start = h('input', {type: 'date', value: old?.start || t, min: '2000-01-01', max: '2099-12-31'});
    const nth = number(old?.nth ?? 1, {maxlength: 3, 'aria-label': '這次是第幾期'}), total = number(old?.total || '', {maxlength: 3, placeholder: '24', 'aria-label': '總共幾期'}), wrong = h('p', {class: 'wrong', role: 'alert'});
    const save = () => {
      const n = name.value.trim(), v = +price.value, a = +nth.value || 1, b = +total.value || 0, bad = (el, m) => { wrong.textContent = m; el.focus(); };
      if (!n) return bad(name, '先取個名字'); if (!(v > 0 && v <= C.MAX)) return bad(price, '金額要填'); if (!start.value) return bad(start, '選一個日期');
      if (type === 'inst' && !b) return bad(total, '總共幾期要填'); if (type === 'inst' && a > b) return bad(nth, '第幾期不能比總期數多');
      let r = {id: old?.id || newId(), kind: type === 'in' ? 'in' : 'solo', name: n, amount: v, cat: c, every: +every.slice(1), ...(every[0] === 'w' && {unit: 'w'}), start: start.value, nth: type === 'inst' ? a : 1, total: type === 'inst' ? b : 0, stop: old?.stop || ''};
      if (old) r = C.revise(old, r, t);
      const now = C.due([r], S.entries, t); commit([put('rec', r), ...now.map(e => put('entry', e))]); close();
      toast(now.length ? `存好了，已經把 ${now.length === 1 ? md(now[0].date) : now.length + ' 次'}的記進帳本` : `存好了，${old ? '從下一次開始用新的' : '時間到會自動記'}`);
    };
    const remove = () => { const undo = commit([drop('rec', old.id)]); close(); toast(`刪掉了「${old.name}」，以前記的還在`, [['復原', () => commit(undo)]]); };
    const pause = () => { const undo = commit([put('rec', old.stop ? C.resume(old, t) : {...old, stop: t})]); close(); toast(old.stop ? `「${old.name}」恢復了` : `「${old.name}」停了，之後不會再記`, [['復原', () => commit(undo)]]); };
    return [head(old ? '改' + w.title : '加一筆' + w.title, close), h('div', {class: 'stack'}, field('名字', name), field(w.amount, h('span', {class: 'unit'}, price, '元'), type === 'sub' ? '美金計價的，填信用卡帳單上的台幣。' : null),
      type === 'inst' && h('div', {class: 'field'}, h('span', {}, old ? '第一筆是第幾期' : '繳到第幾期'), h('span', {class: 'unit'}, old ? '那次是第' : '這次是第', nth, '期，共', total, '期')),
      field(old ? `第一筆是哪天${type === 'in' ? '入帳' : '扣'}的` : w.day, start, old ? null : type === 'inst' ? '從這一期開始記，之後每個月自動記一筆。' : '從這天開始記，之後時間到自動記一筆。'),
      type !== 'inst' && h('div', {class: 'field'}, h('span', {}, '多久一次'), pick('多久一次', Object.entries(EVERY), every, x => { every = x; })),
      type !== 'in' && h('div', {class: 'field'}, h('span', {}, '類別'), pick('類別', cats().map(x => [x.id, x.name, x.icon]), c, x => { c = x; }, 'cats')), old && h('p', {class: 'dim'}, '改金額只影響之後的，已經記下的不會變。'), wrong),
      h('div', {class: 'row'}, old && h('button', {type: 'button', class: 'btn danger', onclick: remove}, icon('trash'), '刪掉'), old && type !== 'inst' && h('button', {type: 'button', class: 'btn', onclick: pause}, old.stop ? '恢復' : '先停用'), h('button', {type: 'button', class: 'btn main grow', onclick: save}, '存起來'))];
  });
}

export function fixed() {
  const top = h('section', {class: 'verdict'}), lists = h('div', {class: 'stack wide'}), knobs = h('section', {class: 'knobs'});
  function item(r) {
    const t = today(), type = typeOf(r), n = r.stop ? '' : C.upcoming(r, t), g = type === 'inst' && C.progress(r, t);
    const when = r.stop ? '停用中' : g && !g.left ? '繳完了' : `${EVERY[beat(r)] || `每 ${r.every} ${r.unit === 'w' ? '週' : '個月'}`}${n ? `，下次 ${md(n)}` : ''}${r.unit === 'w' ? `，一個月約 ${money(C.perMonth(r))} 元` : ''}`;
    return h('button', {type: 'button', class: 'item ' + (r.kind === 'in' ? 'in' : 'solo') + (r.stop || (g && !g.left) ? ' off' : ''), 'data-k': r.id, onclick: () => openRec(type, r)}, h('i', {}, icon(r.kind === 'in' ? 'cash' : cat(r.cat).icon)), h('span', {class: 'what'}, h('b', {}, r.name), h('small', {}, when),
      g && g.left > 0 && h('span', {class: 'prog', role: 'img', 'aria-label': `繳了 ${g.paid} 期，共 ${g.total} 期`}, h('i', {style: {width: g.paid / g.total * 100 + '%'}})), g && g.left > 0 && h('small', {}, `繳了 ${g.paid}／${g.total} 期，還欠 ${money(g.owe)} 元，${+g.last.slice(0, 4)} 年 ${+g.last.slice(5, 7)} 月繳完`)), h('span', {class: 'num'}, (r.kind === 'in' ? '+' : '') + money(r.amount)));
  }
  function draw() {
    const t = today(), p = C.pool(S, t), avg = C.prices(S.entries, t).out.avg, groups = [['in', '收入', '每月收入'], ['inst', '分期付款', ''], ['sub', '訂閱', '']];
    swap(top, h('h2', {class: 'pop'}, `每月固定 ${money(p.fixed)} 元`), h('p', {}, p.fixed && avg ? `等於 ${(p.fixed / avg).toFixed(1).replace('.0', '')} 個不揪。` : '', p.income == null ? '還沒填收入，先加一筆才能算會不會爆。' : p.incomeFrom === 'rec' ? `每月收入 ${money(p.income)} 元。` : `收入照最近幾個月平均，一個月 ${money(p.income)} 元。`));
    swap(lists, groups.map(([k, title]) => { const l = S.recs.filter(r => typeOf(r) === k).sort((a, b) => !!a.stop - !!b.stop || a.start.slice(8) - b.start.slice(8)); return h('section', {}, h('div', {class: 'group'}, h('h3', {}, title), h('button', {type: 'button', class: 'text', 'data-k': 'new' + k, onclick: () => openRec(k)}, icon('plus'), '加一筆')), l.length ? l.map(item) : h('p', {class: 'dim'}, {in: '打工薪水、家裡給的，加了才能算還能被揪幾次。', inst: '手機、機車分期。會算還剩幾期、還欠多少。', sub: '語言模型、YT Premium、手機月租這些時間到自動扣的。'}[k])); }));
    const set = (k, empty) => e => { const v = e.target.value === '' ? empty : Math.min(+e.target.value, C.MAX); if (v !== S.set[k]) { setting({[k]: v}); toast('存好了'); } };
    if (!knobs.contains(document.activeElement)) swap(knobs, h('h3', {}, '預算'), field('每月想存', h('span', {class: 'unit'}, number(S.set.saving || '', {placeholder: '0', 'data-k': 'saving', onchange: set('saving', 0)}), '元'), '先扣掉再算能出去玩多少。'), field('平常自己一個月花', h('span', {class: 'unit'}, number(S.set.living ?? '', {placeholder: p.livingAuto && p.livingDays ? `自動：${money(p.living)}` : '自動', 'data-k': 'living', onchange: set('living', null)}), '元'), p.livingAuto ? p.livingDays ? `留空就照近 ${p.livingDays} 天的帳自動估。` : '留空就自動估，要先記滿 7 天。' : '清空就改回自動估。'));
  }
  return {el: h('div', {class: 'view fixed'}, top, h('div', {class: 'split'}, lists, knobs)), draw};
}
