// 小工具：建立元素、圖示、金額、提示、對話框。使用者打的字一律用文字節點放進畫面，不碰 innerHTML。
import {ICONS} from './icons.js?v={v}';

const NS = 'http://www.w3.org/2000/svg';
const fill = (el, kids) => (el.append(...kids.flat(9).filter(k => k != null && k !== false && k !== '')), el);

export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k === 'value' || (k in el && typeof v !== 'string')) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  return fill(el, kids);
}

export function s(tag, attrs, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v != null && v !== false) k.startsWith('on') ? el.addEventListener(k.slice(2), v) : el.setAttribute(k, v);
  return fill(el, kids);
}

export const icon = (name, cls) => s('svg', {viewBox: '0 0 24 24', class: 'i' + (cls ? ' ' + cls : ''), 'aria-hidden': 'true'}, (ICONS[name] || ICONS.other).map(([t, a]) => s(t, a)));
export const money = n => Math.round(n).toLocaleString('en-US');
export const motion = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 換掉容器裡的內容，鍵盤焦點留在同一個按鈕上（用 data-k 認） */
export function swap(box, ...kids) {
  const k = box.contains(document.activeElement) && document.activeElement.dataset.k;
  box.replaceChildren(); fill(box, kids);
  if (k) box.querySelector(`[data-k="${CSS.escape(k)}"]`)?.focus({preventScroll: true});
  return box;
}

let timer;
/** 畫面下方的提示。actions：[[文字, 動作]…] */
export function toast(text, actions = [], paper = '') {
  const box = document.getElementById('toast'); clearTimeout(timer);
  const hide = () => { box.classList.remove('on'); };
  box.className = paper; box.replaceChildren(h('p', {onclick: hide}, text), ...actions.map(([t, f]) => h('button', {type: 'button', onclick: () => { hide(); f(); }}, t)));
  void box.offsetWidth; box.classList.add('on');
  timer = setTimeout(hide, actions.length ? 7000 : 3500);
}

export const closeSheets = () => document.querySelectorAll('dialog[open]').forEach(d => { d.close(); d.remove(); });

/** 從下面滑上來的面板（電腦上在中間）。build(close) 回傳內容。 */
export function sheet(label, build, cls = '') {
  const d = h('dialog', {class: 'sheet ' + cls, 'aria-label': label});
  const close = () => { if (!d.open || d.classList.contains('bye')) return; d.classList.add('bye'); setTimeout(() => { d.close(); d.remove(); }, motion() ? 170 : 0); };
  d.append(h('div', {class: 'in'}, build(close)));
  d.addEventListener('click', e => e.target === d && close());
  d.addEventListener('cancel', e => { e.preventDefault(); close(); });
  d.addEventListener('keydown', e => { const go = d.querySelector('.btn.main'); if (go && e.key === 'Enter' && !e.isComposing && e.target.matches('input:not([type=checkbox],[type=date])')) { e.preventDefault(); go.click(); } }); // 注音選字的 Enter 不算
  document.body.append(d); d.showModal();
  return d;
}

export const head = (title, close) => h('div', {class: 'sheet-head'}, h('h2', {}, title), h('button', {type: 'button', class: 'round', 'aria-label': '關閉', onclick: close}, icon('x')));

/** 再確認一次；按下去才會做 */
export const ask = (title, text, yes, act) => sheet(title, close => [head(title, close), h('p', {class: 'dim'}, text), h('div', {class: 'row end'},
  h('button', {type: 'button', class: 'btn', onclick: close}, '先不要'), h('button', {type: 'button', class: 'btn danger', onclick: () => { close(); act(); }}, yes))], 'small');

/** 一排單選按鈕 */
export function pick(label, options, value, change, cls = 'chips') {
  const box = h('div', {class: cls, role: 'radiogroup', 'aria-label': label});
  const draw = v => swap(box, options.map(([id, text, ic]) => h('button', {type: 'button', role: 'radio', 'aria-checked': String(id === v), 'data-k': String(id), 'data-v': String(id), onclick: () => { value = id; draw(id); change(id); }}, ic && icon(ic), h('span', {}, text))));
  draw(value); box.set = v => draw(value = v);
  return box;
}

export const field = (label, input, hint) => h('label', {class: 'field'}, h('span', {}, label), input, hint && h('small', {}, hint));
export const number = (value, attrs) => h('input', {type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: 9, value: value == null || value === '' ? '' : String(value), oninput: e => { const v = e.target.value.replace(/\D/g, ''); if (v !== e.target.value) e.target.value = v; }, ...attrs});
