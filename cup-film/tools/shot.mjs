// node tools/shot.mjs OUTDIR WxH t1 t2 ...   (deterministic stills)
import { createRequire } from 'node:module'; import path from 'node:path'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const [out, size, ...ts] = process.argv.slice(2); const [w, h] = size.split('x').map(Number); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: w, height: h } }); p.on('console', m => { if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text().slice(0, 1500)); });
await p.goto('file://' + path.join(path.dirname(fileURLToPath(import.meta.url)), '../index.html') + '?test');
await p.waitForFunction('window.READY||window.ERR', null, { timeout: 90000 }); const err = await p.evaluate('window.ERR'); if (err) { console.log(err); process.exit(1); }
for (const t of ts) { const t0 = Date.now(); const d = await p.evaluate(([t, w, h]) => { renderAt(t, w, h); return document.getElementById('c').toDataURL('image/jpeg', .93); }, [+t, w, h]); fs.writeFileSync(`${out}/f${(+t).toFixed(2).padStart(5, '0')}.jpg`, Buffer.from(d.split(',')[1], 'base64')); console.log(t, Date.now() - t0, 'ms'); }
await b.close();
