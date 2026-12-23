// 氣球：面積＝預算用掉的比例，虛線＝極限，超過就爆成一張爆炸貼。
import {s, motion} from './dom.js?v={v}';

const SHAPE = 'M100 212C64 188 22 146 22 92C22 44 56 10 100 10C144 10 178 44 178 92C178 146 136 188 100 212Z';
/** 爆炸貼的形狀：n 個尖角，外圈不太整齊才像手剪的。回傳 0～1 的座標。 */
export function star(n, inner, seed, rough = .14) {
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  return Array.from({length: n * 2}, (_, i) => { const a = i * Math.PI / n - Math.PI / 2, r = i % 2 ? inner : 1 - rough * rnd(); return [.5 + r * Math.cos(a) / 2, .5 + r * Math.sin(a) / 2]; });
}
export const cut = (...a) => `polygon(${star(...a).map(([x, y]) => `${(x * 100).toFixed(1)}% ${(y * 100).toFixed(1)}%`).join(',')})`;

export function balloon(cls = '') {
  const air = s('g', {class: 'air'}, s('path', {class: 'skin', d: SHAPE}), s('path', {class: 'knot', d: 'M91 222L100 209L109 222Z'}), s('path', {class: 'shine', d: 'M50 92C50 66 64 46 84 38'}));
  const bits = s('g', {class: 'bits'}, Array.from({length: 10}, (_, i) => { const a = i * .63 + .3, b = s('path', {d: 'M-9 -5L7 -8L10 6L-4 9Z'}); b.style.setProperty('--x', Math.cos(a) * (96 + i % 3 * 22) + 'px'); b.style.setProperty('--y', Math.sin(a) * (92 + i % 4 * 16) + 'px'); b.style.setProperty('--r', (i % 2 ? 1 : -1) * (120 + i * 30) + 'deg'); return s('g', {transform: 'translate(100 104)'}, b); }));
  const boom = s('g', {class: 'boom'}, s('polygon', {points: star(15, .66, 11, .16).map(([x, y]) => `${(x * 224 - 12).toFixed(1)},${(y * 224 - 8).toFixed(1)}`).join(' ')}), s('text', {x: 100, y: 127, 'text-anchor': 'middle'}, '爆'));
  const el = s('svg', {viewBox: '0 0 200 240', class: 'balloon ' + cls, 'aria-hidden': 'true'}, s('path', {class: 'limit', d: SHAPE}), s('path', {class: 'string', d: 'M100 221C92 227 108 233 100 239'}), air, bits, boom);
  let was = null;
  air.style.transform = 'scale(.2)';
  const set = (ratio, state) => {
    const pop = state === 'pop' || state === 'broke', k = ratio == null ? .2 : Math.max(.2, Math.sqrt(Math.min(ratio, 1)));
    const go = () => { air.style.transform = `scale(${pop ? 1 : k})`; el.classList.toggle('pop', pop); el.classList.toggle('near', state === 'near'); };
    el.classList.toggle('now', pop && was === false && motion());
    was === null && motion() ? requestAnimationFrame(() => requestAnimationFrame(go)) : go();
    was = pop;
  };
  return {el, set};
}
