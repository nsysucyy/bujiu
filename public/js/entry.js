// 記一筆、改一筆
import * as C from './calc.js?v={v}';
import {S, commit, put, drop, newId, today, cats, cat} from './data.js?v={v}';
import {h, icon, money, toast, sheet, head, pick, field, swap, ask} from './dom.js?v={v}';

const NAME = {out: '不揪', solo: '好爽喔', in: '收入'}, KEYS = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '-', '00', '0', 'del', '+'];
const touch = () => matchMedia('(pointer: coarse)').matches;
const key = e => e.outing || e.id;

/** 金額欄＋計算機鍵盤。手機用自己的鍵盤（才有 ÷），電腦直接打。folded：點了金額才打開鍵盤。 */
function amount(first, folded) {
  const input = h('input', {class: 'amt', 'aria-label': '金額', autocomplete: 'off', inputmode: 'none', placeholder: '0', maxlength: 24, readonly: touch(), value: first ? String(first) : ''}), result = h('output', {});
  let fresh = !!first; // 改舊帳時，第一個數字直接蓋掉原本的
  const show = () => { const n = C.evalExpr(input.value), sum = /[+\-×÷]/.test(input.value); result.textContent = sum && n ? '= ' + money(n) + ' 元' : '元'; input.style.setProperty('--len', Math.max(4, input.value.length)); };
  const tidy = v => v.replace(/[/]/g, '÷').replace(/[*xX]/g, '×').replace(/[^\d+\-×÷]/g, '').replace(/([+\-×÷])[+\-×÷]+/g, (m) => m.at(-1)).replace(/^[+\-×÷]+/, '');
  input.addEventListener('input', () => { const v = tidy(input.value); if (v !== input.value) input.value = v; fresh = false; show(); });
  const press = k => { const v = input.value; if (k === 'del') input.value = fresh ? '' : v.slice(0, -1); else if (v.length < 22) input.value = tidy((fresh && /\d/.test(k) ? '' : v) + k); fresh = false; show(); };
  const pad = h('div', {class: 'pad'}, KEYS.map(k => h('button', {type: 'button', class: /\d/.test(k) ? '' : 'op', 'data-key': k, 'aria-label': {del: '刪一個字', '÷': '除', '×': '乘', '-': '減', '+': '加'}[k], onclick: () => press(k)}, k === 'del' ? icon('del') : k === '-' ? '−' : k)));
  input.addEventListener('keydown', e => { const k = {Backspace: 'del', '/': '÷', '*': '×', '-': '-', '+': '+'}[e.key] || (/^\d$/.test(e.key) && e.key); if (k && input.readOnly && !e.metaKey && !e.ctrlKey) { e.preventDefault(); press(k); } }); // 平板接實體鍵盤
  if (folded) { pad.hidden = true; input.addEventListener('focus', () => { pad.hidden = false; }); }
  const box = h('div', {class: 'amount'}, input, result); show();
  return {box, pad, value: () => C.evalExpr(input.value), focus: () => input.focus(), nudge() { box.classList.remove('nudge'); void box.offsetWidth; box.classList.add('nudge'); input.focus(); }};
}

function dayButton(value, change) {
  const text = h('span', {}), t = today(), show = v => { text.textContent = v === t ? '今天' : v === C.addDays(t, -1) ? '昨天' : `${+v.slice(5, 7)}/${+v.slice(8)}`; };
  const input = h('input', {type: 'date', value, 'aria-label': '日期', min: '2000-01-01', max: value > t ? value : t, onchange: e => { if (e.target.value && e.target.value <= e.target.max) { change(e.target.value); show(e.target.value); } else e.target.value = value; }, onclick: e => { try { e.target.showPicker(); } catch {} }});
  show(value); return h('label', {class: 'day'}, icon('day'), text, input);
}

const catGrid = (v, change) => pick('類別', cats().concat(cats().some(c => c.id === v) || !v ? [] : [cat(v)]).map(c => [c.id, c.name, c.icon]), v, change, 'cats');
const noteInput = v => h('input', {type: 'text', class: 'note', maxlength: 80, value: v, placeholder: '跟誰、做什麼（可以不填）', 'aria-label': '備註', enterkeyhint: 'done', onkeydown: e => e.key === 'Enter' && !e.isComposing && e.target.blur()});
const what = e => e.note || cat(e.cat).name;

