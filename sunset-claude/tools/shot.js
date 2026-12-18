// 用法：先在仓库根目录起服务 `python3 -m http.server 8765`，再 `node tools/shot.js 12,36.5,90`
// 每个时刻渲染一帧到 tools/shots/，并打印每帧耗时（ms）和页面报错
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
(async () => {
  const out = path.join(__dirname, 'shots'); fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('http://localhost:8765/sunset-claude/index.html' + (process.env.LY ? '#ly=' + process.env.LY : ''));
  await p.waitForFunction(() => window.__render, null, { timeout: 15000 });
  await p.evaluate(() => document.fonts.ready);
  await p.evaluate(() => document.getElementById('gate').style.display = 'none');
  const times = (process.argv[2] || '3,28,52,75,100,128,160,186,210,240,266').split(',').map(Number), perf = [];
  for (const t of times) {
    const ms = await p.evaluate(t => { const a = performance.now(); for (let i = 0; i < 5; i++) window.__render(t + i * .016); window.__render(t); return (performance.now() - a) / 6; }, t);
    perf.push(t + ':' + ms.toFixed(1));
    await p.screenshot({ path: path.join(out, `t${String(t).padStart(6, '0')}.png`) });
  }
  console.log(perf.join(' ')); console.log('ERR', errs.join('\n')); await b.close();
})();
