// ---------- 逐句歌词画面：每一句一个母题，所有动作踩在这句的旋律音上 ----------
const LY_SLOT = {
  v1: [[6.45, 15.57, ['v1a', 'v1b']], [248.361, 260.777, ['r1a', 'r1b']]],
  v2: [[15.57, 23.212, ['v2a', 'v2b']], [260.777, 273.3, ['r2a', 'r2b']]],
  ca: [[35.042, 46.4706], [57.899, 69.3277], [83.621, 95.042], [150.046, 161.466], [179.001, 190.422]].map(r => [...r, ['ca1', 'ca2', 'ca3', 'ca4']]),
  cb: [[46.4706, 57.899], [69.3277, 80.05], [95.042, 105.86], [161.466, 172.285], [190.422, 201.24]].map(r => [...r, ['cb1', 'cb2', 'cb3', 'cb4']]),
};
// 每句旋律真正开始的位置（按拍，从这一段的弱起算起；从音频里逐音扒出来的）：主歌第二句在第 6 拍，副歌 A/B 各句带半拍或一拍的弱起
const LY_BEATS = { v1: [0, 6], v2: [0, 6], ca: [0, 4.5, 8.5, 12.5], cb: [0, 4.75, 7.75, 10.75] };
function lineStart(g, a, b, i, n) {
  const B = LY_BEATS[g];
  if (B && B.length === n) return a + B[i] * (g === 'v2' && a < 30 ? .51 : (b - a) / 16);
  const x = a + (b - a) * i / n, j = bs(beatT, x + .35); return i && j >= 0 && Math.abs(beatT[j] - x) < .5 ? beatT[j] : x;
}
const LINES = [];
{
  for (const g in LY_SLOT) LY_SLOT[g].forEach(([a, b, keys], rep) => {
    const n = keys.length;
    keys.forEach((key, i) => LINES.push({ key, rep: g[0] === 'c' ? rep : 0, a: lineStart(g, a, b, i, n), b: 0, end: b }));
  });
  [23.21, 25.31, 26.89, 29.75, 33.27].forEach((a, i) => LINES.push({ key: 'p' + (i + 1), rep: 0, a, b: 0, end: 35.042 }));
  LINES.sort((x, y) => x.a - y.a);
  LINES.forEach((L, i) => { const nx = LINES[i + 1]; L.b = nx && nx.a < L.end + .01 ? nx.a : L.end; });
  // 半拍网格：旋律音吸附到最近的半拍上，才和听到的节奏一致
  const grid = []; for (let i = 0; i < beatT.length; i++) { grid.push(beatT[i]); if (beatT[i + 1]) grid.push((beatT[i] + beatT[i + 1]) / 2); }
  const snapG = x => { const i = bs(grid, x); let best = x, bd = .2; for (const j of [i, i + 1]) if (grid[j] !== undefined && Math.abs(grid[j] - x) < bd) { bd = Math.abs(grid[j] - x); best = grid[j]; } return best; };
  const lead = t => t < 23.2 ? ['钢琴', '八音盒'] : t < 35 ? ['钢琴', '八音盒', '弦乐 · 拨奏'] : t < 57.9 ? ['小提琴组', '圆号'] : ['小提琴组', '小号', '花腔人声'];
  const ons = (name, t0, t1) => { const p = S.peaks[name], out = []; if (!p) return out; for (let i = 1; i < p.length; i++) { const t = i * S.bin; if (t >= t0 && t < t1 && p[i] - p[i - 1] > 12 && p[i] > 50) out.push(t); } return out; };
  for (const L of LINES) {
    let raw = L.a > 248 ? S.mel.map(r => r[0]).filter(t => t >= L.a - .05 && t < L.b - .1) : [].concat(...lead(L.a).map(nm => ons(nm, L.a - .1, L.b - .15))).map(snapG);
    raw.push(L.a); raw.sort((x, y) => x - y);
    const nt = []; for (const t of raw) if (t >= L.a - .01 && t < L.b - .1 && (!nt.length || t - nt[nt.length - 1] > .22)) nt.push(t);
    // 音太少时用拍子补齐
    if (nt.length < 4) { for (const bt of beatT) if (bt > L.a + .1 && bt < L.b - .1 && !nt.some(x => Math.abs(x - bt) < .2)) nt.push(bt); nt.sort((x, y) => x - y); }
    L.n = nt;
  }
}
const lineOf = key => LINES.filter(L => L.key === key);
const LN = k => lineOf(k)[0];
// 这句里已经响过几个音、最近一个音过去多久
function noteAt(L, t) { const i = bs(L.n, t); return { i, last: i >= 0 ? L.n[i] : L.a, d: i >= 0 ? t - L.n[i] : 1e9, N: L.n.length }; }
// 按音推进的进度：每个音往前跨一步，步与步之间有一个短促的缓动
function stepK(L, t, a = 0, b = 1) { const q = noteAt(L, t); if (q.i < 0) return 0; return clamp(a + (b - a) * (q.i + EO(clamp(q.d / .26))) / q.N); }
const pulseL = (L, t, w = .22) => { const q = noteAt(L, t); return q.i < 0 ? 0 : Math.exp(-q.d / w); };
// 墨线的“不安”：直接写进笔迹（在预计算前就得准备好）
const LV1B = LN('v1b');
function inkMood(t) {
  const w = ss(LV1B.a, LV1B.a + .4, t) * (1 - ss(LV1B.b - .5, LV1B.b, t)); if (w <= 0) return 0;
  const q = noteAt(LV1B, t), sk = q.i >= 0 && q.i % 3 === 1 ? Math.exp(-q.d / .09) * .55 : 0;
  return w * (.11 * Math.sin(t * 37) + .07 * Math.sin(t * 23 + 1) + .05 * Math.sin(t * 61) - sk);
}