/** 記一筆。pre 可以先帶好類別、日期、想去的地方，或「加進同一局」 */
export function add(pre = {}) {
  let v = {cat: cats()[0].id, date: today(), place: '', outing: '', ...pre}, income = false;
  sheet('記一筆', close => {
    const amt = amount(pre.amount), note = noteInput(pre.note || ''), body = h('div', {class: 'stack'}), foot = h('div', {class: 'kinds'});
    const save = kind => {
      const n = amt.value(); if (!n) return amt.nudge();
      const e = {id: newId(), kind, amount: n, date: v.date, cat: kind === 'in' ? '' : v.cat, note: note.value.trim(), outing: kind === 'out' ? v.outing : '', place: kind === 'in' ? '' : v.place, rec: '', at: Date.now()};
      const near = kind === 'out' && !v.outing && C.outings(S.entries).filter(o => o.date === v.date && o.place === v.place).at(-1), undo = commit([put('entry', e)]); close();
      const more = kind !== 'out' ? [] : near ? [[`跟「${what(near.items[0]).slice(0, 8)}」同一局`, () => { commit([put('entry', {...e, outing: near.id})]); toast('算成同一局了', [], 'out'); }]] : [['同一局再加一筆', () => add({outing: key(e), date: e.date, place: e.place})]];
      toast(`記好了，${NAME[kind]} ${money(n)} 元`, [...more, ['復原', () => commit(undo)]], kind);
    };
    const draw = () => {
      body.replaceChildren(...(income ? [] : [catGrid(v.cat, c => { v.cat = c; })]), note, ...(v.place ? [h('p', {class: 'link'}, icon('go'), '算在「' + (S.places.find(p => p.id === v.place)?.name || '') + '」')] : []), amt.pad);
      foot.replaceChildren(...(income ? [h('button', {type: 'button', class: 'kind in', onclick: () => save('in')}, h('b', {}, '記收入'))]
        : v.outing ? [h('button', {type: 'button', class: 'kind out', onclick: () => save('out')}, h('b', {}, '加進同一局'))]
        : [h('button', {type: 'button', class: 'kind out', onclick: () => save('out')}, h('b', {}, '不揪'), h('span', {}, '跟別人')), h('button', {type: 'button', class: 'kind solo', onclick: () => save('solo')}, h('b', {}, '好爽喔'), h('span', {}, '自己'))]));
      note.placeholder = income ? '哪來的錢（可以不填）' : '跟誰、做什麼（可以不填）';
    };
    draw(); if (!touch()) setTimeout(amt.focus);
    return [h('div', {class: 'sheet-head'}, v.outing || v.place ? h('h2', {}, v.outing ? '同一局再加一筆' : '記一筆') : pick('要記什麼', [['no', '花錢'], ['yes', '收入']], 'no', x => { income = x === 'yes'; draw(); }, 'seg'), dayButton(v.date, d => { v.date = d; }), h('button', {type: 'button', class: 'round', 'aria-label': '關閉', onclick: close}, icon('x'))), amt.box, body, foot];
  }, 'entry');
}

/** 改一筆：可以換種類、日期、類別，也可以把它跟別筆併成同一局或拆開 */
export function edit(e) {
  const v = {...e};
  sheet('改這一筆', close => {
    const amt = amount(e.amount, touch()), note = noteInput(e.note), body = h('div', {class: 'stack'});
    const save = () => {
      const n = amt.value(); if (!n) return amt.nudge();
      const now = {...e, kind: v.kind, amount: n, date: v.date, cat: v.kind === 'in' ? '' : v.cat || 'other', note: note.value.trim(), outing: v.kind === 'out' ? v.outing : '', place: v.kind === 'in' ? '' : v.place};
      const undo = commit([put('entry', now)]); close(); toast('改好了', [['復原', () => commit(undo)]], now.kind);
    };
    const remove = () => { const undo = commit([e.rec ? put('entry', {...e, skip: true}) : drop('entry', e.id)]); close(); toast(`刪掉了「${e.kind === 'in' ? e.note || '收入' : what(e)}」`, [['復原', () => commit(undo)]]); };
    const near = () => C.outings(S.entries).filter(o => Math.abs(C.daysBetween(o.date, v.date)) <= 3).map(o => ({...o, items: o.items.filter(x => x.id !== e.id)})).filter(o => o.items.length);
    const draw = () => {
      const l = v.kind === 'out' ? near() : [], mine = key(v);
      const together = l.length && h('select', {onchange: x => { v.outing = x.target.value || newId(); }}, h('option', {value: ''}, '自己一局'), l.map(o => h('option', {value: o.id, selected: o.id === mine}, `跟「${what(o.items[0])}」同一局（${+o.date.slice(5, 7)}/${+o.date.slice(8)}）`)));
      const place = v.kind !== 'in' && S.places.length && h('select', {onchange: x => { v.place = x.target.value; }}, h('option', {value: ''}, '不在清單上'), S.places.map(p => h('option', {value: p.id, selected: p.id === v.place}, p.name)));
      swap(body, v.kind !== 'in' && catGrid(v.cat, c => { v.cat = c; }), note, amt.pad, place && field('想去的地方', place), together && field('跟哪一筆同一局', together));
    };
    draw(); if (!touch()) setTimeout(amt.focus);
    return [h('div', {class: 'sheet-head'}, pick('種類', [['out', '不揪'], ['solo', '好爽喔'], ['in', '收入']], v.kind, k => { v.kind = k; draw(); }, 'seg'), dayButton(v.date, d => { v.date = d; draw(); }), h('button', {type: 'button', class: 'round', 'aria-label': '關閉', onclick: close}, icon('x'))), amt.box, body,
      h('div', {class: 'row'}, h('button', {type: 'button', class: 'btn danger', onclick: remove}, icon('trash'), '刪掉'), h('button', {type: 'button', class: 'btn main grow', onclick: save}, '存起來'))];
  }, 'entry');
}
