// node tools/icons.mjs <lucide-static/icons 資料夾>：把用到的 Lucide 圖示（ISC 授權）轉成 public/js/icons.js
import fs from 'node:fs';
const dir = process.argv[2], names = {
  book: 'notebook-text', vs: 'scale', go: 'map-pin', fixed: 'calendar-sync', day: 'calendar-days', set: 'settings-2',
  food: 'soup', drink: 'cup-soda', gas: 'fuel', move: 'train-front', fun: 'ticket', shop: 'shopping-bag', inst: 'calendar-clock', llm: 'sparkles', net: 'wifi', other: 'shapes', cash: 'banknote',
  paw: 'paw-print', heart: 'heart-pulse', school: 'graduation-cap', house: 'house', shirt: 'shirt', gym: 'dumbbell', gift: 'gift', game: 'gamepad-2', read: 'book-open', plane: 'plane', hair: 'scissors', coffee: 'coffee', beer: 'beer', music: 'music', camera: 'camera', tool: 'wrench', phone: 'smartphone', bike: 'bike', bed: 'bed', mic: 'mic-vocal',
  plus: 'plus', minus: 'minus', x: 'x', left: 'chevron-left', right: 'chevron-right', down: 'chevron-down', del: 'delete', check: 'check', trash: 'trash-2', pencil: 'pencil', save: 'download', cloud: 'cloud-off', undo: 'undo-2', alert: 'circle-alert', eye: 'eye', hide: 'eye-off', login: 'log-in'};
const out = Object.entries(names).map(([k, f]) => {
  const s = fs.readFileSync(`${dir}/${f}.svg`, 'utf8').replace(/^[\s\S]*?<svg[\s\S]*?>/, '').replace('</svg>', '');
  const parts = [...s.matchAll(/<(\w+)\s+([^>]*?)\/>/g)].map(([, tag, a]) => [tag, Object.fromEntries([...a.matchAll(/([\w-]+)="([^"]*)"/g)].map(m => [m[1], m[2]]))]);
  if (!parts.length) throw Error(f);
  return `  ${k}: ${JSON.stringify(parts)}`;
});
fs.writeFileSync('public/js/icons.js', `// 由 tools/icons.mjs 產生（Lucide，ISC 授權）。不要手改。\nexport const ICONS = {\n${out.join(',\n')}\n};\n`);
console.log(out.length, '個圖示');
