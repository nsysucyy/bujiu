// node tools/appicon.js <MochiyPopOne-Regular.ttf>：畫主畫面圖示（public/icon-180.png、icon-512.png）。分頁小圖示 public/icon.svg 用 on4g-site 的 tools/favicons.js 產生，不用這支。
const {chromium} = require('playwright'), fs = require('node:fs'), path = require('node:path');
const font = fs.readFileSync(process.argv[2]).toString('base64');
const html = `<style>@font-face{font-family:Pop;src:url(data:font/ttf;base64,${font})}*{margin:0}body{width:512px;height:512px;background:#14171c}svg{display:block}text{font:246px Pop;fill:#14171c}</style>
<svg viewBox="0 0 512 512" width="512" height="512"><rect width="512" height="512" fill="#0f1420"/><path d="M0 96H512" stroke="#5b6880" stroke-width="7"/>
<g transform="rotate(9 300 270)"><path d="M150 132L446 126L440 416L144 420Z" fill="#7ddcf2"/></g>
<g transform="rotate(-6 240 270)"><path d="M84 122L394 114L398 418L90 424Z" fill="#ff86b3"/><text x="240" y="360" text-anchor="middle">揪</text><rect x="222" y="76" width="36" height="62" rx="7" fill="#eef1f6"/><rect x="222" y="112" width="36" height="26" rx="7" fill="#a3aebe"/></g></svg>`;
(async () => {
  const b = await chromium.launch(), p = await b.newPage({viewport: {width: 512, height: 512}}); await p.setContent(html); await p.evaluate(() => document.fonts.load('20px Pop', '揪'));
  const big = await p.screenshot(); fs.writeFileSync(path.join(__dirname, '../public/icon-512.png'), big);
  const q = await b.newPage({viewport: {width: 180, height: 180}}); await q.setContent(`<style>*{margin:0}img{display:block;width:180px}</style><img src="data:image/png;base64,${big.toString('base64')}">`); await q.waitForTimeout(100);
  await q.screenshot({path: path.join(__dirname, '../public/icon-180.png')}); await b.close();
})();
