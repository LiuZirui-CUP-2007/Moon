// ---------- 生图素材：预加载、日/黄昏两套交叉淡化；加载失败时退回原来的程序绘制 ----------
const ASSET_LIST = [
  ...[0, 1, 2, 3].map(i => 'sunpetal' + i), 'rosebud', 'roseopen', 'irisbud', 'irisopen',
  ...[0, 1, 2, 3, 4, 5].map(i => 'petal' + i), ...[0, 1, 2].map(i => 'heart' + i),
  ...[0, 1, 2, 3, 4, 5].map(i => 'cloud' + i), 'riverlamp', 'skylamp', 'bird0', 'bird1', 'bird2', 'rosewindow',
];
const ASSET = {};
const assetsReady = new Promise(res => {
  const files = []; for (const n of ASSET_LIST) for (const v of ['day', 'night']) files.push([n, v]); files.push(['paper', 'day']);
  let left = files.length; const done = () => { if (--left === 0) res(); };
  for (const [n, v] of files) {
    const im = new Image(); (ASSET[n] = ASSET[n] || {})[v] = null;
    im.onload = () => { (im.decode ? im.decode() : Promise.resolve()).catch(() => { }).then(() => { ASSET[n][v] = im; done(); }); };
    let tries = 0; const src = 'assets/' + n + '_' + v + '.webp';
    // 网络抖一下没加载上就再试两次，不让画面退回纯色块
    im.onerror = () => { if (tries++ < 2) setTimeout(() => { im.src = src + '?r=' + tries; }, 1500 * tries); else done(); };
    im.src = src;
  }
  setTimeout(res, 9000);
});
const AIMG = (n, v = 'day') => ASSET[n] && ASSET[n][v] || null;
const hasA = n => !!(AIMG(n, 'day') && AIMG(n, 'night'));
// 以 (x,y) 为原点画一张素材：白天与黄昏两套按 nk 交叉淡化
function drawA(n, nk, x, y, w, h, a = 1) {
  const d = AIMG(n, 'day'), m = AIMG(n, 'night'); if (!d || !m) return false;
  const ga = ctx.globalAlpha;
  if (nk < .995) { ctx.globalAlpha = ga * a * (1 - nk); ctx.drawImage(d, x, y, w, h); }
  if (nk > .005) { ctx.globalAlpha = ga * a * nk; ctx.drawImage(m, x, y, w, h); }
  ctx.globalAlpha = ga; return true;
}
assetsReady.then(() => { try { if (paper) buildTextures(); } catch (e) { } lastT = -1; });
// 海鸥骨骼：把平展翅膀那一帧切成 身体 / 左右内翼 / 左右外翼，按肩、腕两个关节连续转动，代替三帧硬切
const BIRD_J = { sl: [102, 100], sr: [136, 100], wl: 58, wr: 180 };
const BRIG = {};
function birdRig(v) {
  if (BRIG[v] !== undefined) return BRIG[v];
  const im = AIMG('bird1', v); if (!im) return null;
  const part = (x0, x1, f0, f1) => { // x0..x1 内不透明，两端各 f0/f1 像素羽化
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    g.drawImage(im, 0, 0, 256, 256); g.globalCompositeOperation = 'destination-in';
    const lg = g.createLinearGradient(0, 0, 256, 0), st = (x, a) => lg.addColorStop(Math.min(1, Math.max(0, x / 256)), `rgba(0,0,0,${a})`);
    if (f0) { st(x0 - f0, 0); st(x0, 1); } else st(0, 1);
    if (f1) { st(x1, 1); st(x1 + f1, 0); } else st(1 * 256, 1);
    g.fillStyle = lg; g.fillRect(0, 0, 256, 256); return c;
  };
  const J = BIRD_J;
  return BRIG[v] = { B: part(J.sl[0] - 4, J.sr[0] + 4, 8, 8), LI: part(J.wl, J.sl[0] + 6, 6, 6), LO: part(-9, J.wl + 3, 0, 6), RI: part(J.sr[0] - 6, J.wr, 6, 6), RO: part(J.wr - 3, 265, 6, 0) };
}
// 以 (cx,cy) 为身体中心、w 为整只鸟宽度画一只扇翅的海鸥；a1 肩角、a2 腕角（向上为正），roll 横滚，bob 身体起伏
function drawBird(nk, cx, cy, w, a1, a2, roll, bob, a) {
  const k = w / 256, J = BIRD_J, ga = ctx.globalAlpha;
  for (const [v, wv] of [['day', 1 - nk], ['night', nk]]) {
    if (wv < .005) continue; const R = birdRig(v); if (!R) return false;
    ctx.save(); ctx.globalAlpha = ga * a * wv; ctx.translate(cx, cy); ctx.rotate(roll); ctx.scale(k, k); ctx.translate(-118, -100 + bob);
    for (const sd of [-1, 1]) {
      const S = sd < 0 ? J.sl : J.sr, wx = sd < 0 ? J.wl : J.wr, cs = Math.cos(a1);
      ctx.save(); ctx.translate(S[0], S[1]); ctx.rotate(-sd * a1); ctx.scale(.8 + .2 * cs, 1); ctx.translate(-S[0], -S[1]);
      ctx.drawImage(sd < 0 ? R.LI : R.RI, 0, 0);
      ctx.translate(wx, S[1]); ctx.rotate(-sd * a2); ctx.scale(.85 + .15 * Math.cos(a2), 1); ctx.translate(-wx, -S[1]);
      ctx.drawImage(sd < 0 ? R.LO : R.RO, 0, 0); ctx.restore();
    }
    ctx.drawImage(R.B, 0, 0); ctx.restore();
  }
  ctx.globalAlpha = ga; return true;
}
