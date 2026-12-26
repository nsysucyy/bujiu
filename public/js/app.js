// 進入點：分頁、上方狀態、底部選單
import {S, boot, watch, onProblem, retry} from './data.js?v={v}';
import {h, icon, toast, swap, closeSheets} from './dom.js?v={v}';
import {cut} from './balloon.js?v={v}';
import {add} from './entry.js?v={v}';
import {book} from './book.js?v={v}';
import {vs} from './vs.js?v={v}';
import {go} from './go.js?v={v}';
import {fixed} from './fixed.js?v={v}';
import {settings, look} from './settings.js?v={v}';

// <html data-demo>：放在別處給人試玩的版本（tools/preview.py），沒有登入
const $ = id => document.getElementById(id), login = document.documentElement.dataset.demo == null && 'https://sso.onlte.com/?redirect=' + encodeURIComponent('https://bujiu.onlte.com/');
const PAGES = {'': ['帳本', 'book', book], vs: ['比一比', 'vs', vs], go: ['想去', 'go', go], fixed: ['固定', 'fixed', fixed], set: ['設定', 'set', () => settings(login)]}, views = {};
const page = () => { const p = location.hash.replace(/^#\/?/, ''); return PAGES[p] ? p : ''; };
let now = null, soon = false; // soon：帳本還沒載入好就按了 ＋，載入好再打開
const plus = () => { if (S.ready) add(); else soon = true; };
look();

function chrome() {
  const p = page(), link = k => h('a', {href: '#/' + k, 'aria-current': p === k ? 'page' : null, 'data-k': 'n' + k}, icon(PAGES[k][1]), h('span', {}, PAGES[k][0]));
  swap($('nav'), link(''), link('vs'), h('button', {type: 'button', class: 'plus', 'data-k': 'add', 'aria-label': '記一筆', onclick: plus}, h('i', {style: {'clip-path': cut(14, .8, 5, .08)}}), icon('plus')), link('go'), link('fixed'));
  $('gear').replaceChildren(icon('set')); p === 'set' ? $('gear').setAttribute('aria-current', 'page') : $('gear').removeAttribute('aria-current');
  const t = S.trouble, w = S.waiting ? `，${S.waiting} 筆先存在這支手機上` : '';
  swap($('bar'), S.mode === 'demo' ? h('p', {}, h('span', {}, login ? '示範資料，隨便按，不會存。' : '試玩版。帳是編的，隨便按，不會存。'), login && h('a', {href: login}, '登入記自己的'))
    : t === 'offline' ? h('p', {class: 'warn'}, icon('cloud'), h('span', {}, `現在連不上${w}，連上會自動送出。`), h('button', {type: 'button', onclick: retry}, '再試一次'))
    : t === 'login' ? h('p', {class: 'warn'}, icon('alert'), h('span', {}, `登入過期了${w}。`), h('a', {href: login}, '重新登入')) : null);
}

function render() {
  if (/^#\/?add$/.test(location.hash)) { soon = true; history.replaceState(null, '', '#/'); } // 主畫面圖示長按的「記一筆」
  chrome(); const p = page(), main = $('main'); $('nav').hidden = S.mode === 'down';
  document.title = (p ? PAGES[p][0] + '｜' : '') + '不揪';
  if (!S.ready) return;
  if (S.mode === 'down') return swap(main, h('div', {class: 'empty'}, h('h2', {class: 'pop'}, '暫時連不上'), h('p', {}, '登入服務或網站正在重新啟動，帳都還在。等一下再試一次。'), h('button', {type: 'button', class: 'btn main', onclick: () => location.reload()}, '再試一次')));
  views[p] ||= PAGES[p][2]();
  if (now !== p) { closeSheets(); main.replaceChildren(views[p].el); scrollTo(0, 0); now = p; }
  views[p].draw();
  if (soon) { soon = false; add(); }
}

watch(render); onProblem(m => toast(m)); addEventListener('hashchange', render);
if (location.search === '?down') history.replaceState(null, '', '/' + location.hash); // 停機頁恢復後（看 sw.js）
render(); boot();
if (login) navigator.serviceWorker?.register('/sw.js?v={v}').catch(() => {}); // 沒網路也打得開
