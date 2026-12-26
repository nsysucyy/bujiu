// 設定：外觀、類別、匯出、刪除、帳號
import * as C from './calc.js?v={v}';
import {S, commit, put, newId, today, cats, cat, CATS, clear, offline} from './data.js?v={v}';
import {h, icon, toast, sheet, head, pick, field, swap, ask} from './dom.js?v={v}';

const ICONS = ['food', 'drink', 'coffee', 'beer', 'gas', 'move', 'bike', 'plane', 'bed', 'fun', 'mic', 'music', 'game', 'camera', 'gym', 'shop', 'shirt', 'hair', 'gift', 'paw', 'heart', 'school', 'read', 'house', 'tool', 'phone', 'llm', 'net', 'inst', 'other'];
export const look = v => { if (v !== undefined) { try { v ? localStorage.setItem('bujiu-look', v) : localStorage.removeItem('bujiu-look'); } catch {} } let now = ''; try { now = localStorage.getItem('bujiu-look') || ''; } catch {} now ? document.documentElement.dataset.look = now : delete document.documentElement.dataset.look; return now; };

function openCat(old) {
  let ic = old?.icon || 'paw', hide = !!old?.hide;
  sheet(old ? '改類別' : '新類別', close => {
    const name = h('input', {type: 'text', maxlength: 12, value: old?.name || '', placeholder: '寵物、看醫生…'});
    const save = () => { const n = name.value.trim(); if (!n) return name.focus(); commit([put('cat', {id: old?.id || newId(), name: n, icon: ic, hide, at: old?.at || Date.now()})]); close(); toast('存好了'); };
    return [head(old ? '改類別' : '新類別', close), h('div', {class: 'stack'}, field('名字', name), h('div', {class: 'field'}, h('span', {}, '圖示'), pick('圖示', ICONS.map(i => [i, i, i]), ic, x => { ic = x; }, 'icons')),
      old && old.id !== 'other' && h('label', {class: 'check'}, h('input', {type: 'checkbox', checked: hide, onchange: e => { hide = e.target.checked; }}), h('span', {}, '記帳時不要出現（以前記的還在）'))), h('div', {class: 'row'}, h('button', {type: 'button', class: 'btn main grow', onclick: save}, '存起來'))];
  });
}

function exportCSV() {
  const a = h('a', {href: URL.createObjectURL(new Blob([C.toCSV(S.entries, id => cat(id).name)], {type: 'text/csv;charset=utf-8'})), download: `不揪-${today()}.csv`});
  document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}

export function settings(login) {
  const box = h('div', {class: 'stack wide'});
  function draw() {
    const user = S.mode === 'user', n = C.live(S.entries).length;
    swap(box,
      h('section', {}, h('h3', {}, '帳號'), user ? h('p', {}, `用 ${S.name} 登入。網站上只有你自己看得到這些帳。`) : h('p', {}, login ? '現在是示範資料，不會存起來。登入後才會開始記你自己的帳。' : '這是試玩版，帳是編的，不會存起來。'), user ? h('a', {class: 'btn', href: 'https://sso.onlte.com/'}, '管理帳號或登出') : login && h('a', {class: 'btn main', href: login}, icon('login'), '用 onlte 帳號登入')),
      h('section', {}, h('h3', {}, '外觀'), pick('外觀', [['', '跟手機一樣'], ['light', '白天'], ['dark', '晚上']], look(), v => look(v))),
      h('section', {}, h('div', {class: 'group'}, h('h3', {}, '類別'), h('button', {type: 'button', class: 'text', onclick: () => openCat()}, icon('plus'), '加一個')), h('div', {class: 'catlist'}, cats(true).map(c => h('button', {type: 'button', class: c.hide ? 'off' : '', 'data-k': 'c' + c.id, onclick: () => openCat(c)}, icon(c.icon), h('span', {}, c.name), c.hide && icon('hide', 'tiny'))))),
      h('section', {}, h('h3', {}, '我的資料'), h('p', {class: 'dim'}, `目前有 ${n} 筆。`), user && globalThis.caches && h('label', {class: 'check'}, h('input', {type: 'checkbox', 'data-k': 'offline', checked: offline.on(), onchange: e => { offline.set(e.target.checked); toast(e.target.checked ? '好，這台沒網路也能記' : '這台的副本刪掉了'); }}), h('span', {}, '這台沒網路時也能打開、照樣記')), user && globalThis.caches && h('p', {class: 'dim'}, '會在這台留一份帳本，公用電腦不要開。手機先把不揪「加入主畫面」，從那裡打開並登入一次最穩。'), h('div', {class: 'row'}, login && h('button', {type: 'button', class: 'btn', disabled: !n, onclick: exportCSV}, icon('save'), '匯出 CSV'), user && h('button', {type: 'button', class: 'btn danger', onclick: () => ask('全部刪除？', `${n} 筆帳、固定支出、想去的地方都會刪掉，救不回來。要留底的話，先匯出 CSV。`, '全部刪除', async () => { try { await clear(); toast('全部刪掉了'); } catch { toast('沒刪成功，等一下再試一次'); } })}, icon('trash'), '全部刪除'))));
  }
  return {el: h('div', {class: 'view settings'}, h('h2', {class: 'pop'}, '設定'), box), draw};
}