// ===== 绘制：只保留「你追的风」「沙漠有海」两句 =====
const LFX = {};
function polyStroke(pts, colr, a, lw) { lw *= LFX.lw || 1; if (!pts || pts.length < 2) return; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.strokeStyle = rgba(colr, a); ctx.lineWidth = lw; ctx.stroke(); }
const lineAlpha = (L, t, fi = .35, fo = .6) => ss(L.a - .05, L.a + fi, t) * (1 - ss(L.b - fo, L.b + .15, t));

function drawLyricFX(t, st, nk, film, inkC, sunC, goldC, silvC, xf) {
  const cq = at3(CQ, t), D = len(sub(cq, CAM.p));
  const SILVER = mixC([128, 140, 160], [236, 240, 250], nk);
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const sc = scale * dpr;
  LFX.lw = 1 + .9 * film;
  const act = LINES.filter(L => !(t < L.a - .1 || t > L.b + 3.2 || (L.a > 178.9 && L.a < 201.3)) && (L.key === 'ca1' || L.key === 'ca2'));
  if (act.length) shadowGroup(rgba([70, 24, 36], .55 * film), film > .2 ? 5 * sc : 0, () => {
  for (const L of act) {
    // 织浑天仪那段只写《上邪》，不放歌词插画（见上面 act 的过滤）
    const rep = L.rep, big = 1 + .12 * rep, a = lineAlpha(L, t);
    if (L.key === 'ca1') { // 你追的风：一阵阵风从画面里吹过
      if (t > L.b + .8) continue;
      L.n.forEach((tn, j) => { for (let m = 0; m < 4; m++) { const u = (t - tn - m * .1) / 1.6; if (u < 0 || u > 1) continue; const h = hash(j * 7.1 + m * 2.3 + rep), y0 = H * (.25 + .5 * h), x1 = -200 + (W + 500) * E(u), len0 = 420 + 320 * h;
        const g = ctx.createLinearGradient(x1 - len0, 0, x1, 0); const wc = mixC(mixC(inkC, silvC, .55), [255, 250, 240], nk); g.addColorStop(0, rgba(wc, 0)); g.addColorStop(1, rgba(wc, .75 * Math.sin(PI * u)));
        ctx.strokeStyle = g; ctx.lineWidth = 1.8 + 1.4 * h; ctx.beginPath(); for (let s = 0; s <= 16; s++) { const x = x1 - len0 * (1 - s / 16), y = y0 + 26 * Math.sin(x / 170 + h * 9) - 30 * u; s ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
        for (let q = 0; q < 2; q++) { const x = x1 - len0 * .2 * q, y = y0 + 26 * Math.sin(x / 170 + h * 9) - 30 * u - 8; ctx.save(); ctx.translate(x, y); ctx.rotate(t * 6 + q + h * 9); if (!drawA('petal' + ((j + m + q) % 6), nk, -11, -11 * Math.abs(Math.sin(t * 5 + h * 9 + q)), 22, 22 * Math.abs(Math.sin(t * 5 + h * 9 + q)) + 1, .9 * Math.sin(PI * u))) { ctx.fillStyle = rgba(rep === 3 ? sunC : mixC(sunC, LIGHT, .35), .7 * Math.sin(PI * u)); ctx.beginPath(); ctx.ellipse(0, 0, 5, 2.4, 0, 0, TAU); ctx.fill(); } ctx.restore(); } } });
    }
    if (L.key === 'ca2') { // 沙漠有海：沙丘线化成海浪
      const mid = L.n[Math.floor(L.n.length / 2)] || (L.a + L.b) / 2, q0 = at3(CQ, L.a), f0 = nrm([CAM.f[0], 0, CAM.f[2]]), r0 = [f0[2], 0, -f0[0]], S0 = D / 10 * big;
      const kD = E(P(t, L.n[1] || L.a + .3, mid)), aD = a * (1 - ss(L.b - .3, L.b + 1.5, t));
      for (let j = 0; j < 6; j++) { const pts = []; for (let i = 0; i <= 60; i++) { const x = (i / 60 - .5) * 26 * S0, z = (4 + 3.2 * j) * S0, ph = x / (3.2 * S0) + j * 1.3;
        const tri = 1 - 2 * Math.abs((ph / TAU % 1 + 1) % 1 - .5) * 2, dune = .55 * S0 * Math.max(0, tri) ** 1.6, wave = .12 * S0 * Math.sin(ph * 2 + t * 2.2);
        const y = lerp(dune, wave, kD), p = add([q0[0], 0, q0[2]], add(mul(r0, x), mul(f0, z))); p[1] = y; const s = proj(p); if (s) pts.push(s); }
        polyStroke(pts, mixC([176, 122, 52], mixC([96, 116, 140], SILVER, nk), kD), aD * (1 - j * .1), 2); }
    }
  }
  });
  ctx.restore();
}
window.__LINES = LINES;
