// 《落日亲吻银光海》圆满版 · 三维线条实时动画
// 两支笔（墨线＝海，橙线＝落日）在三维空间里随音乐运动，身后留下的轨迹就是画面；
// 镜头是一台带阻尼的三维相机，一镜到底地追着笔走。画面是时间 t 的纯函数：render(t)。
{
const S = window.SCORE;
const W = 1920, H = 1080, DUR = S.dur, RATE = 120, PI = Math.PI, TAU = PI * 2;
const F = 1350; // 焦距（像素）

// ---------- 工具 ----------
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const lerp = (a, b, k) => a + (b - a) * k;
const P = (t, a, b) => clamp((t - a) / (b - a));
const E = k => k < .5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
const E2 = k => k * k * (3 - 2 * k);
const EO = k => 1 - (1 - k) ** 3;
const ss = (a, b, t) => E2(P(t, a, b));
const hash = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const gauss = (x, w) => Math.exp(-((x / w) ** 2));
function bs(arr, t) { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m] <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; }
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const lv = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const rotY = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]; };
const rotX = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]; };
const bez = (p0, p1, p2, u) => { const v = 1 - u; return [v * v * p0[0] + 2 * v * u * p1[0] + u * u * p2[0], v * v * p0[1] + 2 * v * u * p1[1] + u * u * p2[1], v * v * p0[2] + 2 * v * u * p1[2] + u * u * p2[2]]; };

// ---------- 音乐数据 ----------
const col = (rows, i = 0) => rows.map(r => r[i]);
const peaks = {}; for (const k in S.peaks) peaks[k] = Float32Array.from(S.peaks[k], v => (v / 255) ** 2);
function amp(name, t) {
  const p = peaks[name]; if (!p) return 0;
  const x = t / S.bin - .5, i = Math.floor(x), f = x - i;
  return lerp(p[clamp(i, 0, p.length - 1)], p[clamp(i + 1, 0, p.length - 1)], f);
}
function mkEnv(times, amps) {
  return (t, dec, att = .012) => {
    const i = bs(times, t); let s = 0;
    for (let j = i; j >= 0 && j > i - 5; j--) {
      const d = t - times[j]; if (d > dec * 7) break;
      s += (amps ? amps[j] : 1) * (d < att ? d / att : Math.exp(-(d - att) / dec));
    }
    return s;
  };
}
// 心电脉冲形状：尖峰、回落、小余波
const ecgShape = d => d < -.02 || d > .32 ? 0 : gauss(d - .035, .02) - .38 * gauss(d - .09, .03) + .12 * gauss(d - .2, .05);
function mkEcg(times, amps) {
  return t => { const i = bs(times, t + .02); let s = 0; for (let j = i; j >= 0 && j > i - 4; j--) { const d = t - times[j]; if (d > .35) break; s += (amps ? amps[j] : 1) * ecgShape(d); } return s; };
}
const hbRows = side => S.hb.filter(r => r[2] === side);
const hb0 = hbRows(''), hbLr = hbRows('L'), hbRr = hbRows('R');
const ecgC = mkEcg(col(hb0), hb0.map(r => r[1] ? 1 : .55));
const ecgL = mkEcg(col(hbLr), hbLr.map(r => r[1] ? 1 : .55));
const ecgR = mkEcg(col(hbRr), hbRr.map(r => r[1] ? 1 : .55));
const ecgMel = mkEcg(col(S.mel), S.mel.map(r => r[2] / 110));
const beatT = col(S.beat), beatEnv = mkEnv(beatT);
const barT = S.beat.filter(r => r[1]).map(r => r[0]), barEnv = mkEnv(barT);
const bdT = col(S.bd), bdEnv = mkEnv(bdT, S.bd.map(r => r[1] / 127));
const accDrum = S.acc.filter(r => r[1] === 0), accCym = S.acc.filter(r => r[1] === 1);
const drumEnv = mkEnv(col(accDrum), accDrum.map(r => r[2] / 127));
const cymEnv = mkEnv(col(accCym));
const bellT = col(S.bell), bellEnv = mkEnv(bellT);
const deepT = col(S.deep);
const fireBeats = beatT.filter(t => t >= 80 && t < 84.3);
const drums = t => bdEnv(t, .22) + drumEnv(t, .3);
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

// ---------- 分镜：每段给出两支笔的位置、相机意图、太阳与环境 ----------
const UP = [0, 1, 0];
function st0(o) { return Object.assign({ night: 0, warm: 0, fog: 170, tl: 46, sea: 1, roll: 0 }, o); }

// A 前奏：墨线在空中舒展，镜头绕着它转，最后笔落到水面
function inkA(t) {
  const k = clamp(t / 6.45), ke = E(k);
  return [-5 + 1.55 * t, .05 + 3.1 * (1 - ke) + .45 * Math.sin(1.4 * t) * (1 - k), 14 + 2 * Math.sin(.7 * t)];
}
const sunObjA = t => ({ c: [11, 2.2 + .4 * t, 84], r: 7, d: .5, o: .5 * ss(2.4, 6.45, t) });
const sunOnCircle = (so, th, rr = 1) => [so.c[0] + so.r * rr * Math.cos(th), so.c[1] + so.r * rr * Math.sin(th), so.c[2]];
const thA = t => PI - .55 * PI * E(P(t, 3, 6.45));
function sA(t) {
  const k = clamp(t / 6.45), a = -.95 + .72 * E(k), q = [1, 1.3, 13], R = 10 - k, h = 1.7 - .45 * k;
  const so = sunObjA(t);
  return st0({ ink: inkA(t), sun: sunOnCircle(so, thA(t), 1), cam: { p: [q[0] + R * Math.sin(a), q[1] + h, q[2] - R * Math.cos(a)], q }, so, warm: .05 * k, roll: -.05 * (1 - k) });
}
// B 暗恋：墨线贴着海面向前走，心跳被画成一路远去的心电图；橙线悄悄描着远处的太阳
function inkB(t) { const u = t - 6.45; return [5 + 2.7 * u, .05 + .95 * ecgC(t) + inkMood(t), 12 + 3.2 * Math.sin(.38 * u) + .15 * u]; }
const sunObjB = t => { const u = t - 6.45; return { c: [5 + 2.7 * u + 6, 4.78 + .174 * u, 12 + .15 * u + 72], r: 7, d: .5, o: .5 + .35 * P(t, 6.45, 23.2) }; };
function sunB(t) {
  const so = sunObjB(t), u = t - 6.45, th = .45 * PI - TAU * u / 9.12;
  return sunOnCircle(so, th, 1 - .1 * P(u, 9.12, 18.24) + .06 * Math.sin(6 * th) * P(u, 9.12, 16.8) + .05 * ecgC(t));
}
function sB(t) {
  const ink = inkB(t);
  const u = t - 6.45, yw = .55 * Math.sin(.19 * u + .4), D = 9.5;
  return st0({ ink, sun: sunB(t), cam: { p: add(ink, [-1.5 - D * Math.sin(yw), 1.5 + .5 * Math.sin(.15 * u), -D * Math.cos(yw)]), q: add(ink, [3, .9, 10]) }, so: sunObjB(t), warm: .1 + .1 * P(t, 6.45, 23.2) });
}
// C 连接段：墨线螺旋上升，橙线离开太阳，划一道长弧落到墨线前方
const C0 = inkB(23.212), SC0 = sunB(23.212);
function tauC(t) { const u = t - 23.212; return u < 10.95 ? u : 10.95 + (u - 10.95) * (1 - .82 * ss(0, .35, u - 10.95)); }
function inkC(t) {
  const u = tauC(t), g = ss(0, 2.5, u);
  return [C0[0] + 2.7 * u, .05 + .27 * u + 1.1 * g * (1 - Math.cos(1.5 * u)) + .6 * ecgC(t), C0[2] + .15 * u + 1.7 * g * Math.sin(1.5 * u)];
}
const CEND = inkC(35.042);
const sunObjC = sunObjB(23.212);
function sunC(t) {
  const u = tauC(t), k = E(P(u, 0, 11.2)), tgt = [CEND[0] + 4.5, CEND[1] + 2.2, CEND[2] + 3];
  const p = bez(SC0, [(SC0[0] + tgt[0]) / 2 - 6, SC0[1] + 6, (SC0[2] + tgt[2]) / 2], tgt, k);
  const tr = .06 * ss(30, 34, t) * (1 - ss(34.6, 35.04, t));
  return add(p, [tr * Math.sin(t * 31), tr * Math.cos(t * 27), 0]);
}
function sC(t) {
  const ink = inkC(t), sun = sunC(t), u = t - 23.212;
  return st0({ ink, sun, cam: { p: add(ink, [-2.5 - .35 * u, 1.6 + .1 * u, -9 + .15 * u]), q: add(ink, [3, 1.6 + .12 * u, 10]) }, so: sunObjC, warm: .2 + .25 * ss(30, 35, t) });
}
// D 告白：弱起时两支笔一起扑向海面，正拍相触；橙线如风绕着墨线旋转前行
const M = [CEND[0] + .6, .35, CEND[2] + 3.6];
function phiOrb(t) { return 6.5 * (t - 35.764); }
function inkD(t) {
  if (t < 35.764) { const k = E(P(t, 35.042, 35.764)); return lv(inkC(35.042), M, k); }
  const u = t - 35.764;
  return [M[0] + 2.4 * Math.sin(.36 * u), .35 + 1.25 * EO(P(u, 0, 1.2)) + .7 * Math.sin(.52 * u) * P(u, 0, 2), M[2] + 3.2 * u];
}
function sunD(t) {
  if (t < 35.764) { const k = P(t, 35.042, 35.764); return lv(sunC(35.042), M, k * k); }
  const u = t - 35.764, R = 1.35 * EO(P(u, 0, .8)) + .35 * barEnv(t, .5), ph = phiOrb(t), ink = inkD(t);
  return add(ink, [R * Math.cos(ph), R * Math.sin(ph), 0]);
}
function sD(t) {
  const ink = inkD(t), u = Math.max(0, t - 35.764), b = .25 + 1.0 * E(P(u, 0, 10.7));
  return st0({ ink, sun: sunD(t), cam: { p: add(ink, [-11 * Math.cos(b), 2.6 + 2 * Math.sin(b), -3 - 7 * Math.sin(b)]), q: add(ink, [0, .3, 2]) }, so: { c: [M[0] + 10, 7.5, M[2] + 150], r: 6, o: .9 }, warm: .45, roll: .06 * Math.sin(u * .3) });
}
// E 副歌 B 句：两线一同盘成上升的大螺旋，镜头在外面反向环绕
const S0 = inkD(46.471), CE = add(S0, [7, 0, 0]);
function pcE(t) { const u = t - 46.471; return [CE[0] - 7 * Math.cos(.42 * u), S0[1] + .27 * u, CE[2] + 7 * Math.sin(.42 * u)]; }
function frameE(t) {
  const u = t - 46.471, T = nrm([7 * .42 * Math.sin(.42 * u), .27, 7 * .42 * Math.cos(.42 * u)]);
  const N1 = nrm([T[2], 0, -T[0]]), N2 = cross(T, N1); return { T, N1, N2 };
}
function inkE(t) { return pcE(t); }
function sunE(t) {
  const { N1, N2 } = frameE(t), R = 1.15 + .35 * barEnv(t, .5), ph = phiOrb(t);
  return add(pcE(t), add(mul(N1, R * Math.cos(ph)), mul(N2, R * Math.sin(ph))));
}
function sE(t) {
  const u = t - 46.471, g = .4 - .1 * u;
  return st0({ ink: inkE(t), sun: sunE(t), cam: { p: add(CE, [-16 * Math.cos(g), 4 + .55 * u, -16 * Math.sin(g)]), q: add(CE, [0, 1.5 + .25 * u, 0]) }, so: { c: [CE[0], 8, CE[2] + 140], r: 6, o: .9 }, warm: .5, roll: -.05 });
}
// F 教堂：墨线一拱接一拱画出伸向远方的中殿，镜头从拱下穿行；橙线在尽头画玫瑰窗，再沿拱绕成藤
const ARCH_A = 3.2, ARCH_HP = 4.2, ARCH_H = 3.4, ARCH_D = 4.2;
const archBars = barT.filter(t => t >= 58.6 && t < 80.1);
const NX = CE[0], ZN = CE[2] + 16;
const ARCHES = [];
{
  const a = ARCH_A, rho = (a * a + ARCH_H * ARCH_H) / (2 * a), cx = -a + rho, al = Math.atan2(ARCH_H, -cx);
  const arcL = [], arcR = [];
  for (let i = 0; i <= 40; i++) { const q = lerp(PI, al, i / 40); arcL.push([cx + rho * Math.cos(q), ARCH_HP + rho * Math.sin(q)]); }
  for (let i = 0; i <= 40; i++) { const q = lerp(PI - al, 0, i / 40); arcR.push([-cx + rho * Math.cos(q), ARCH_HP + rho * Math.sin(q)]); }
  const shape = [[-a, 0], [-a, ARCH_HP], ...arcL, ...arcR, [a, ARCH_HP], [a, 0]];
  for (let k = 0; k < archBars.length - 1; k++) {
    const z = ZN + k * ARCH_D, s = k % 2 ? -1 : 1;
    const pts = shape.map(([x, y]) => [NX + s * x, y, z]);
    pts.push([NX + s * a, 0, z + ARCH_D]);
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + len(sub(pts[i], pts[i - 1])));
    ARCHES.push({ t0: archBars[k], t1: archBars[k + 1], pts, cum, z });
  }
}
function polyAt(A, u) {
  const L = A.cum[A.cum.length - 1] * clamp(u); let i = 1; while (i < A.cum.length - 1 && A.cum[i] < L) i++;
  const seg = A.cum[i] - A.cum[i - 1], k = seg > 0 ? (L - A.cum[i - 1]) / seg : 0; return lv(A.pts[i - 1], A.pts[i], k);
}
const ZR = ZN + ARCHES.length * ARCH_D + 4.5, ROSE = [NX, 5.4, ZR];
function inkF(t) {
  if (t < ARCHES[0].t0) return ARCHES[0].pts[0];
  for (const A of ARCHES) if (t < A.t1) return polyAt(A, E2(P(t, A.t0, A.t1)) * .25 + P(t, A.t0, A.t1) * .75);
  const A = ARCHES[ARCHES.length - 1]; return polyAt(A, 1);
}
function archZ(t) { if (t < ARCHES[0].t0) return ZN; for (const A of ARCHES) if (t < A.t1) return A.z + ARCH_D * P(t, A.t0, A.t1); return ARCHES[ARCHES.length - 1].z + ARCH_D; }
function rosePt(t) {
  const th = TAU * P(t, 58.62, 70.05), r = 2.4 * (.28 + .72 * Math.abs(Math.cos(4 * th)));
  return [ROSE[0] + r * Math.cos(th + PI / 2), ROSE[1] + r * Math.sin(th + PI / 2), ROSE[2]];
}
// 花腔：橙线从第一拱起沿墨线的拱绕成藤蔓，速度更快
function vine(t) {
  const u = P(t, 70.3, 79.9) * (ARCHES.length - .001), k = Math.floor(u), A = ARCHES[Math.min(k, ARCHES.length - 1)];
  const f = u - k, p = polyAt(A, f), p2 = polyAt(A, Math.min(1, f + .01));
  const T = nrm(sub(p2, p)), N1 = nrm(cross(T, [0, 0, 1])), N2 = cross(T, N1), v = t * 9;
  const r = .38 + .1 * amp('花腔人声', t);
  return add(p, add(mul(len(N1) > .1 ? N1 : [1, 0, 0], r * Math.cos(v)), mul(N2, r * Math.sin(v))));
}
function sunF(t) { return t < 70.05 ? rosePt(Math.max(t, 58.62)) : vine(t); }
function sF(t) {
  const z = archZ(t);
  const cz = ZN - 9 + .55 * (z - ZN), u = t - 57.9;
  return st0({ ink: inkF(t), sun: sunF(t), cam: { p: [NX + 1.6 * Math.sin(.21 * u), 2.4 + .9 * Math.sin(.13 * u + 1), cz], q: [NX - .5 * Math.sin(.17 * u), 4.6, ZR + 2] }, so: { c: [NX, 6.5, ZR + 90], r: 8, d: .45, o: .8 }, warm: .35, fog: 140, tl: 60 });
}
// G 礼花：穿过玫瑰窗，橙线在每一拍跃到一朵礼花的中心
const BURST = [[-4.5, 8, 10], [4.5, 9, 14], [-6, 9.5, 18], [5.5, 10, 22], [-1, 11.5, 26], [1, 12.5, 31]].map(b => [NX + b[0], b[1], ZR + b[2]]);
const GEND = inkF(80.05);
function inkG(t) { const u = t - 80.05; return [NX + .5 * Math.sin(2 * u), lerp(GEND[1], 5.4, ss(0, .8, u)) + 1.2 * Math.max(0, u - .4), GEND[2] + (ROSE[2] - GEND[2]) * EO(P(u, 0, 1.2)) + 5 * Math.max(0, u - .6)]; }
function sunG(t) {
  const n = fireBeats.length; let j = bs(fireBeats, t);
  if (j < 0) return BURST[0];
  if (t >= 83.62) { const k = Math.floor(P(t, 83.62, 84.336) * 4); return add(BURST[5], [0, 1.4 * k + 1.4 * EO((P(t, 83.62, 84.336) * 4) % 1), 1.5 * k]); }
  j = Math.min(j, 5); const a = BURST[j], b = BURST[Math.min(j + 1, 5)], u = P(t, fireBeats[j], fireBeats[Math.min(j + 1, n - 1)] || fireBeats[j] + .71);
  return add(lv(a, b, E(u)), [0, 1.6 * Math.sin(PI * u), 0]);
}
function sG(t) {
  const u = t - 80.05;
  return st0({ ink: inkG(t), sun: sunG(t), cam: { p: [NX, lerp(3.3, 7.5, E(P(u, 0, 4.3))), lerp(ZR - 8, ZR + 5, E(P(u, 0, 4.3)))], q: [NX, 9.5, ZR + 28] }, so: { c: [NX, 13, ZR + 64], r: 8, o: .9 }, warm: .3 + .4 * P(u, 2.8, 4.3), roll: .05 * Math.sin(u * 1.4) });
}
// H 升调副歌：太阳近在眼前，橙线绕日画圈，每个鼓点在线上开一片花瓣，一圈下来拼成太阳花；墨线在倾斜的轨道上环绕
const SH = [NX, 13, ZR + 64];
function sunH(t) {
  const u = t - 84.336, th = PI / 2 + .56 * u, B = ss(95.04, 96.2, t);
  const r = 10.5 + 1.6 * B; // 半径平滑：鼓点不再让线跳出锯齿，改由线上开出的花瓣表现
  return [SH[0] + r * Math.cos(th), SH[1] + r * Math.sin(th), SH[2]];
}
function inkH(t) {
  const u = t - 84.336, psi = -PI / 2 + .42 * u, inc = .95, pr = .05 * u + .9 * ss(95.04, 105, t);
  let p = [16 * Math.cos(psi), 0, 16 * Math.sin(psi)];
  p = rotX(p, -inc); p = rotY(p, pr);
  return add(SH, p);
}
function sH(t) {
  const u = t - 84.336;
  return st0({ ink: inkH(t), sun: sunH(t), cam: { p: add(SH, rotY([0, -5 + 4 * Math.sin(.2 * u), -44 + 8 * Math.sin(.15 * u)], -.7 + 1.5 * E(P(u, 0, 21.5)))), q: add(SH, [0, -1, 0]) }, so: { c: SH, r: 8, d: .72, o: .97 }, warm: 1, fog: 240, roll: .04 * Math.sin(u * .2) });
}
// I 收束：两支笔从高空滑向海面两端
const ZJ = SH[2] - 18;
function sI(t) {
  const k = E(P(t, 105.86, 108.76)), tt = 105.86 + (t - 105.86) * .3;
  const ink = lv(inkH(tt), [NX - 8, 1, ZJ], k), sun = lv(sunH(tt), [NX + 8, 1, ZJ], k);
  return st0({ ink, sun, cam: { p: lv(add(SH, rotY([0, -5 + 4 * Math.sin(.2 * 21.52), -44 + 8 * Math.sin(.15 * 21.52)], .8)), [NX, 3.4, ZJ - 11], k), q: lv(SH, [NX, 1.2, ZJ + 12], k) }, so: { c: lv(SH, [NX, 6, ZJ + 160], k), r: 8, d: lerp(.72, .5, k), o: .95 }, warm: lerp(.9, .3, k), fog: lerp(240, 170, k), tl: 18 });
}
// J/K/L 双向奔赴：两线从两侧向前并行、心跳各自写在线上，渐渐同频，最后拧成双螺旋
function zJ(t) { return ZJ + 2.8 * (t - 108.76); }
function sepJ(t) { const u = t - 108.76; return lerp(lerp(8, 2.6, E(P(u, 0, 12))), 1.3, E(P(u, 12, 22))); }
function lunge(t, odd) { if (t < 114.76 || t > 120.76) return 0; const v = (t - 114.76) / 1.5, k = Math.floor(v); return (k % 2 === (odd ? 1 : 0)) ? 1.1 * Math.sin(PI * (v - k)) : 0; }
let NOBEAT = false, CARPET = null; // 红毯用：两条线去掉心跳尖峰后的平滑轨迹
function pairJ(t) {
  const z = zJ(t), s = sepJ(t), c = ss(120.76, 132.76, t);
  const w = ss(118, 122, t) * (1 - ss(130.5, 133.5, t)), ph = lerp(2.2, 0, c);
  const yI = 1.0 + (NOBEAT ? 0 : .85 * ecgL(t)) + w * .7 * Math.sin(1.3 * (t - 108.76));
  const yS = 1.0 + (NOBEAT ? 0 : .85 * ecgR(t)) + w * .7 * Math.sin(1.3 * (t - 108.76) + ph);
  return { ink: [NX - s + lunge(t, 0), yI, z], sun: [NX + s - lunge(t, 1), yS, z] };
}
function helixL(t) {
  const z = zJ(t), ph = PI + 3.6 * (t - 132.76) * ss(132.76, 134.5, t), R = 1.3, ax = [NX, 1.0 + .6 * ss(132.76, 136, t) + .4 * ss(140, 144.7, t) * (t - 140), z];
  const hl = NOBEAT ? 0 : ecgL(t) * .3, hr = NOBEAT ? 0 : ecgR(t) * .3;
  return { ink: add(ax, [R * Math.cos(ph), R * Math.sin(ph) + hl, 0]), sun: add(ax, [-R * Math.cos(ph), -R * Math.sin(ph) + hr, 0]), ax };
}
function sJ(t) {
  const pr = t < 132.76 ? pairJ(t) : helixL(t), z = zJ(t);
  const b = 1.15 * E(P(t, 132.76, 141)), m = lv(pr.ink, pr.sun, .5);
  const sw = .35 * Math.sin(.16 * (t - 108.76));
  const p = t < 132.76 ? [NX - 12 * Math.sin(sw), 4.6, z - 12 * Math.cos(sw)] : [NX - 9 * Math.sin(b + sw * (1 - b)), 2.4 + 2 * Math.sin(b), z - 9 * Math.cos(b) - 1];
  return st0({ ink: pr.ink, sun: pr.sun, cam: { p, q: t < 132.76 ? [NX, 1.0, z + 8] : add(m, [0, 0, 3]) }, so: { c: [NX, 6 - 2 * P(t, 108.76, 144.76), ZJ + 160 + 2.8 * (t - 108.76)], r: 8, d: .5, o: .95 }, warm: .3, tl: 18 });
}
// M/N/O/P 婚礼：两枚交扣的戒指；随后两线缠绕戒指；深钟时两笔沿八条经线织出浑天仪
const WC = [NX, 5.2, zJ(144.76) + 10], FILM_SUN = [NX + 14, 9, zJ(144.76) + 10 + 204];
const CA = add(WC, [-1.6, 0, 0]), CB = add(WC, [1.6, 0, 0]), RR = 3.2, SPH = 7.6;
const ringA = u => add(CA, [RR * Math.cos(u), RR * Math.sin(u), 0]);
const ringB = u => add(CB, [RR * Math.cos(u), 0, RR * Math.sin(u)]);
// 戒带宽度：第二条边线沿各自的环轴偏开 BW
const BW = .42, ringA2 = u => add(ringA(u), [0, 0, BW]), ringB2 = u => add(ringB(u), [0, BW, 0]);
const RING_TAU = [[145.0, 150.05], [172.95, 178.35]], isRingTau = tau => (tau >= 145.0 && tau <= 150.05) || (tau >= 172.95 && tau <= 178.35);
// 墨线戒顶的钻石：笔描第二圈经过环顶那一刻之后的第一拍长出来
const Einv = y => { let lo = 0, hi = 1; for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (E(m) < y) lo = m; else hi = m; } return lo; };
const windU = tau => -PI / 2 + TAU * P(tau, 150.76, 172.29);
function windB(t, u, v, r) { const er = [Math.cos(u), 0, Math.sin(u)]; return add(ringB(u), add(mul(er, r * Math.cos(v)), mul([0, 1, 0], r * Math.sin(v)))); }
function windA(t, u, v, r) { const er = [Math.cos(u), Math.sin(u), 0]; return add(ringA(u), add(mul(er, r * Math.cos(v)), mul([0, 0, 1], r * Math.sin(v)))); }
// 浑天仪按真的结构织：外层六合仪（子午、地平、外赤道，固定不动），中层三辰仪（赤经、黄道、白道，绕极轴转），内层四游仪（双环，反向转得快些）
// 每个深钟画一道环：两支笔从同一点出发、各走半圈，在对面会合；换环时笔尖悄悄飞到下一道环的起点，这一小段不留线
const rotAx = (v, k, a) => { const c = Math.cos(a), s = Math.sin(a), d = dot(k, v), x = cross(k, v); return [v[0] * c + x[0] * s + k[0] * d * (1 - c), v[1] * c + x[1] * s + k[1] * d * (1 - c), v[2] * c + x[2] * s + k[2] * d * (1 - c)]; };
const POLE = nrm([0, Math.cos(.62), Math.sin(.62)]), POLE_P = nrm(cross(POLE, [1, 0, 0]));
// 两支笔分工：墨线（白）织外层不动的六合仪——子午、地平、外赤道，再穿一根极轴；红线织里面会转的三辰仪（赤经、黄道、白道）和四游环
// 每个深钟只有一支笔画一整圈；画完的笔悄悄飞到自己下一道环的起点，在那里等（飞的这段不留线）
const ARM_R = { o: SPH, i: SPH * .86, f: SPH * .7 };
const ARM = (() => {
  const UP = [0, 1, 0], X = [1, 0, 0], d = deepT;
  const mk = (n, start, R, spin, main, pen, b) => { n = nrm(n); const e1 = nrm(start); return { n, R, e: [e1, cross(n, e1)], spin, main, pen, b }; };
  const isec = (A, n, hint) => { const v = nrm(cross(A.n, nrm(n))); return dot(v, hint) >= 0 ? v : mul(v, -1); };
  const r0 = mk(X, UP, ARM_R.o, 0, 1, 'i', 0);                                                    // 子午环：从北极起笔
  const r1 = mk(UP, isec(r0, UP, r0.e[0]), ARM_R.o, 0, 1, 'i', 2);                               // 地平环
  const r2 = mk(POLE, isec(r1, POLE, r1.e[0]), SPH * .985, 0, 1, 'i', 4);                           // 外赤道环
  const r3 = mk(POLE_P, POLE, ARM_R.i, .11, 0, 's', 1);                                           // 赤经环（含极轴）
  const nE = rotAx(POLE, X, .41), r4 = mk(nE, isec(r3, nE, r3.e[0]), ARM_R.i, .11, 0, 's', 3);    // 黄道环：和赤道斜 23.5°
  const nW = rotAx(POLE, POLE_P, -.5), r5 = mk(nW, isec(r4, nW, r4.e[0]), SPH * .83, .11, 0, 's', 5); // 白道环
  const r6 = mk(X, POLE, ARM_R.f, -.24, 0, 's', 7);                                               // 四游环
  return [r0, r1, r2, r3, r4, r5, r6].map(r => { const t0 = d[r.b], dur = r.b < 7 ? Math.min(2.3, d[r.b + 1] - t0 - .35) : 201.15 - t0; return { ...r, t0, done: t0 + dur }; });
})();
const AXIS = { t0: deepT[6], done: deepT[6] + 1.6, a: add(WC, mul(POLE, -SPH * 1.12)), b: add(WC, mul(POLE, SPH * 1.12)) };
// 浑天仪第 j 道环上角度 θ 处（物件坐标，不含环自己的转动）
const armPt = (j, th) => { const r = ARM[j]; return add(WC, add(mul(r.e[0], r.R * Math.cos(th)), mul(r.e[1], r.R * Math.sin(th)))); };
const armTh = (j, v) => { const r = ARM[j], q = sub(v, WC); return Math.atan2(dot(q, r.e[1]), dot(q, r.e[0])); };
// 画完之后各层慢慢转起来（先缓后匀）
const armAng = (j, t) => { const x = Math.max(0, t - ARM[j].done), sp = ARM[j].spin; return sp * (x - 1.5 * (1 - Math.exp(-x / 1.5))) + Math.sign(sp) * PI / 8 * hovSteps(t); };
const armSpin = (j, t, v) => { const a = armAng(j, t); return a ? add(WC, rotAx(sub(v, WC), POLE, a)) : v; };
// 每支笔的行程：画（留线）/ 飞到下一道环的起点（不留线）/ 等
const ARM_SEQ = (() => {
  const S = { i: [], s: [] };
  for (const pen of ['i', 's']) {
    const L = ARM.map((r, j) => ({ ...r, j })).filter(r => r.pen === pen).sort((a, b) => a.t0 - b.t0), Q = S[pen];
    L.forEach((r, k) => {
      Q.push({ t0: r.t0, t1: r.done, k: 'draw', j: r.j, f: u => armPt(r.j, TAU * E(u)) });
      const nx = L[k + 1], end = armPt(r.j, 0), te = r.done + .7;
      { const to = nx ? armPt(nx.j, 0) : pen === 'i' ? AXIS.a : end, mid = add(lv(end, to, .5), mul(nrm(sub(lv(end, to, .5), WC)), 1.2)); Q.push({ t0: r.done, t1: te, k: 'hide', f: u => bez(end, mid, to, E(u)) }); }
    });
    if (pen === 'i') Q.push({ t0: AXIS.t0, t1: AXIS.done, k: 'draw', j: -1, f: u => lv(AXIS.a, AXIS.b, E(u)) });
  }
  return S;
})();
function armPen(pen, t) {
  const Q = ARM_SEQ[pen]; let last = Q[0].f(0);
  for (const g of Q) { if (t < g.t0) return { p: last, k: 'wait' }; if (t <= g.t1) return { p: g.f(P(t, g.t0, g.t1)), k: g.k, j: g.j }; last = g.f(1); }
  return { p: last, k: 'wait' };
}
// 笔迹第 tau 时刻属于哪一段：-1 不在浑天仪里；-2 不留线；>=0 那道环；-3 极轴
const armOf = (pen, tau) => { if (tau < deepT[0] - .01 || tau > 201.2) return -1; const r = armPen(pen, tau); return r.k !== 'draw' ? -2 : r.j >= 0 ? r.j : -3; };
const MER_END = ARM.map(r => r.done);
function wedHeads(t) {
  if (t < 150.05) return { ink: ringA(-PI / 2 + TAU * E(P(t, 145.1, 149.6))), sun: ringB(-PI / 2 - TAU * E(P(t, 145.3, 149.9))) };
  if (t < 172.29) {
    const k = P(t, 150.76, 172.29), u = -PI / 2 + TAU * k, v = 22 * TAU * k, r = .44 + .14 * drums(t);
    const ink = windB(t, u, v, r), sun = windA(t, -u, -v + PI, r);
    if (t < 150.76) { const g = E(P(t, 150.05, 150.76)); return { ink: lv(ringA(-PI / 2 + TAU), ink, g), sun: lv(ringB(-PI / 2 - TAU), sun, g) }; }
    return { ink, sun };
  }
  const NP = add(WC, [0, SPH, 0]);
  if (t < deepT[0]) {
    // 两支笔从心口出发，一左一右各画半颗心，在心尖会合，再一起升到北极
    // 两支笔各沿自己那枚戒圈再描一圈，和第一圈并排——素线变成有宽度的戒带
    if (t < 173) { const e = wedHeads(172.289), k = E(P(t, 172.29, 173)); return { ink: lv(e.ink, ringA2(-PI / 2), k), sun: lv(e.sun, ringB2(-PI / 2), k) }; }
    if (t < 178.3) { const u = TAU * E(P(t, 173, 178.3)); return { ink: ringA2(-PI / 2 + u), sun: ringB2(-PI / 2 - u) }; }
    const k = E(P(t, 178.3, deepT[0] - .03)), ei = ringA2(-PI / 2), es = ringB2(-PI / 2);
    return { ink: bez(ei, add(WC, [-10, 1, -3]), armPt(0, 0), k), sun: bez(es, add(WC, [10, 1, -3]), armPt(3, 0), k) };
  }
  return { ink: armPen('i', t).p, sun: armPen('s', t).p };
}
// 爱心：画在物件坐标里，朝向按 176 秒时镜头的方向算好，画的时候正对镜头
let HE1 = [1, 0, 0];
const HSC = .37, HCY = -1.0;
function heartPt(u, side) { const x = 16 * Math.sin(u) ** 3, y = 13 * Math.cos(u) - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u); return add(add(WC, mul(HE1, side * x * HSC)), [0, HCY + (y + 2.5) * HSC, 0]); }
// 玫瑰：缠绕戒指的线圈在过门里顺着线流成一朵立体玫瑰——橙线是花，墨线是茎和叶
const RS0 = 150.76, RS1 = 172.29;
// 玫瑰按线描画法一笔画成：中心卷紧的花苞，外面三片内瓣、五片外瓣；每片花瓣从花托升起，沿着翻卷的瓣缘走一圈再落回花托
const PETALS = (() => {
  const L = [], ga = 2.39996;
  for (let k = 0; k < 3; k++) L.push({ phi: k * TAU / 3 + .4, w: .95, R: 1.05, H: 1.55, lip: .12, len: 1 });
  for (let k = 0; k < 5; k++) L.push({ phi: k * TAU / 5 + 1.1, w: .82, R: 2.0, H: 1.05, lip: .45, len: 1.35 });
  for (let k = 0; k < 5; k++) L.push({ phi: k * TAU / 5 + 1.1 + PI / 5, w: .78, R: 2.75, H: .55, lip: .7, len: 1.6 });
  let acc = 0; for (const q of L) { q.a = acc; acc += q.len; } for (const q of L) { q.a /= acc; q.b = q.a + q.len / acc; }
  return L;
})();
const RB = .22, BUD = .2;
function roseBloom(s) {
  const yb = -.75, base = (ang, r) => [r * Math.cos(ang), 0, r * Math.sin(ang)];
  if (s < BUD) { // 花苞：自下而上收紧的两圈半
    const u = s / BUD, th = u * 2.5 * TAU, r = .55 * (1 - .55 * u) * (.85 + .15 * Math.sin(3 * th));
    return add(WC, [1.35 * r * Math.cos(th), 1.25 * (yb + .9 + 1.0 * u), 1.35 * r * Math.sin(th)]);
  }
  const u = (s - BUD) / (1 - BUD); let q = PETALS[PETALS.length - 1]; for (const p of PETALS) if (u < p.b) { q = p; break; }
  const v = clamp((u - q.a) / (q.b - q.a));
  let ang, r, y;
  if (v < .28) { const a = E(v / .28); ang = q.phi - q.w; r = lerp(RB, q.R * .92, Math.sin(a * PI / 2)); y = lerp(yb, yb + q.H * .9, a); }
  else if (v < .72) { const b = (v - .28) / .44, sb = Math.sin(PI * b); ang = q.phi - q.w + 2 * q.w * b; r = q.R * (.92 + .12 * sb) + q.lip * sb; y = yb + q.H * (.9 + .15 * sb) - q.lip * .5 * sb * sb; }
  else { const a = E((v - .72) / .28); ang = q.phi + q.w; r = lerp(q.R * .92, RB, 1 - Math.cos(a * PI / 2)); y = lerp(yb + q.H * .9, yb, a); }
  return add(WC, [1.35 * r * Math.cos(ang), 1.25 * y, 1.35 * r * Math.sin(ang)]);
}
function stemAt(u) { return add(WC, [.45 * Math.sin(u * PI) + .09 * Math.cos(u * 46), -1.1 - 3.8 * u, .2 * Math.sin(u * PI * 1.5) + .09 * Math.sin(u * 46)]); }
function leaf(u, k) {
  const att = stemAt(k ? .7 : .45), dir = nrm(k ? [-1, .6, .35] : [1, .65, -.25]), perp = nrm(cross(dir, [0, 0, 1])), back = cross(dir, perp), a = TAU * u;
  return add(att, add(add(mul(dir, 2.3 * (1 - Math.cos(a)) / 2), mul(perp, .8 * Math.sin(a) * (1 - .3 * Math.cos(a)))), mul(back, .35 * Math.sin(a / 2))));
}
function roseStem(s) {
  if (s < .3) return stemAt(.45 * s / .3);
  if (s < .45) return leaf((s - .3) / .15, 0);
  if (s < .65) return stemAt(.45 + .25 * (s - .45) / .2);
  if (s < .8) return leaf((s - .65) / .15, 1);
  return stemAt(.7 + .3 * (s - .8) / .2);
}
// 线圈画出来两秒后就顺着线流进玫瑰：两点半起花苞先成形，边画边开，到 2:52 整朵开满
const roseK = (t, tau) => 0;
// 婚礼物件（戒指、缠绕、浑天仪）整体缓慢旋转；鼓点时轻微胀缩
// 戒指阶段整体缓慢转，好让镜头看全两枚戒指
// 真浑天仪外层（六合仪）是固定不动的，只有里面的三辰仪、四游仪绕极轴转；所以开始织浑天仪以后整体不再转，日夜兼程悬停时改成里面几层踩着拍子各转一格
let HOVB = null;
const hovSteps = t => { if (t < 202.9) return 0; HOVB ||= beatT.filter(b => b > 202.9 && b < 209.3); let n = 0; for (const b of HOVB) n += E(P(t, b, b + .3)); return n; };
function wedYaw(t) {
  const tc = Math.min(t, deepT[0]), x = Math.max(0, tc - 146); let y = .17 * (x - (1 - Math.exp(-x))) + .12 * Math.max(0, tc - 179.7) ** 1.3 * .3;

  return y;
}
{ const a = .6785 * (1 - E(P(176.5, 172.3, 203))); HE1 = rotY([Math.cos(a), 0, Math.sin(a)], -wedYaw(176.5)); }
function sW(t) {
  const h = wedHeads(t), az = t < 172.3 ? -.55 + .045 * (t - 145) : .6785 * (1 - E(P(t, 172.3, 203))), back = ss(172.3, 178, t), dist = lerp(15, 27, back) - 3 * ss(190, 201, t);
  const fs = ss(172.3, 177, t);
  return st0({ ink: h.ink, sun: h.sun, cam: { p: add(WC, [dist * Math.sin(az), 2.6 + 3 * ss(151, 158, t) * (1 - back) + 5 * back - 2.5 * ss(195, 203, t), -dist * Math.cos(az)]), q: add(WC, [0, -.3 + 1.5 * back - 1.2 * ss(195, 203, t), 0]) }, so: { c: lv([NX, 5, WC[2] + 150], FILM_SUN, fs), r: lerp(8, 7, fs), o: .9 }, warm: .4, tl: 64, fog: lerp(200, 320, fs) });
}
// Q/R 余生：黎明，两支笔回到海面，并肩向着落日前行，远山在两侧掠过
const ZR0 = WC[2] + 14, HV = add(WC, [0, 10, 34]), CAMW0 = { p: add(WC, [.03, 5.47, -24]), q: add(WC, [0, .18, 0]) };
function pairR(t) {
  // 两线并肩前行，像两股绳一样缓缓互绕；最后几小节靠拢成几乎一条线
  const u = t - 202.957, z = ZR0 + 4 * u, sw = NX + 3.2 * Math.sin(.11 * u), c = ss(235.36, 242, t);
  const a = 2.4 * u - 1.6 * Math.max(0, u - 32.4) * c, g = lerp(.75, .16, c), yc = .95 + .45 * Math.sin(.27 * u);
  return { ink: [sw - g * Math.cos(a), yc + g * Math.sin(a), z], sun: [sw + g * Math.cos(a), yc - g * Math.sin(a), z] };
}
function sR(t) {
  const pr = t < 202.957 ? pairR(202.957) : pairR(t), m = lv(pr.ink, pr.sun, .5), k = P(t, 202.96, 244.36), u = Math.max(0, t - 202.957), yw = .75 * Math.sin(.085 * u);
  if (t < 202.957) { const e = wedHeads(201.24), g = E(P(t, 201.24, 202.957)); pr.ink = lv(e.ink, pr.ink, g); pr.sun = lv(e.sun, pr.sun, g); }
  // 分乐句运镜：钢琴主题跟拍 → 行进主题绕到前方贴海回望 → 下一乐句升到高空俯瞰 → 两线合一时落回身后
  const b = ss(215.0, 218.6, t) * (1 - ss(221.6, 224.4, t)), c = ss(221.6, 226.5, t) * (1 - ss(233.5, 238.5, t)), w0 = Math.max(0, 1 - b - c);
  const az = yw * w0 + 2.35 * b - .5 * c, Rr = 9 + 1.5 * b + 9 * c, hh = (2.2 + .8 * Math.sin(.07 * u)) * w0 + .55 * b + 15 * c;
  let cam = { p: add(m, [-Rr * Math.sin(az), hh, -Rr * Math.cos(az)]), q: add(m, [0, .9 * w0 + 1.1 * b, 10 * w0 - 3 * b + 7 * c]) };
  // 日夜兼程：镜头先追着浑天仪往前，停在它身后仰望；化星之后再落回两支笔
  if (t < 213.6) {
    const e = E(P(t, 201.24, 204.4)), d = Math.max(0, t - 204.4), hp = { p: add(lv(CAMW0.p, add(WC, [0, 3, 6]), e), [.5 * Math.sin(.3 * d), .15 * Math.sin(.5 * d), .25 * d]), q: lv(CAMW0.q, HV, E(P(t, 201.24, 203.6))) };
    const g = E(P(t, 209.8, 213.6)); cam = { p: lv(hp.p, cam.p, g), q: lv(hp.q, cam.q, g) };
  }
  return st0({ ink: pr.ink, sun: pr.sun, cam, so: { c: [m[0] + 14, lerp(9, 4.6, E(k)), m[2] + 190], r: 7, o: .95 }, warm: lerp(.2, .7, k), tl: lerp(70, 40, ss(212, 216, t)), fog: 320 });
}
// S/T 回望：回到开头的构图——墨线贴海前行，主旋律的每个音在两线上同时跳动；橙线再描一次太阳
const RT = pairR(248.36), X0 = RT.ink[0], Z0 = RT.ink[2];
const sunObjT = t => ({ c: [X0 + 2.6 * clamp(t - 248.36, 0, 22.72) + 6, lerp(9, 3.6, E(P(t, 248.36, 271.08))) - 3.6 * E(P(t, 271.08, 276.2)), Z0 + 72], r: 7, d: .5 + .25 * ss(266, 272, t), o: .95 });
// 结尾：心跳照旧按时间跳，人却越走越快——从 265.43 起慢慢加速到超高速，海面一闪而过；镜头在 271.08 停住，两条线一路冲到地平线
const END_B0 = 265.43, END_V = 85, END_R = 271.08 - 265.43; // 4:25 起一点点加速（速度按二次方涨），到镜头停住那一拍正好到最高速
const endBoost = t => { const s = t - END_B0; return s <= 0 ? 0 : s < END_R ? END_V * s ** 3 / (3 * END_R * END_R) : END_V * (s - 2 * END_R / 3); };
function inkT(t) { const u = t - 248.36; return [X0 + 2.6 * u + endBoost(t), .05 + .75 * ecgMel(t), Z0 + 3 * Math.sin(.35 * u)]; }
// 白头偕老：回望段橙线不再绕日，贴着海面走在墨线身旁，两条线踩着同一段旋律并肩平行
function sunT(t) { const i = inkT(t); return [i[0], i[1], i[2] + 1.5]; }
// 主歌复现：镜头跟着两条线走，后几秒慢慢转到两条线身后；两条线加速冲出去时，镜头在 271.08 停住
const END_TS = 271.08;
function camT(t) {
  const ink = t < 248.36 ? lv(pairR(t).ink, inkT(248.36), E(P(t, 244.36, 248.36))) : inkT(t), k = E(P(t, END_TS - 6, END_TS));
  const yw = lerp(.5 * Math.sin(.2 * (t - 248.36) + 1), 1.12, k);
  return { p: add(ink, [-1.5 - 9.5 * Math.sin(yw), lerp(1.5, 1.9, k), -9.5 * Math.cos(yw)]), q: add(ink, lv([3, .9, 10], [10, .7, 3.2], k)) };
}
function sT(t) {
  const ink = t < 248.36 ? lv(pairR(t).ink, inkT(248.36), E(P(t, 244.36, 248.36))) : inkT(t);
  const sun = t < 248.36 ? lv(pairR(t).sun, sunT(248.36), E(P(t, 244.36, 248.36))) : sunT(t);
  return st0({ ink, sun, cam: camT(Math.min(t, END_TS)), so: sunObjT(t), warm: lerp(.5, .8, P(t, 248, 271)), tl: 40 });
}
// 终章：镜头不动，两条线照原样往前走，越走越远，最后远成一颗星
const endC = t => lv(inkT(t), sunT(t), .5);
function sU(t) {
  return st0({ ink: inkT(t), sun: sunT(t), cam: camT(END_TS), so: sunObjT(t), warm: .9, tl: 40 });
}
const SECT = [
  [0, 0, sA], [6.45, 1.2, sB], [23.212, 1.4, sC], [35.042, .3, sD], [46.471, 1.0, sE],
  [57.899, .72, sF], [80.05, .9, sG], [84.336, .3, sH], [105.86, .4, sI], [108.76, .5, sJ],
  [144.76, 1.4, sW], [201.24, .2, sR], [244.36, .2, sT], [271.08, .3, sU],
];
const SECTt = SECT.map(r => r[0]);
// 电影感黄昏：从婚礼过门进入，一直到回望开头时褪回宣纸
const FILM = t => ss(172.5, 178.5, t); // 入夜之后不再回到宣纸
// 日夜兼程：太阳在浑天仪身后落下，星星按拍子一颗颗亮起来
const NGT = t => ss(203.4, 209.6, t);
const SUN_EL = t => lerp(.2, -.09, E(P(t, 202.6, 209.4)));
let STARB = null;
function starK(t) {
  if (t < 203) return 0; STARB ||= beatT.filter(b => b > 203.5 && b < 209.5);
  let n = 0; for (const b of STARB) n += E(P(t, b, b + .2));
  return Math.min(1, .82 * n / STARB.length + .18 * ss(209.44, 213, t));
}
function mixS(A, B, k) {
  if (Array.isArray(B)) return B.map((v, i) => lerp(A[i], v, k));
  if (typeof B === 'number') return lerp(A, B, k);
  const o = {}; for (const key in B) o[key] = A[key] === undefined ? B[key] : mixS(A[key], B[key], k); return o;
}
function stateAt(t) {
  t = clamp(t, 0, DUR);
  const i = Math.max(0, bs(SECTt, t)), [t0, d, fn] = SECT[i], cur = fn(t);
  const out = i > 0 && d > 0 && t < t0 + d ? mixS(SECT[i - 1][2](t), cur, E((t - t0) / d)) : cur;
  out.night = FILM(t);
  if (t > 201.5) { const D = 240, el = SUN_EL(t); out.so = Object.assign({}, out.so, { c: add(out.cam.p, [.045 * D, el * D, D]), r: 7 }); } // 太阳挂在无穷远，随镜头一起走
  return out;
}

// ---------- 预计算：笔迹（120 Hz 采样）与带阻尼的相机 ----------
const NS = Math.ceil(DUR * RATE) + 2;
const HI = new Float32Array(NS * 3), HS = new Float32Array(NS * 3), SCN = new Float32Array(NS * 3), CP = new Float32Array(NS * 3), CQ = new Float32Array(NS * 3);
{
  let p = null, q = null, vp = [0, 0, 0], vq = [0, 0, 0]; const dt = 1 / RATE, wp = 2.3, wq = 3.6;
  for (let i = 0; i < NS; i++) {
    const s = stateAt(i / RATE);
    HI.set(s.ink, i * 3); HS.set(s.sun, i * 3); SCN.set(s.so.c, i * 3);
    if (!p) { p = s.cam.p.slice(); q = s.cam.q.slice(); }
    for (let a = 0; a < 3; a++) {
      vp[a] += (wp * wp * (s.cam.p[a] - p[a]) - 2 * wp * vp[a]) * dt; p[a] += vp[a] * dt;
      vq[a] += (wq * wq * (s.cam.q[a] - q[a]) - 2 * wq * vq[a]) * dt; q[a] += vq[a] * dt;
    }
    CP.set(p, i * 3); CQ.set(q, i * 3);
  }
}
// 红毯两边：同一套轨迹，但不带心跳
const CT0 = 120, CN = Math.ceil(15 * RATE), HIc = new Float32Array(CN * 3), HSc = new Float32Array(CN * 3);
NOBEAT = true; for (let i = 0; i < CN; i++) { const s = stateAt(CT0 + i / RATE); HIc.set(s.ink, i * 3); HSc.set(s.sun, i * 3); } NOBEAT = false;
const atC = (A, t) => { const x = clamp((t - CT0) * RATE, 0, CN - 1.001), i = Math.floor(x), f = x - i; return [lerp(A[i * 3], A[i * 3 + 3], f), lerp(A[i * 3 + 1], A[i * 3 + 4], f), lerp(A[i * 3 + 2], A[i * 3 + 5], f)]; };
const at3 = (A, t) => { const x = clamp(t * RATE, 0, NS - 1.001), i = Math.floor(x), f = x - i; return [lerp(A[i * 3], A[i * 3 + 3], f), lerp(A[i * 3 + 1], A[i * 3 + 4], f), lerp(A[i * 3 + 2], A[i * 3 + 5], f)]; };

// 绸带的法线：沿笔迹做平行移动（不会突然翻面），再叠一个缓慢的扭转
function ribbonFrames(A, twist) {
  const N = new Float32Array(NS * 3); let prev = null;
  for (let i = 0; i < NS; i++) {
    const a = Math.max(0, i - 1), b = Math.min(NS - 1, i + 1);
    let T = [A[b * 3] - A[a * 3], A[b * 3 + 1] - A[a * 3 + 1], A[b * 3 + 2] - A[a * 3 + 2]]; const tl = len(T);
    T = tl > 1e-6 ? mul(T, 1 / tl) : [0, 0, 1];
    let n = prev ? sub(prev, mul(T, dot(prev, T))) : cross(T, UP);
    if (len(n) < 1e-4) n = cross(T, [1, 0, 0]);
    n = nrm(n); prev = n;
    const th = twist(i / RATE), m = cross(T, n), c = Math.cos(th), s = Math.sin(th);
    N[i * 3] = n[0] * c + m[0] * s; N[i * 3 + 1] = n[1] * c + m[1] * s; N[i * 3 + 2] = n[2] * c + m[2] * s;
  }
  return N;
}
const NI = ribbonFrames(HI, t => 1.7 * t + .8 * Math.sin(.3 * t)), NSN = ribbonFrames(HS, t => -2.1 * t + .7 * Math.sin(.23 * t + 1));

// 婚礼物件的刚体变换（按笔迹的“书写时刻”τ 选择）
// 婚礼最后的落点之后，整座浑天仪（连同戒指、玫瑰、爱心）朝海平线上的落日飞去，缩成日轮
// 日夜兼程：201.24 起整座浑天仪离开海面，停在半空（HV）卡拍转动；209.44 向上飞远、缩成天上最亮的那颗星
const STAR_D = nrm([-.24, .3, 1]);
const flyK = t => E(P(t, 209.44, 212.4));
function wedXform(t) {
  const k1 = E(P(t, 201.24, 203.4)), k2 = flyK(t), yaw = wedYaw(t), tilt = .16 * Math.sin(.13 * Math.min(t, deepT[0]));
  const sc = (1 + .035 * drums(t)) * lerp(1, .62, k1) * lerp(1, .12, k2);
  let c = lv(WC, add(HV, [0, .3 * Math.sin(1.1 * t) * (1 - k2), 0]), k1);
  if (k2 > 0 && CAM) c = lv(c, add(CAM.p, mul(STAR_D, 700)), k2 * k2 * (3 - 2 * k2) * .3 + .7 * k2 ** 2.2);
  return p => { let v = sub(p, WC); v = rotY(v, yaw); v = rotX(v, tilt); return add(c, mul(v, sc)); };
}
const wedW = tau => ss(144.9, 145.7, tau) * (1 - ss(201.3, 202.6, tau));

// ---------- 由事件派生的立体元素 ----------
const RIP = []; // 水面涟漪 {t,c,R,dur,o,n,col}
// 太阳花的花瓣：升调副歌里的低音鼓与重音鼓点（去掉过密的）
const SUNP = [];
{ const raw = bdT.concat(accDrum.map(r => r[0])).filter(x => x > 84.336 && x < 105.86).sort((a, b) => a - b); for (const x of raw) if (!SUNP.length || x - SUNP[SUNP.length - 1] > .2) SUNP.push(x); }
// 太阳花：笔尖一路排出很密的小叶子，把整圈铺满；每个鼓点在笔尖长出一片大叶子
const SUNF = [];
if (SUNP.length) {
  const T0 = 84.6, T1 = 105.84, n = Math.round((T1 - T0) / .055);
  for (let j = 0; j <= n; j++) { const tj = T0 + j * .055; SUNF.push({ t: tj, base: sunH(tj), tilt: (j % 2 ? .28 : -.28) + .12 * (hash(j * 1.7) - .5), L: 1.25 * (.75 + .5 * hash(j * 2.9)), w: .4, tf: 105.86 + 2.2 * j / n + .15 * hash(j * 4.3), id: j, small: 1 }); }
  SUNP.forEach((tk, k) => SUNF.push({ t: tk, base: sunH(tk), tilt: .1 * (hash(k * 5.3) - .5), L: 3.1 * (.85 + .3 * hash(k * 3.7)), w: .52, tf: 105.86 + .06 * k, id: 1000 + k }));
}
const RINGS = []; // 空中光环 {t,c,e1,e2,R0,R,dur,o,col}
const inkAt = t => at3(HI, t);
RIP.push({ t: 35.764, c: M, R: 9, dur: 5, o: .8, n: 4, col: 'i' });
for (const t of barT.filter(t => t > 36 && t < 46.4)) RIP.push({ t, c: [inkAt(t)[0], 0, inkAt(t)[2]], R: 3.5, dur: 2.4, o: .4, n: 2, col: 'i' });
for (const t of bellT) {
  if (t > 58 && t < 81) RINGS.push({ t, c: ROSE, e1: [1, 0, 0], e2: [0, 1, 0], R0: 2.6, R: 9, dur: 4, o: .5, col: 's' });
  else if (t > 84 && t < 107) RINGS.push({ t, c: SH, e1: [1, 0, 0], e2: [0, 1, 0], R0: 9, R: 26, dur: 4.5, o: .45, col: 's' });
  else if (t > 140 && t < 180) RINGS.push({ t, c: WC, e1: [1, 0, 0], e2: [0, 0, 1], R0: 3, R: 14, dur: 4, o: .45, col: 'g' });
  else if (t > 240) { const so = sunObjT(t); RIP.push({ t, c: [so.c[0], 0, so.c[2] - 6], R: 14, dur: 6, o: .45, n: 3, col: 's' }); }
}
for (const t of bdT) {
  if (t < 110) RIP.push({ t, c: [SH[0], 0, SH[2] - 4], R: 22, dur: 2.4, o: .45, n: 2, col: 'i' });
  else RIP.push({ t, c: [WC[0], 0, WC[2]], R: 12, dur: 2.2, o: .4, n: 2, col: 'i' });
}
for (const r of accDrum) RINGS.push({ t: r[0], c: WC, e1: [1, 0, 0], e2: [0, 1, 0], R0: 3.5, R: 16, dur: 2.2, o: .45 * r[2] / 127, col: 'g' });
for (const t of deepT) { RIP.push({ t, c: [WC[0], 0, WC[2]], R: 40, dur: 9, o: .6, n: 3, col: 'v' }); RINGS.push({ t, c: WC, e1: [1, 0, 0], e2: [0, 0, 1], R0: SPH, R: 30, dur: 7, o: .6, col: 'g', w: 2.4 }); }
RIP.sort((a, b) => a.t - b.t); RINGS.sort((a, b) => a.t - b.t);
let RIPt = RIP.map(r => r.t); const RINGt = RINGS.map(r => r.t);
// 水面银光
const SPK = [];
const onsets = (name, t0, t1, th = 16) => { const p = S.peaks[name], out = []; for (let i = 1; i < p.length; i++) { const t = i * S.bin; if (t >= t0 && t < t1 && p[i] - p[i - 1] > th && p[i] > 50) out.push([t, p[i]]); } return out; };
const spk = (t, base, i, life, s, c) => SPK.push({ t, p: [base[0] + (hash(i) - .5) * 5, 0, base[2] + (hash(i + 77) - .2) * 6], life, s, c });
S.mb.forEach((r, i) => spk(r[0], inkAt(r[0]), i, 1.5 + r[3], .6 + r[2] / 90, 'v'));
S.mel.forEach((r, i) => spk(r[0], inkAt(r[0]), i + 300, 2.2, .8, 'v'));
S.walk.forEach((r, i) => spk(r[0], at3(HS, r[0]), i + 600, 1.3, .5, 's'));
onsets('八音盒', 106, 146).concat(onsets('钢琴', 106, 146), onsets('竖琴', 106, 146, 22)).forEach((r, i) => spk(r[0], inkAt(r[0]), i + 900, 1.8, .5 + r[1] / 220, 'v'));
onsets('钢片琴', 0, 300, 20).concat(onsets('钟琴', 0, 300, 20)).forEach((r, i) => spk(r[0], inkAt(r[0]), i + 1500, 1.5, .45 + r[1] / 240, 'v'));
SPK.sort((a, b) => a.t - b.t); const SPKt = SPK.map(s => s.t);
const STARS = Array.from({ length: 520 }, (_, i) => { const a = hash(i * 3 + 1) * TAU, e = Math.asin(hash(i * 3 + 2) * .95); return { d: [Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)], s: .4 + hash(i * 3 + 3) ** 3 * 2.2, ph: hash(i + 999) * TAU }; });

// 粒子事件：{t, p, v, g, drag, life, k(0花瓣 1火星 2礼花), c, tr, sw, s}
const PART = [];
const addP = (t, p, v, o) => PART.push(Object.assign({ t, p, v, g: .6, drag: 1.2, life: 3, k: 1, c: 1, tr: .15, sw: 0, s: hash(PART.length * 1.37 + t) }, o));
// 表白：每小节橙线甩出几片花瓣和火星
barT.filter(t => t > 35.7 && t < 57.95).forEach((tb, j) => {
  const p = at3(HS, tb);
  for (let i = 0; i < 7; i++) { const h = hash(j * 31 + i * 7.3), a = h * TAU, e = hash(j * 17 + i * 3.1); addP(tb, p, [Math.cos(a) * 1.6, 1.2 + e * 1.4, Math.sin(a) * 1.6], { k: 0, c: i % 3 === 0 ? 2 : 0, g: .35, drag: 1.6, life: 4.5, sw: .6 }); }
  for (let i = 0; i < 10; i++) { const h = hash(j * 13 + i * 5.7), a = h * TAU, e = hash(j * 7 + i * 1.9) - .3; addP(tb, p, [Math.cos(a) * 3, e * 3, Math.sin(a) * 3], { k: 1, c: 1, g: 1.2, drag: 2.5, life: 1.2, tr: .12 }); }
});
// 礼花：六拍六朵，带拖尾和闪烁
fireBeats.forEach((tb, j) => {
  const c = BURST[Math.min(j, 5)], n = 60 + j * 14, sp = 4 + j * .8;
  for (let i = 0; i < n; i++) {
    const th = Math.acos(1 - 2 * hash(i + j * 50)), ph = TAU * hash(i * 7 + j), v = sp * (.85 + .3 * hash(i * 3 + j * 9));
    addP(tb, c, [Math.sin(th) * Math.cos(ph) * v, Math.cos(th) * v, Math.sin(th) * Math.sin(ph) * v], { k: 2, c: [1, 0, 2, 3][(i + j) % 4], g: .9, drag: 1.4, life: 2.6 + hash(i) * .8, tr: .35 });
  }
});
// 婚礼鼓点：戒指周围迸出金色火星
accDrum.forEach((r, j) => { for (let i = 0; i < 24; i++) { const a = hash(j * 11 + i) * TAU, e = hash(j * 5 + i * 2.3) - .4; addP(r[0], WC, [Math.cos(a) * 6, e * 6, Math.sin(a) * 6], { k: 1, c: 1, g: .8, drag: 1.8, life: 1.6, tr: .18 }); } });
PART.sort((a, b) => a.t - b.t); const PARTt = PART.map(q => q.t);
// 心跳涟漪
hb0.forEach(r => { if (r[1] && r[0] > 6 && r[0] < 35) { const p = at3(HI, r[0]); RIP.push({ t: r[0], c: [p[0], 0, p[2]], R: 2.4, dur: 1.8, o: .35, n: 2, col: 'i' }); } });
// 余生：脚下每拍一圈涟漪；海上的河灯、天上的孔明灯、同行的海鸥
const midR = t => { const q = pairR(t); return lv(q.ink, q.sun, .5); };
beatT.forEach((bt, i) => { if (bt > 203 && bt < 244) { const m = midR(bt); RIP.push({ t: bt, c: [m[0], 0, m[2]], R: 1.4, dur: 1.6, o: .3, n: 1, col: i % 2 ? 's' : 'i' }); } });
const LANT_SEA = [], LANT_SKY = [], BIRDS = [];
let ROSE_SPR = null;
// 千瓣成心：线上的玫瑰踩着鼓点开；2:52 黄昏亮起时顺着线一路炸开，花瓣卷成旋风，再跟着笔尖铺满整颗心；最后随浑天仪飞进落日
const BURST0 = 172.3, BURST_W = .9, PETAL_N = 40;
let PETALS_H = [];
function initPetals() {
  const DIA_B = add(ringA(PI / 2), [0, 0, BW / 2]), DIA_T0 = (() => { const t0 = 173 + 5.3 * Einv(.5); return beatT[Math.min(beatT.length - 1, bs(beatT, t0) + 1)]; })();
  const nb = t => { const i = bs(beatT, t); return beatT[Math.min(beatT.length - 1, i + 1)] || t; };
  const dummy = { c: [0, 0, 0], r: 1 };
  // 心上第 u 处被笔画到的时刻（u = π·E(P(t,173,178.3)) 的反函数）
  const tOfU = u => { let lo = 0, hi = 1; for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (PI * E(m) < u) lo = m; else hi = m; } return 173 + 5.3 * lo; };
  VINE_I.forEach(V => { V.open ??= nb(V.t + .15); V.tb = BURST0 + BURST_W * clamp((V.t - VINE[0].t) / (VINE[VINE.length - 1].t - VINE[0].t)); });
  VINE.forEach((V, i) => {
    V.open ??= nb(V.t + .15); V.tb = BURST0 + BURST_W * i / Math.max(1, VINE.length - 1);
    V.pb = wedXform(V.tb)(V.p);
    if (!V.big) return; // 只有大朵炸成花瓣
    for (let j = 0; j < PETAL_N; j++) {
      const id = i * PETAL_N + j, h = k => hash(id * 13.17 + k * 7.31);
      // 花瓣汇向两枚戒带：笔描到哪里，那里的花瓣就落下、化进戒圈
      // 钻戒那一半的花瓣不落在戒圈上，全部聚到钻石上，钻石亮出来的那一拍正好聚齐
      const onA = h(1) < .5, k = h(2), u = -PI / 2 + (onA ? 1 : -1) * TAU * E(k), w = BW * h(3), jr = (h(4) - .5) * .18;
      let T, L;
      if (onA) {
        const hh = lerp(-.34, 1.04, h(5) ** .8), r = (hh < .66 ? 1.05 * (hh + .34) : lerp(1.05, .58, (hh - .66) / .38)) * (.75 + .25 * h(16)), a = TAU * h(3);
        T = add(DIA_B, [r * Math.cos(a), hh, r * Math.sin(a)]); L = DIA_T0 - .25 + .45 * h(10);
      } else { T = add(ringB(u), [jr * Math.cos(u), w, jr * Math.sin(u)]); L = 173 + 5.3 * k + .25 + .5 * h(10); }
      const dir = nrm([h(6) - .5, h(7) - .3, h(8) - .5]);
      PETALS_H.push({ b: V.tb + .05 * h(9), p0: V.pb, T, L: Math.max(V.tb + 1.2, L), dir, sp: 1.6 + 2.2 * h(11), h0: h(12), h1: h(13), h2: h(14), sz: .11 + .07 * h(15), shade: (id * 7) % 3 });
    }
  });
}
// 玫瑰贴图：离屏画布手绘一朵三分之四视角的玫瑰（花苞 / 盛开两张），在场景里当作朝向镜头的贴片
function mkRoseSprite(pal, open) {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
  const cx = N / 2, cy = N / 2 + 6, [dk, md, lt] = pal, col = (a, k) => `rgba(${a[0] | 0},${a[1] | 0},${a[2] | 0},${k})`;
  const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const petal = (x, y, rx, ry, rot, shade) => {
    g.save(); g.translate(x, y); g.rotate(rot);
    const gr = g.createRadialGradient(-rx * .35, 0, rx * .05, 0, 0, rx * 1.05);
    gr.addColorStop(0, col(mix(dk, md, .35 + .3 * shade), 1)); gr.addColorStop(.65, col(mix(md, lt, .3 * shade), 1)); gr.addColorStop(1, col(mix(lt, [255, 240, 225], .25 * shade), 1));
    g.beginPath(); g.moveTo(-rx, 0);
    g.bezierCurveTo(-rx * .6, -ry * 1.1, rx * .75, -ry * 1.05, rx, -ry * .15);
    g.quadraticCurveTo(rx * 1.08, 0, rx * .96, ry * .2);
    g.bezierCurveTo(rx * .7, ry * 1.1, -rx * .6, ry * 1.05, -rx, 0); g.closePath();
    g.fillStyle = gr; g.fill(); g.lineWidth = 2.2; g.strokeStyle = col(mix(dk, md, .2), .85); g.stroke();
    g.beginPath(); g.moveTo(rx * .55, -ry * .75); g.quadraticCurveTo(rx * 1.02, -ry * .2, rx * .7, ry * .7); g.lineWidth = 3; g.strokeStyle = col(mix(lt, [255, 245, 230], .45), .55); g.stroke();
    g.restore();
  };
  g.save(); g.shadowColor = 'rgba(40,20,20,.25)'; g.shadowBlur = 10; g.shadowOffsetY = 4;
  if (open) {
    // 外层五瓣：先画后面的，再画前面的
    const outer = []; for (let i = 0; i < 5; i++) { const a = -PI / 2 + i * TAU / 5 + .3; outer.push(a); }
    outer.sort((a, b) => Math.sin(a) - Math.sin(b)).forEach(a => petal(cx + Math.cos(a) * 48, cy + Math.sin(a) * 36, 56, 46, a, .8 + .2 * Math.sin(a)));
    g.restore(); g.save();
    const mid = []; for (let i = 0; i < 5; i++) mid.push(-PI / 2 + i * TAU / 5 + .3 + PI / 5);
    mid.sort((a, b) => Math.sin(a) - Math.sin(b)).forEach(a => petal(cx + Math.cos(a) * 28, cy + Math.sin(a) * 20 - 6, 40, 32, a, .45 + .2 * Math.sin(a)));
    for (let i = 0; i < 3; i++) { const a = -PI / 2 + i * TAU / 3 + 1.0; petal(cx + Math.cos(a) * 16, cy + Math.sin(a) * 12 - 12, 28, 23, a, .3); }
  }
  g.restore();
  // 花心：一只卷起的杯，几道月牙形的瓣缘，再一圈螺旋
  const cupY = cy - (open ? 16 : 4), cr = open ? 26 : 44;
  const gr = g.createRadialGradient(cx - 6, cupY - 8, 2, cx, cupY, cr * 1.2);
  gr.addColorStop(0, col(mix(dk, [40, 10, 10], .25), 1)); gr.addColorStop(.6, col(md, 1)); gr.addColorStop(1, col(mix(md, lt, .5), 1));
  g.beginPath();
  if (open) g.ellipse(cx, cupY, cr, cr * .82, 0, 0, TAU);
  else { g.moveTo(cx - cr, cupY - 6); g.bezierCurveTo(cx - cr * 1.05, cupY + cr * 1.3, cx + cr * 1.05, cupY + cr * 1.3, cx + cr, cupY - 6); g.bezierCurveTo(cx + cr * .6, cupY - cr * 1.25, cx - cr * .6, cupY - cr * 1.25, cx - cr, cupY - 6); }
  g.fillStyle = gr; g.fill(); g.lineWidth = 2.2; g.strokeStyle = col(dk, .9); g.stroke();
  g.lineCap = 'round';
  const arcs = open ? [[0, 5, 22, .2, 2.9], [-5, 0, 16, 3.4, 6.0], [4, -3, 11, .6, 3.6], [-2, -5, 7, 3.6, 6.4]] : [[0, 10, 34, .25, 2.9], [-8, 0, 24, 3.4, 6.1], [6, -8, 15, .5, 3.5]];
  arcs.forEach(([dx, dy, r, a0, a1], i) => { g.beginPath(); g.arc(cx + dx, cupY + dy, r, a0, a1); g.lineWidth = 3.2 - i * .5; g.strokeStyle = col(mix(dk, [30, 8, 8], .3), .9); g.stroke(); g.beginPath(); g.arc(cx + dx, cupY + dy + 2, r, a0 + .2, a1 - .2); g.lineWidth = 1.6; g.strokeStyle = col(mix(lt, [255, 240, 230], .4), .5); g.stroke(); });
  g.beginPath(); for (let i = 0; i <= 40; i++) { const q = i / 40 * TAU * 1.4, r = (open ? 6 : 9) * (1 - i / 48); g.lineTo(cx + 2 + r * Math.cos(q), cupY - 4 + r * .8 * Math.sin(q)); } g.lineWidth = 2.4; g.strokeStyle = col([40, 10, 12], .85); g.stroke();
  if (!open) { // 花萼
    g.fillStyle = col([60, 70, 52], .9); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx, cupY + cr * .95); g.quadraticCurveTo(cx + s * cr * .9, cupY + cr * .7, cx + s * cr * 1.1, cupY + cr * .1); g.quadraticCurveTo(cx + s * cr * .4, cupY + cr * .6, cx, cupY + cr * .95); g.fill(); }
  }
  return c;
}

// 鸢尾贴图（墨线上开的花）：蓝黑色，三片上翘的旗瓣、三片下垂的垂瓣，垂瓣中间一道金色须毛——花语「爱的使者」
function mkIrisSprite(pal, open) {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
  const cx = N / 2, cy = N / 2 + 4, [dk, md, lt] = pal, col = (a, k) => `rgba(${a[0] | 0},${a[1] | 0},${a[2] | 0},${k})`;
  const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  // 一片瓣：从花心沿 rot 方向伸出，长 L、最宽 Wd，末端圆，fall=1 时向下翻垂
  const petal = (rot, L, Wd, shade, fall) => {
    g.save(); g.translate(cx, cy); g.rotate(rot);
    const gr = g.createLinearGradient(0, 0, L, 0);
    gr.addColorStop(0, col(mix(dk, [8, 8, 20], .3), 1)); gr.addColorStop(.45, col(mix(dk, md, .5 + .3 * shade), 1)); gr.addColorStop(1, col(mix(md, lt, .35 + .4 * shade), 1));
    g.beginPath(); g.moveTo(0, 0);
    g.bezierCurveTo(L * .3, -Wd * .25, L * .55, -Wd * .62, L * .85, -Wd * .5);
    g.bezierCurveTo(L * 1.08, -Wd * .38, L * 1.08, Wd * .38, L * .85, Wd * .5);
    g.bezierCurveTo(L * .55, Wd * .62, L * .3, Wd * .25, 0, 0); g.closePath();
    g.fillStyle = gr; g.fill(); g.lineWidth = 2; g.strokeStyle = col(mix(dk, [6, 6, 16], .4), .9); g.stroke();
    // 瓣脉
    g.lineWidth = 1; g.strokeStyle = col(mix(dk, [10, 10, 24], .5), .45);
    for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(L * .12, 0); g.quadraticCurveTo(L * .5, Wd * .16 * i, L * .9, Wd * .17 * i); g.stroke(); }
    // 瓣缘的一线亮光
    g.beginPath(); g.moveTo(L * .5, -Wd * .55); g.quadraticCurveTo(L * 1.0, -Wd * .42, L * .98, 0); g.lineWidth = 2.2; g.strokeStyle = col(mix(lt, [235, 240, 255], .4), .5); g.stroke();
    if (fall) { // 须毛：垂瓣中线上一串金点
      for (let i = 0; i < 9; i++) { const x = L * (.12 + .045 * i), r = 3.2 - i * .22; g.beginPath(); g.arc(x, (i % 2 - .5) * 1.6, r, 0, TAU); g.fillStyle = col(mix([238, 196, 96], [255, 246, 214], i / 12), .95); g.fill(); }
    }
    g.restore();
  };
  g.save(); g.shadowColor = 'rgba(10,10,30,.3)'; g.shadowBlur = 10; g.shadowOffsetY = 4;
  if (open) {
    petal(-PI / 2 - .62, 74, 38, .55, 0); petal(-PI / 2 + .62, 74, 38, .55, 0); // 两侧旗瓣
    petal(-PI / 2, 84, 42, .75, 0);                                         // 中间旗瓣
    petal(PI - .72, 98, 56, .4, 1); petal(.72, 98, 56, .4, 1);                // 两侧垂瓣
    petal(PI / 2, 92, 54, .5, 1);                                           // 前面的垂瓣
    // 花柱：三根短小的花柱枝
    for (const a of [-PI / 2 - .5, -PI / 2 + .5, PI / 2]) { g.save(); g.translate(cx, cy); g.rotate(a); g.beginPath(); g.ellipse(18, 0, 16, 6, 0, 0, TAU); g.fillStyle = col(mix(md, lt, .5), 1); g.fill(); g.restore(); }
    g.beginPath(); g.arc(cx, cy, 7, 0, TAU); g.fillStyle = col(mix(dk, [10, 10, 24], .4), 1); g.fill();
  } else {
    // 花苞：一支卷紧的笔尖形花苞，下面裹着绿色苞片
    const gr = g.createLinearGradient(cx - 30, 0, cx + 30, 0);
    gr.addColorStop(0, col(mix(dk, [8, 8, 20], .3), 1)); gr.addColorStop(.55, col(md, 1)); gr.addColorStop(1, col(mix(md, lt, .5), 1));
    g.beginPath(); g.moveTo(cx, cy - 96); g.bezierCurveTo(cx + 30, cy - 50, cx + 34, cy + 20, cx, cy + 46); g.bezierCurveTo(cx - 34, cy + 20, cx - 30, cy - 50, cx, cy - 96); g.closePath();
    g.fillStyle = gr; g.fill(); g.lineWidth = 2; g.strokeStyle = col(mix(dk, [6, 6, 16], .4), .9); g.stroke();
    g.lineWidth = 1.8; g.strokeStyle = col(mix(lt, [235, 240, 255], .3), .55);
    for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(cx - 20 + i * 4, cy + 26 - i * 6); g.quadraticCurveTo(cx + 18, cy - 20 - i * 14, cx + 2, cy - 84 + i * 8); g.stroke(); }
    g.fillStyle = col([60, 70, 52], .92);
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx, cy + 70); g.quadraticCurveTo(cx + s * 36, cy + 30, cx + s * 10, cy - 34); g.quadraticCurveTo(cx + s * 8, cy + 20, cx, cy + 70); g.fill(); }
  }
  g.restore();
  return c;
}

// 互相绕圈时两枚圈上开满花：红玫瑰开在红圈上、蓝鸢尾开在黑圈上；流星掠过的地方一路密密地开小花，踩到拍点开一朵大的
const VINE = [], VINE_I = [];
{
  const mk = (tau, kind, k, big) => {
    const u = kind ? -windU(tau) : windU(tau), rad = kind ? [Math.cos(u), Math.sin(u), 0] : [Math.cos(u), 0, Math.sin(u)], ax = kind ? [0, 0, 1] : [0, 1, 0];
    const a = big ? 0 : TAU * hash(k * 4.13 + kind * 9.7), r = big ? .06 : .16 + .1 * hash(k * 2.71 + kind);
    const p = add(kind ? ringA(u) : ringB(u), add(mul(rad, r * Math.cos(a) + .04), mul(ax, r * Math.sin(a))));
    const s = big ? .44 + .1 * hash(k * 3.1 + kind) : .17 + .07 * hash(k * 5.9 + kind);
    return { t: tau, p, s, ph: hash(k * 7.7 + kind * 3) * TAU, kind, big, open: big ? tau + .08 : tau + .1 };
  };
  let k = 0;
  for (let tau = 151.3; tau < 172.1; tau += .2, k++) { VINE.push(mk(tau, 0, k, 0)); VINE_I.push(mk(tau + .1, 1, k, 0)); }
  for (const b of beatT) if (b > 151.4 && b < 172.1) { k++; VINE.push(mk(b - .08, 0, k, 1)); VINE_I.push(mk(b - .08, 1, k, 1)); }
  VINE.sort((x, y) => x.t - y.t); VINE_I.sort((x, y) => x.t - y.t);
}
beatT.forEach((bt, i) => {
  if (bt < 203.5 || bt > 243) return;
  const m = midR(bt), h1 = hash(i * 3.7 + 1), h2 = hash(i * 5.3 + 2), sd = h1 < .5 ? -1 : 1;
  LANT_SEA.push({ t: bt, p: [m[0] + sd * (2.6 + 11 * h2), .12, m[2] + 16 + 36 * hash(i * 9.1)], ph: h1 * 9 });
  if (i % 2 === 0) LANT_SEA.push({ t: bt + .2, p: [m[0] - sd * (3 + 13 * hash(i * 2.2)), .12, m[2] + 22 + 40 * hash(i * 4.4)], ph: h2 * 9 });
  if (bt > 221.5 && hash(i * 7.7) < .7) LANT_SKY.push({ t: bt, p: [m[0] + (h2 - .5) * 26, 1.5 + 2 * hash(i * 3.3), m[2] + 10 + 34 * h1], v: .45 + .35 * hash(i * 1.9), ph: h1 * 20 });
});
for (let j = 0; j < 7; j++) BIRDS.push({ o: [(hash(j * 4.1) - .5) * 14, 5 + 4 * hash(j * 2.3), -4 + 18 * hash(j * 6.7)], ph: hash(j * 8.8) * 6, sp: .25 + .3 * hash(j * 1.3) });
initPetals();
RIP.sort((a, b) => a.t - b.t); RIPt.length = 0; RIP.forEach(r => RIPt.push(r.t));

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
// ---------- 渲染 ----------
const cv = document.getElementById('cv'); let ctx = cv.getContext('2d');
let scale = 1, ox = 0, oy = 0, dpr = 1, paper, night, CLOUD = [];
function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// ---------- 发光：代替 canvas 的 shadowBlur ----------
// shadowBlur 每一笔都在全分辨率上做一次高斯模糊，一帧上百笔就把显卡拖垮了。
// 这里把一组笔画先画到 1/4（或 1/2）分辨率的缓冲里，染成阴影色、整体模糊一次，再垫到主画布下面，然后照常画原笔画。
const GLB = {}, HAS_FILTER = (() => { try { const c = mkCanvas(1, 1).getContext('2d'); c.filter = 'blur(2px)'; return c.filter === 'blur(2px)'; } catch (e) { return false; } })();
let GLT = null; // 不支持 canvas filter 的浏览器（旧 Safari）：缩小再放大来模糊
function glowBufs(q) { const w = Math.max(1, Math.ceil(cv.width * q)), h = Math.max(1, Math.ceil(cv.height * q)); let b = GLB[q]; if (!b || b[0].width !== w || b[0].height !== h) b = GLB[q] = [mkCanvas(w, h), mkCanvas(w, h)]; return b; }
function shadowGroup(color, blur, fn) {
  if (!(blur > .5)) { fn(); return; }
  const main = ctx, T = main.getTransform(), q = blur > 14 ? .25 : .5, [B, B2] = glowBufs(q), bc = B.getContext('2d'), c2 = B2.getContext('2d');
  bc.setTransform(1, 0, 0, 1, 0, 0); bc.globalCompositeOperation = 'source-over'; bc.globalAlpha = 1; bc.shadowBlur = 0; bc.filter = 'none'; bc.clearRect(0, 0, B.width, B.height);
  bc.setTransform(T.a * q, T.b * q, T.c * q, T.d * q, T.e * q, T.f * q);
  bc.lineCap = main.lineCap; bc.lineJoin = main.lineJoin;
  ctx = bc; try { fn(); } finally { ctx = main; }
  bc.setTransform(1, 0, 0, 1, 0, 0); bc.globalAlpha = 1; bc.shadowBlur = 0; bc.globalCompositeOperation = 'source-in'; bc.fillStyle = color; bc.fillRect(0, 0, B.width, B.height); bc.globalCompositeOperation = 'source-over';
  c2.setTransform(1, 0, 0, 1, 0, 0); c2.globalCompositeOperation = 'source-over'; c2.globalAlpha = 1; c2.clearRect(0, 0, B2.width, B2.height); if (HAS_FILTER) { c2.filter = `blur(${(blur * q / 2).toFixed(2)}px)`; c2.drawImage(B, 0, 0); c2.filter = 'none'; }
  else { const f = clamp(1.6 / (blur * q / 2), .06, 1), tw = Math.max(1, Math.round(B.width * f)), th = Math.max(1, Math.round(B.height * f)); if (!GLT || GLT.width !== tw || GLT.height !== th) GLT = mkCanvas(tw, th); const tc = GLT.getContext('2d'); tc.clearRect(0, 0, tw, th); tc.imageSmoothingQuality = 'high'; tc.drawImage(B, 0, 0, tw, th); c2.imageSmoothingQuality = 'high'; c2.drawImage(GLT, 0, 0, B2.width, B2.height); }
  main.save(); main.setTransform(1, 0, 0, 1, 0, 0); main.shadowBlur = 0; main.imageSmoothingEnabled = true; main.drawImage(B2, 0, 0, cv.width, cv.height); main.restore();
  const sb = main.shadowBlur; main.shadowBlur = 0; fn(); main.shadowBlur = sb;
}
function buildTextures() {
  const pw = Math.round(W * scale * dpr), ph = Math.round(H * scale * dpr);
  paper = mkCanvas(pw, ph); const p = paper.getContext('2d');
  p.fillStyle = '#efe8da'; p.fillRect(0, 0, pw, ph);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const PT = typeof AIMG === 'function' ? AIMG('paper') : null;
  if (PT) { const pat = p.createPattern(PT, 'repeat'); pat.setTransform && pat.setTransform(new DOMMatrix().scale(scale * dpr * 1.1)); p.fillStyle = pat; p.fillRect(0, 0, pw, ph); }
  else { const id = p.getImageData(0, 0, pw, ph), d = id.data; for (let i = 0; i < d.length; i += 4) { const n = (rnd() - .5) * 10; d[i] += n; d[i + 1] += n; d[i + 2] += n * .9; } p.putImageData(id, 0, 0); }
  p.globalAlpha = PT ? .025 : .05; p.strokeStyle = '#8a7a60';
  for (let i = 0; i < 900; i++) { const x = rnd() * pw, y = rnd() * ph, a = rnd() * TAU, l = (4 + rnd() * 22) * scale * dpr; p.lineWidth = (.4 + rnd()) * scale * dpr; p.beginPath(); p.moveTo(x, y); p.quadraticCurveTo(x + Math.cos(a + .6) * l * .5, y + Math.sin(a + .6) * l * .5, x + Math.cos(a) * l, y + Math.sin(a) * l); p.stroke(); }
  p.globalAlpha = 1;
  for (let i = 0; i < 7; i++) { const gx = rnd() * pw, gy = rnd() * ph, g = p.createRadialGradient(gx, gy, 0, gx, gy, pw * (.2 + rnd() * .3)); g.addColorStop(0, 'rgba(190,170,140,.05)'); g.addColorStop(1, 'rgba(190,170,140,0)'); p.fillStyle = g; p.fillRect(0, 0, pw, ph); }
  const v = p.createRadialGradient(pw / 2, ph * .45, pw * .25, pw / 2, ph / 2, pw * .75);
  v.addColorStop(0, 'rgba(120,100,70,0)'); v.addColorStop(1, 'rgba(120,100,70,.32)'); p.fillStyle = v; p.fillRect(0, 0, pw, ph);
  CLOUD = [];
  for (let k = 0; k < 4; k++) {
    const c = mkCanvas(560, 240), g = c.getContext('2d');
    for (let i = 0; i < 70; i++) {
      const x = 280 + (rnd() + rnd() + rnd() - 1.5) * 300, y = 130 + (rnd() + rnd() - 1) * 50 - Math.abs(x - 280) * .08, r = 18 + rnd() * 60 * (1 - Math.abs(x - 280) / 400);
      if (r < 6) continue;
      const gg = g.createRadialGradient(x, y, 0, x, y, r); const a = .05 + rnd() * .09;
      gg.addColorStop(0, `rgba(78,72,76,${a})`); gg.addColorStop(.6, `rgba(90,84,88,${a * .5})`); gg.addColorStop(1, 'rgba(90,84,88,0)');
      g.fillStyle = gg; g.beginPath(); g.ellipse(x, y, r * 1.6, r * .7, 0, 0, TAU); g.fill();
    }
    g.globalAlpha = .12; g.strokeStyle = '#4a4448';
    for (let i = 0; i < 26; i++) { const y = 120 + (rnd() - .4) * 70, x0 = 60 + rnd() * 200, l = 120 + rnd() * 260; g.lineWidth = .6 + rnd() * 1.4; g.beginPath(); g.moveTo(x0, y); g.bezierCurveTo(x0 + l * .3, y - 4 + rnd() * 8, x0 + l * .7, y - 4 + rnd() * 8, x0 + l, y + rnd() * 6 - 3); g.stroke(); }
    CLOUD.push(c);
  }
  if (GLX) { night = null; return; } // 有 WebGL 时不需要夜景贴图，省一张整屏画布的内存
  night = mkCanvas(pw, ph); const n = night.getContext('2d');
  const g = n.createLinearGradient(0, 0, 0, ph); g.addColorStop(0, '#0f1426'); g.addColorStop(.55, '#1d2541'); g.addColorStop(.7, '#2a3152'); g.addColorStop(1, '#141a2e');
  n.fillStyle = g; n.fillRect(0, 0, pw, ph);
  for (let i = 0; i < 9; i++) { const gx = rnd() * pw, gy = rnd() * ph * .7, gg = n.createRadialGradient(gx, gy, 0, gx, gy, pw * (.15 + rnd() * .25)); gg.addColorStop(0, 'rgba(120,130,180,.08)'); gg.addColorStop(1, 'rgba(120,130,180,0)'); n.fillStyle = gg; n.fillRect(0, 0, pw, ph); }
  const v2 = n.createRadialGradient(pw / 2, ph * .45, pw * .2, pw / 2, ph / 2, pw * .75); v2.addColorStop(0, 'rgba(0,0,0,0)'); v2.addColorStop(1, 'rgba(0,0,0,.45)'); n.fillStyle = v2; n.fillRect(0, 0, pw, ph);
}
// 画质档位：播放时如果连续掉帧，自动降一档（先降 WebGL 天空海面的分辨率，再降线条画布）
let QLV = 0; const QL = [[1, 1.25], [1, 1], [.8, .9], [.68, .8]];
function qualityDown() { if (QLV >= QL.length - 1) return false; QLV++; resize(); return true; }
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2) * QL[QLV][0];
  const cw = innerWidth, ch = innerHeight;
  cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
  scale = Math.min(cw / W, ch / H); ox = (cw - W * scale) / 2; oy = (ch - H * scale) / 2;
  buildTextures(); lastT = -1;
  if (GLX) GLX.resize(cw, ch);
}
// ---------- 电影感黄昏：WebGL 天空、云、海面（在线条层下面，用同一个相机） ----------
const glc = document.getElementById('gl');
const GLX = (() => {
  const gl = glc && (glc.getContext('webgl2', { antialias: false, premultipliedAlpha: false, alpha: false }) || glc.getContext('webgl', { antialias: false, alpha: false }));
  if (!gl) return null;
  const VS = `attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;
  const FS = `precision highp float;
uniform vec2 uRes, uOff; uniform float uK, uFF, uT, uFlare, uFade, uN, uStar, uDisc;
uniform vec3 uP, uF, uR, uU, uSun; uniform float uCr, uSr, uSunR, uSunV; uniform vec2 uSunS;
const float W = 1920., H = 1080.;
float h21(vec2 p){ p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6); for (int i = 0; i < 6; i++) { s += a * vn(p); p = m * p; a *= .5; } return s; }
// 镜头炫光：星芒、彩虹光圈、沿光轴排列的鬼影（屏幕空间，单位为设计像素）
vec3 flare(vec2 X, vec2 S, float v, float t){
  if (v < .001) return vec3(0.);
  vec2 d = X - S; float r = length(d), a = atan(d.y, d.x);
  float rays = pow(abs(cos(a * 4. + .3)), 160.) * .8 + pow(abs(cos(a * 7. - .5)), 260.) * .5;
  float streak = vn(vec2(a * 18., t * .15)) * vn(vec2(a * 41., 3.7 - t * .1));
  float star = (rays + pow(streak, 3.) * .6) * exp(-r / 170.) + exp(-r / 45.) * .5;
  vec3 c = vec3(1., .86, .66) * star * .32;
  c += vec3(1., .62, .38) * exp(-abs(d.y) / 2.5) * exp(-abs(d.x) / 420.) * .1;
  vec2 C = vec2(960., 540.), ax = C - S;
  vec2 hc = S + ax * 1.15 + vec2(40., 60.) * (1. - smoothstep(0., 300., length(ax))); float hr = length(X - hc), R0 = 360.;
  c += vec3(exp(-pow((hr - R0) / 7., 2.)), exp(-pow((hr - R0 * .975) / 7., 2.)), exp(-pow((hr - R0 * .95) / 7., 2.))) * .09;
  c += vec3(1., .8, .62) * smoothstep(R0 * 1.02, R0 * .4, hr) * smoothstep(R0 * .2, R0 * .8, hr) * .015;
  for (int i = 0; i < 6; i++) {
    float fi = float(i), k = fi == 0. ? .35 : fi == 1. ? .7 : fi == 2. ? 1.15 : fi == 3. ? 1.4 : fi == 4. ? 1.75 : 2.15;
    float rad = fi == 0. ? 26. : fi == 1. ? 60. : fi == 2. ? 18. : fi == 3. ? 95. : fi == 4. ? 40. : 130.;
    vec3 tint = fi == 1. ? vec3(.5, .8, 1.) : fi == 3. ? vec3(1., .7, .45) : fi == 5. ? vec3(.6, 1., .8) : vec3(1., .85, .7);
    float g = length(X - (S + ax * k));
    c += tint * smoothstep(rad, rad * .75, g) * (.02 + .03 * smoothstep(rad * .6, rad, g)) ;
  }
  return c * v;
}
// 夜空：两层星（密的暗星 + 稀的亮星），按 uStar 依次点亮；一条淡淡的银河
float gCl = 0.;
vec3 starL(vec3 d, float sc, float dens, float bmax, float seed){
  float u = atan(d.z, d.x), v = asin(clamp(d.y, -1., 1.));
  vec2 g = vec2(u, v) * sc, c = floor(g); float h = h21(c + seed); if (h > dens) return vec3(0.);
  vec2 ce = c + .25 + .5 * vec2(h21(c + seed + 3.1), h21(c + seed + 7.7));
  vec2 dd = (g - ce) / sc; dd.x *= cos(v); float r = length(dd) * uFF;
  float b = bmax * (.25 + .75 * pow(h21(c + seed + 5.3), 3.)), rk = h21(c + seed + 11.3) * .75 + (1. - b / bmax) * .25;
  float on = smoothstep(rk, rk + .03, uStar), tw = .75 + .25 * sin(uT * (2. + 5. * h21(c + 9.)) + h * 40.);
  float sz = .7 + 1.1 * b / bmax;
  vec3 col = mix(vec3(.75, .85, 1.), vec3(1., .9, .78), h21(c + seed + 2.2));
  return col * b * tw * on * (exp(-r * r / (sz * sz)) + .15 * exp(-r / (3. * sz)));
}
vec3 stars(vec3 d){
  vec3 c = starL(d, 120., .28, 1.1, 0.) + starL(d, 34., .35, 3.2, 17.);
  vec3 nm = normalize(vec3(.55, .42, -.72)); float bd = dot(d, nm);
  float mw = exp(-bd * bd * 30.) * smoothstep(.3, .8, fbm(vec2(atan(d.z, d.x) * 5., asin(clamp(d.y, -1., 1.)) * 9.) + 3.));
  return c + vec3(.07, .08, .14) * mw * smoothstep(.2, .9, uStar);
}
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
vec3 sky(vec3 d, vec3 s, bool clouds){
  float e = d.y, cs = max(dot(d, s), 0.);
  float hz = exp(-max(e, 0.) * 9.);
  vec3 zen = vec3(.035, .05, .17), mid = vec3(.36, .16, .34), low = vec3(1.35, .46, .16);
  vec3 c = mix(zen, mid, exp(-max(e, 0.) * 3.2));
  c = mix(c, low, hz); c = mix(c, vec3(1.5, .78, .32), pow(hz, 6.) * .5);
  float az = .5 + .5 * dot(normalize(vec2(d.x, d.z) + 1e-5), normalize(vec2(s.x, s.z) + 1e-5));
  c *= mix(.62, 1.15, az * az);
  c += vec3(1.6, .72, .30) * pow(cs, 8.) * .55 + vec3(1.9, 1.0, .45) * pow(cs, 90.) * 1.2 + vec3(1.2, .55, .25) * pow(cs, 2.) * .18 * hz;
  if (clouds && e > .004) {
    float tc = 70. / e; vec2 q = d.xz * tc * .006 + vec2(uT * .004, uT * .0015);
    float n = fbm(q * vec2(1., 2.2)), m = smoothstep(.48, .78, n) * smoothstep(.004, .05, e) * (1. - smoothstep(.35, .7, e));
    float lit = pow(cs, 4.), rim = smoothstep(.55, .9, n) ;
    vec3 cc = mix(vec3(.34, .22, .36), vec3(1.5, .62, .32), .25 + .75 * lit) * (1. - .35 * rim) + vec3(1.6, .9, .45) * pow(cs, 24.) * (1. - rim) * 1.2;
    c = mix(c, cc, m * .85); gCl = m;
  }
  if (uN > 0.) {
    float ag = pow(hz, 1.6) * pow(az, 3.) ;
    vec3 cn = mix(vec3(.006, .01, .032), vec3(.045, .055, .12), exp(-max(e, 0.) * 4.)) + vec3(.4, .13, .1) * ag * (1. - smoothstep(.5, 1., uN)) + vec3(.07, .04, .09) * ag;
    cn = mix(cn, vec3(.025, .028, .05) + vec3(.05, .03, .05) * ag, gCl * .85);
    c = mix(c, cn, uN);
  }
  return c;
}
void main(){
  vec2 fc = gl_FragCoord.xy - uOff; float X = fc.x / uK, Y = H - fc.y / uK;
  float x0 = (X - W * .5) / uFF, y0 = -(Y - H * .5) / uFF;
  float x = x0 * uCr - y0 * uSr, y = x0 * uSr + y0 * uCr;
  vec3 d = normalize(uF + uR * x + uU * y);
  vec3 sv = uSun - uP; float sd = length(sv); vec3 s = sv / sd; float sr = uSunR / sd;
  vec3 col;
  if (d.y >= 0.) {
    col = sky(d, s, true);
    float ang = acos(clamp(dot(d, s), -1., 1.));
    float disc = (1. - smoothstep(sr * .97, sr * 1.01, ang)) * uDisc;
    vec3 dc = mix(vec3(3.2, 1.55, .55), vec3(2.4, .62, .2), smoothstep(0., sr, ang) * .8 + .3 * (1. - smoothstep(0., .04, s.y)));
    col = mix(col, dc, disc);
    col += vec3(2., .9, .4) * exp(-ang / (sr * (1.2 + 3. * uFlare))) * (.25 + 2.5 * uFlare) * (1. - .9 * uN);
    if (uN > 0.) col += stars(d) * uN * (1. - gCl);
    float hb = exp(-abs(d.y) * 220.) * .35 * (1. - .85 * uN); col += vec3(1.3, .55, .3) * hb * (.4 + .6 * pow(max(dot(normalize(vec3(d.x, 0, d.z)), normalize(vec3(s.x, 0, s.z))), 0.), 6.));
  } else {
    float tt = -uP.y / d.y; vec3 p = uP + d * tt; float dist = tt;
    float lod = 1. / (1. + dist * .018);
    vec2 g = vec2(0.);
    vec2 dirs[5]; dirs[0] = vec2(1., .2); dirs[1] = vec2(-.4, 1.); dirs[2] = vec2(.7, -.7); dirs[3] = vec2(.2, 1.); dirs[4] = vec2(-1., .35);
    float fr[5]; fr[0] = .55; fr[1] = .9; fr[2] = 1.6; fr[3] = 2.7; fr[4] = 4.3;
    for (int i = 0; i < 5; i++) { vec2 dd = normalize(dirs[i]); float w = fr[i], amp = .05 / w; float ph = dot(dd, p.xz) * w + uT * sqrt(9.8 * w) * .6;
      g += dd * cos(ph) * amp * w * smoothstep(0., 1., lod * 6. / w); }
    vec2 np = p.xz * 1.7 + vec2(uT * .5, uT * .23);
    g += (vec2(vn(np), vn(np + 7.3)) - .5) * .12 * lod * lod;
    vec3 n = normalize(vec3(-g.x, 1., -g.y));
    vec3 r = reflect(d, n); r.y = abs(r.y) + .002;
    float fres = .02 + .98 * pow(1. - max(dot(n, -d), 0.), 5.);
    vec3 deep = (vec3(.025, .03, .075) + vec3(.16, .06, .06) * exp(-abs(d.y) * 6.)) * (1. - .7 * uN);
    vec3 rc = sky(r, s, true);
    col = mix(deep, rc, clamp(fres, 0., 1.)); if (uN > 0.) col += stars(r) * uN * .5 * (1. - gCl) * clamp(fres * 3., 0., 1.);
    float sp = pow(max(dot(r, s), 0.), 900.) * 60. + pow(max(dot(r, s), 0.), 120.) * 4.;
    vec2 gq = p.xz * 3.1; float gn = vn(mat2(.8, .6, -.6, .8) * gq * vec2(1., 2.6) + uT * .9) * vn(mat2(.6, -.8, .8, .6) * gq * vec2(1.3, 3.1) - uT * 1.1);
    float gk = smoothstep(.0, .5, lod * lod * 2.), glint = mix(.12, smoothstep(.25, .7, gn), gk) * pow(max(dot(r, s), 0.), 30.) * 3.6;
    col += vec3(2.2, 1.15, .55) * (sp + glint) * (.6 + .4 * lod) * (1. - uN);
    vec3 hzc = sky(normalize(vec3(d.x, .0, d.z)), s, false);
    col = mix(col, hzc, 1. - exp(-dist * .0045));
  }
  col *= 1. + uFlare * .5;
  col = aces(col * .82);
  col += flare(vec2(X, Y), uSunS, uSunV, uT);
  vec2 uv = fc / (vec2(W, H) * uK); col *= mix(1., .72, smoothstep(.45, 1.05, length((uv - .5) * vec2(1.25, 1.))));
  col = pow(col, vec3(1. / 1.05));
  col += (h21(gl_FragCoord.xy + fract(uT * 13.7) * 91.) - .5) * .035;
  col = mix(vec3(.937, .91, .855), col, uFade);
  gl_FragColor = vec4(col, 1.);
}`;
  const sh = (ty, src) => { const s = gl.createShader(ty); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); return s; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(pr)); return null; }
  gl.useProgram(pr);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const al = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(al); gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 0, 0);
  const U = {}; for (const n of ['uRes', 'uOff', 'uK', 'uFF', 'uT', 'uFlare', 'uFade', 'uP', 'uF', 'uR', 'uU', 'uSun', 'uCr', 'uSr', 'uSunR', 'uSunV', 'uSunS', 'uN', 'uStar', 'uDisc']) U[n] = gl.getUniformLocation(pr, n);
  let on = true, gdpr = 1;
  return {
    clear() { if (!on) return; gl.viewport(0, 0, glc.width, glc.height); gl.clearColor(.055, .051, .047, 1); gl.clear(gl.COLOR_BUFFER_BIT); on = false; },
    draw(t, so, nk, flare, ng = 0, sk = 0, disc = 1) {
      on = true;
      const k = scale * gdpr, vx = Math.round(ox * gdpr), vw = Math.round(W * k), vh = Math.round(H * k), vy = glc.height - Math.round(oy * gdpr) - vh;
      gl.viewport(0, 0, glc.width, glc.height); gl.clearColor(.055, .051, .047, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.viewport(vx, vy, vw, vh);
      gl.uniform2f(U.uOff, vx, vy); gl.uniform1f(U.uK, k); gl.uniform1f(U.uFF, FF); gl.uniform1f(U.uT, t);
      gl.uniform1f(U.uFlare, flare); gl.uniform1f(U.uFade, nk); gl.uniform1f(U.uN, ng); gl.uniform1f(U.uStar, sk); gl.uniform1f(U.uDisc, disc);
      gl.uniform3fv(U.uP, CAM.p); gl.uniform3fv(U.uF, CAM.f); gl.uniform3fv(U.uR, CAM.r); gl.uniform3fv(U.uU, CAM.u);
      gl.uniform1f(U.uCr, CAM.cr); gl.uniform1f(U.uSr, CAM.sr); gl.uniform3fv(U.uSun, so.c); gl.uniform1f(U.uSunR, so.r);
      const q = proj(so.c); let v = 0;
      if (q) { const m = Math.min(q[0] + 200, W + 200 - q[0], q[1] + 200, H + 200 - q[1]), el = (so.c[1] - CAM.p[1]) / Math.hypot(so.c[0] - CAM.p[0], so.c[2] - CAM.p[2]); v = clamp(m / 300) * (1 + 1.6 * flare) * clamp((el + .02) / .05); }
      gl.uniform2f(U.uSunS, q ? q[0] : -1e4, q ? q[1] : -1e4); gl.uniform1f(U.uSunV, v);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    resize(cw, ch) { gdpr = Math.min(window.devicePixelRatio || 1, QL[QLV][1]); glc.width = Math.round(cw * gdpr); glc.height = Math.round(ch * gdpr); on = true; }
  };
})();
const INKW = [246, 248, 255], PINK = [255, 74, 156], INK = [38, 34, 33], INKN = [214, 220, 234], SUN = [196, 70, 44], SUNN = [220, 72, 74], GOLD = [196, 150, 78], GOLDN = [238, 204, 140], SILV = [150, 156, 166], SILVN = [218, 226, 240];
// 统一色板：绸带每种颜色只在同一色相里变明暗，避免两面色差
const PAL_SUN = [[148, 46, 28], [196, 70, 44], [222, 104, 68]], PAL_SUNN = [[118, 22, 36], [204, 56, 64], [244, 128, 116]];
const PAL_PINK = [[150, 20, 84], [226, 56, 138], [255, 140, 196]], PAL_WHITE = [[170, 178, 200], [222, 228, 244], [250, 252, 255]];
const PAL_INK = [[26, 23, 23], [52, 47, 45], [96, 89, 85]], PAL_INKN = [[110, 118, 140], [176, 186, 208], [228, 234, 246]];
const PAL_IRIS = [[22, 26, 48], [44, 54, 98], [92, 108, 168]], PAL_IRISN = [[60, 74, 140], [110, 130, 210], [180, 196, 250]];
const LIGHT = [246, 226, 190]; // 珠子、流光的高光色
const mixC = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${clamp(a)})`;

// 相机（FF 为当前焦距，副歌进入时做一次滑动变焦）
let CAM = null, FF = F;
const DZ = [35.764, 58.621, 84.336, 150.76, 179.715];
function setCam(p, q, roll) {
  const f = nrm(sub(q, p)), r = nrm(cross(UP, f)), u = cross(f, r);
  CAM = { p, f, r, u, cr: Math.cos(roll), sr: Math.sin(roll) };
}
const proj = (w, out) => {
  const dx = w[0] - CAM.p[0], dy = w[1] - CAM.p[1], dz = w[2] - CAM.p[2];
  const z = dx * CAM.f[0] + dy * CAM.f[1] + dz * CAM.f[2]; if (z < .25) return null;
  const x = dx * CAM.r[0] + dy * CAM.r[1] + dz * CAM.r[2], y = dx * CAM.u[0] + dy * CAM.u[1] + dz * CAM.u[2];
  const X = x * CAM.cr + y * CAM.sr, Y = -x * CAM.sr + y * CAM.cr;
  out = out || [0, 0, 0]; out[0] = W / 2 + FF * X / z; out[1] = H / 2 - FF * Y / z; out[2] = z; return out;
};
const projDir = d => { const z = dot(d, CAM.f); if (z < .02) return null; const x = dot(d, CAM.r), y = dot(d, CAM.u); const X = x * CAM.cr + y * CAM.sr, Y = -x * CAM.sr + y * CAM.cr; return [W / 2 + FF * X / z, H / 2 - FF * Y / z]; };

// 笔迹：按书写时刻取样（含婚礼物件的旋转、太阳圈随日移动），投影后分桶一次描完
const MAXG = 9000;
function mkG() { return { n: 0, tau: new Float32Array(MAXG), P: new Float32Array(MAXG * 3), N: new Float32Array(MAXG * 3), C: new Float32Array(MAXG * 3), L: new Float32Array(MAXG * 3), R: new Float32Array(MAXG * 3), ok: new Uint8Array(MAXG), rk: new Uint8Array(MAXG), w: new Float32Array(MAXG), fa: new Float32Array(MAXG), am: new Float32Array(MAXG) }; }
const G_I = mkG(), G_S = mkG();
// 橙线描在太阳上的部分随太阳一起移动（太阳在无穷远处，跟随镜头）
const ATT = [[0, 35.042]];
const attEnd = tau => { for (const [a, b] of ATT) if (tau >= a && tau < b) return b; return 0; };
// 绸带：全片从第一段主歌开始慢慢展开；笔尖后面先是一小段素线，再渐渐变宽
// 绸带只在画教堂拱门时出现，其余时间是原来的线
const ribbonOn = tau => ss(58.0, 59.8, tau) * (1 - ss(78.6, 80.05, tau));
// 远处的点在屏幕上是否落到地平线以下：1 = 在上面，0 = 已沉下去（4px 羽化）
function horizonY(w) { const dx = w[0] - CAM.p[0], dz = w[2] - CAM.p[2], d = Math.hypot(dx, dz) || 1; const h = proj([CAM.p[0] + dx / d * 1e4, CAM.p[1], CAM.p[2] + dz / d * 1e4]); return h ? h[1] : null; }
function horizonK(w) { if (Math.hypot(w[0] - CAM.p[0], w[2] - CAM.p[2]) < 30) return 1; const s = proj(w), hy = horizonY(w); return s && hy !== null ? clamp((hy - s[1]) / 4) : 1; }
function gather(G, A, NA, t, tl, startTau, xf, att, RW) {
  const i1 = Math.floor(t * RATE), i0 = Math.max(Math.ceil(startTau * RATE), Math.floor((t - tl) * RATE), 0);
  let n = 0;
  for (let i = i0; i <= i1 + 1 && n < MAXG; i++) {
    const last = i === i1 + 1, tau = last ? t : i / RATE;
    if (tau < startTau) continue;
    let w = last ? at3(A, t) : [A[i * 3], A[i * 3 + 1], A[i * 3 + 2]];
    let nv = last ? at3(NA, t) : [NA[i * 3], NA[i * 3 + 1], NA[i * 3 + 2]];
    let am = t > 266 ? 1 - ss(267.2, 272.2, t) : 1; // 结尾：两点越走越远，线慢慢淡没，化星时只剩光点
    // 飞进落日之后，婚礼段的笔迹不再回到原处
    if (!xf && t > 212.9 && tau > 144.5 && tau < 202.6) am = 0;
    // 开始织浑天仪时，互相缠绕的线圈慢慢淡去，只留两枚交扣的素圈和爱心
    if (tau > 150.05 && tau < 172.95) am = 0; // 高潮绕圈：不留线，只剩光点和流星尾（见笔尖处）
    // 飞进落日：整套婚礼笔迹一路缓缓淡去，不再一下消失
    if (tau > 144.5 && tau < 202.6) am *= 1 - ss(211.4, 212.6, t);
    if (tau < 145.8 && t > 201.2) am *= 1 - ss(201.24, 201.9, t); // 婚礼起笔那一小段是从海面过渡进浑天仪的，浑天仪一飞就会被拉长，先收掉
    { const aj = armOf(A === HS ? 's' : 'i', tau); if (aj === -2) am = 0; else if (aj >= 0 && t > ARM[aj].done) { w = armSpin(aj, t, w); nv = rotAx(nv, POLE, armAng(aj, t)); } }
    if (tau > 178.3 && tau < deepT[0]) am *= 1 - ss(deepT[0], deepT[0] + 1.4, t); // 清场：开始织浑天仪时，进场爬上去的那两道弯线淡掉
    // 戒指下面的小尾巴：从海面过来的旧线、以及刚起笔时和上一段混合出来的那一小截，戒指画好（150.05）后都收掉，只留戒圈本身
    if (tau < 145.05 && t > 150 && t < 213) am *= 1 - ss(150.05, 151, t);
    let wfix = 0; if (tau >= 145.05 && tau < 146.2 && t > 150) { const h = wedHeads(tau); wfix = ss(150.05, 151, t); w = lv(w, A === HS ? h.sun : h.ink, wfix); }
    if (xf) {
      const rk = roseK(t, tau); if (rk > 0) { const s = (tau - RS0) / (RS1 - RS0); w = lv(w, A === HS ? roseBloom(s) : roseStem(s), rk); }
      const k = lerp(wedW(tau), 1, wfix); if (k > 0) { const a = xf(w), b = xf(add(w, nv)); w = lv(w, a, k); nv = lv(nv, sub(b, a), k); am *= 1 - .7 * ss(.25, 1, flyK(t)) * k; }
    }
    if (tau > 201.2 && tau < 203.2) am *= ss(202.8, 203.3, tau);
    if (att) { const e = attEnd(tau); if (e) { const c1 = at3(SCN, Math.min(t, e)), c0 = at3(SCN, tau); w = [w[0] + c1[0] - c0[0], w[1] + c1[1] - c0[1], w[2] + c1[2] - c0[2]]; } }
    // 开头绕日：远处太阳按地平线（视线高度）裁切，橙线圈沉到地平线以下的那一截同样看不见
    if (A === HS && tau < 35.1 && CAM) { const k = horizonK(w); if (k < 1) am *= k; }
    G.tau[n] = tau; G.P.set(w, n * 3); G.N.set(nv, n * 3);
    const rk0 = roseK(t, tau); if (rk0 > 0 && rk0 < 1) am *= 1 - .9 * ss(0, .12, rk0) * (1 - ss(.7, .98, rk0));
    G.w[n] = RW * ribbonOn(tau) * ss(.12, 1.5, t - tau) * (1 - .35 * rk0); G.am[n] = am;
    n++;
  }
  G.n = n;
}
// 投影中心线与两条边
function projectG(G, t, tl, fog, oMul) {
  const q = [0, 0, 0];
  for (let i = 0; i < G.n; i++) {
    const o = i * 3, p = [G.P[o], G.P[o + 1], G.P[o + 2]];
    const s = proj(p, q);
    if (!s) { G.ok[i] = 0; continue; }
    G.ok[i] = 1; G.C[o] = s[0]; G.C[o + 1] = s[1]; G.C[o + 2] = s[2];
    const age = t - G.tau[i];
    G.fa[i] = (1 - ss(tl - 8, tl, age)) * clamp(1.3 - s[2] / fog) * oMul * G.am[i];
    // 贴近镜头时限制绸带的屏幕宽度，免得一条宽带糊满画面
    const w0 = G.w[i], w = Math.min(w0, (14 + 6 * clamp(w0 * FF / s[2] / 40 - .35)) * s[2] / FF);
    if (w * FF / s[2] > .5) {
      const nx = G.N[o] * w, ny = G.N[o + 1] * w, nz = G.N[o + 2] * w;
      const a = proj([p[0] + nx, p[1] + ny, p[2] + nz]), b = proj([p[0] - nx, p[1] - ny, p[2] - nz]);
      if (a && b) { G.rk[i] = 1; G.L[o] = a[0]; G.L[o + 1] = a[1]; G.R[o] = b[0]; G.R[o + 1] = b[1]; } else G.rk[i] = 0;
    } else G.rk[i] = 0;
  }
}
const onScreen = (x0, y0, x1, y1) => Math.max(x0, x1) > -60 && Math.min(x0, x1) < W + 60 && Math.max(y0, y1) > -60 && Math.min(y0, y1) < H + 60;
const BK = new Map();
function flushStroke(colr) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [key, b] of BK) { ctx.lineWidth = (key >> 5) / 4; ctx.strokeStyle = rgba(colr, (key & 31) / 24); ctx.stroke(b.p); }
  BK.clear();
}
function bkSeg(wpx, a, x0, y0, x1, y1, idx) {
  const key = Math.round(Math.min(wpx, 7) * 4) * 32 + Math.round(clamp(a) * 24); if ((key & 31) === 0) return;
  let b = BK.get(key); if (!b) { b = { p: new Path2D(), last: -2 }; BK.set(key, b); }
  if (b.last !== idx - 1) b.p.moveTo(x0, y0);
  b.p.lineTo(x1, y1); b.last = idx;
}
// 中心素线：绸带展开处变淡，只留一丝芯线
let CORE_TAU = null, LAYER = null, RPASS = null; // RPASS：交扣处先画被压住的那一截（behind），再画其余（front） // LAYER：浑天仪罩住戒指时按远近分三层画（后半球 / 戒指 / 前半球）
// 两枚戒圈交扣：找出每一段圈线是不是在交叉处被另一枚更近的圈压着（cut），以及压着别人的那一段（over）——用来分层遮挡，不剪断
function ringCuts(G, O) {
  G.cut = null; const cs = 12, grid = new Map(); let any = false;
  for (let i = 0; i < O.n; i++) { if (!O.ok[i] || !isRingTau(O.tau[i]) || O.fa[i] < .05) continue; const o = i * 3, k = Math.floor(O.C[o] / cs) + ',' + Math.floor(O.C[o + 1] / cs); (grid.get(k) || grid.set(k, []).get(k)).push(o); any = true; }
  if (!any) return;
  const cut = new Uint8Array(G.n);
  for (let i = 0; i < G.n; i++) {
    if (!G.ok[i] || !isRingTau(G.tau[i])) continue;
    const o = i * 3, x = G.C[o], y = G.C[o + 1], z = G.C[o + 2], gap = clamp(.34 * FF / z, 6, 22), cx = Math.floor(x / cs), cy = Math.floor(y / cs), rr = Math.ceil(gap / cs);
    for (let a = -rr; a <= rr; a++) for (let b = -rr; b <= rr; b++) { const L = grid.get((cx + a) + ',' + (cy + b)); if (!L) continue;
      for (const q of L) if (O.C[q + 2] < z - .08 && Math.hypot(O.C[q] - x, O.C[q + 1] - y) < gap) { cut[i] = 1; (O.over ||= new Uint8Array(O.n))[q / 3] = 1; } }
  }
  G.cut = cut;
}
function drawCore(G, colr, wW, minPx) {
  for (let i = 1; i < G.n; i++) {
    if (!G.ok[i] || !G.ok[i - 1]) continue;
    if (CORE_TAU && !isRingTau(G.tau[i])) continue;
    if (RPASS) { const bh = !!(G.cut && (G.cut[i] || G.cut[i - 1])); if (RPASS === 'behind' ? !bh : bh) continue; }
    const o = i * 3, p = o - 3;
    if (LAYER) { const ring = isRingTau(G.tau[i]), back = !ring && G.C[o + 2] > LAYER.z; if (LAYER.m === 'mid' ? !ring : LAYER.m === 'back' ? !back : (ring || back)) continue; } if (!onScreen(G.C[p], G.C[p + 1], G.C[o], G.C[o + 1])) continue;
    let wpx = wW * FF / G.C[o + 2], a = Math.min(G.fa[i], G.fa[i - 1] * 1.5); // 隐藏点和可见点之间那一段也不画，免得拉出一根直线
    if (wpx < minPx) { a *= Math.max(.55, (wpx / minPx) ** .4); wpx = minPx; }
    const rib = G.rk[i] ? clamp(G.w[i] * FF / G.C[o + 2] / 6) : 0;
    a *= 1 - rib; if (a < .015) continue;
    bkSeg(wpx, a, G.C[p], G.C[p + 1], G.C[o], G.C[o + 1], i);
  }
  flushStroke(colr);
}
// 绸带面：实心，正反两面深浅不同，侧光时出高光；两条笔迹的所有小片按远近排序后从远到近画（画家算法）
let RQ = [], RQn = 0;
function pushRibbon(G, pal) {
  for (let i = 1; i < G.n; i++) {
    if (!G.rk[i] || !G.rk[i - 1] || !G.ok[i] || !G.ok[i - 1]) continue;
    const o = i * 3, p = o - 3;
    if (!onScreen(G.L[p], G.L[p + 1], G.R[o], G.R[o + 1])) continue;
    const ex = G.L[o] - G.R[o], ey = G.L[o + 1] - G.R[o + 1], cx = G.C[o] - G.C[p], cy = G.C[o + 1] - G.C[p + 1];
    const cr = ex * cy - ey * cx, facing = clamp(Math.abs(cr) / (Math.hypot(ex, ey) * Math.hypot(cx, cy) + 1e-6));
    const a = G.fa[i] * clamp(G.w[i] * FF / G.C[o + 2] / 1.6);
    if (a < .02) continue;
    const f = Math.round(facing * 8), side = cr > 0 ? 1 : 0;
    const q = RQ[RQn] || (RQ[RQn] = { z: 0, k: '', x: new Float32Array(8) });
    q.z = G.C[o + 2] + G.C[p + 2];
    q.k = pal.cache[side * 9 + f] + Math.round(a * 20);
    q.x[0] = G.L[p]; q.x[1] = G.L[p + 1]; q.x[2] = G.L[o]; q.x[3] = G.L[o + 1]; q.x[4] = G.R[o]; q.x[5] = G.R[o + 1]; q.x[6] = G.R[p]; q.x[7] = G.R[p + 1];
    RQn++;
  }
}
function ribbonPal(dark, light, sheen) {
  const cache = [];
  for (let side = 0; side < 2; side++) for (let f = 0; f <= 8; f++) {
    const k = f / 8; let c = k < .8 ? mixC(dark, light, k / .8) : mixC(light, sheen, (k - .8) / .2);
    if (!side) c = mixC(c, dark, .18);
    cache.push(`${c[0] | 0},${c[1] | 0},${c[2] | 0}|`);
  }
  return { cache };
}
function heartPath(r) { // 以 (0,0) 为中心、宽约 2r 的小爱心
  ctx.beginPath(); ctx.moveTo(0, r * .75);
  ctx.bezierCurveTo(-r * 1.25, -r * .05, -r * .7, -r * 1.05, 0, -r * .45);
  ctx.bezierCurveTo(r * .7, -r * 1.05, r * 1.25, -r * .05, 0, r * .75); ctx.closePath();
}
// 线描钻石：圆形明亮式只留最少的线——腰线、台面、冠部 8 线、亭部 8 线、4 根爪；顶上一颗四芒星
const DIA_T = (() => { const t0 = 173 + 5.3 * Einv(.5); return beatT[Math.min(beatT.length - 1, bs(beatT, t0) + 1)]; })();
const DIA = (() => {
  const base = add(ringA(PI / 2), [0, 0, BW / 2]), up = [0, 1, 0], side = [1, 0, 0], ax = [0, 0, 1];
  const g = 1.05, hg = .66, ct = .38, pv = 1, tr = .55 * g;
  const at = (h, r, a) => add(base, add(mul(up, h), add(mul(side, r * Math.cos(a)), mul(ax, r * Math.sin(a)))));
  const L = [], ring = (h, r, n) => { for (let j = 0; j < n; j++) L.push([at(h, r, j / n * TAU), at(h, r, (j + 1) / n * TAU), 1]); };
  ring(hg, g, 32); ring(hg + ct, tr, 8);
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; L.push([at(hg + ct, tr, a), at(hg, g, a + PI / 8), .75]); L.push([at(hg, g, a + PI / 8), at(hg - pv, 0, 0), .6]); }
  for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + PI / 4; L.push([at(.02, .3, a), at(hg + .08, g * .97, a), .85]); }
  return { L, base, top: at(hg + ct, 0, 0) };
})();
const wedEnd = t => 1 - ss(211.4, 212.6, t);
function drawDiamond(t, xf, nk, film) {
  const d = t - DIA_T; if (d < 0) return;
  const a0 = wedEnd(t); if (a0 < .01) return;
  const gk = Math.min(1.08, EO(clamp(d / .45)) * 1.08) - .08 * ss(.45, .8, d), M = p => { const v = add(DIA.base, mul(sub(p, DIA.base), gk)); return xf ? xf(v) : v; };
  const col = mixC([62, 72, 104], [236, 244, 255], film);
  ctx.save(); ctx.lineCap = 'round';
  if (film > .05) ctx.globalCompositeOperation = 'lighter';
  shadowGroup(rgba([200, 225, 255], .9 * film), film > .05 ? 10 * scale * dpr : 0, () => { for (const [p, q, w] of DIA.L) {
    const A = proj(M(p)), B = proj(M(q)); if (!A || !B) continue;
    ctx.strokeStyle = rgba(col, .9 * w * a0); ctx.lineWidth = clamp(.022 * FF / A[2], .7, 2.4) * (w > .9 ? 1.2 : 1);
    ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
  } });
  ctx.restore();
  // 四芒星：长出来那一下最亮，之后每个小节的重拍闪一下
  let sp = 1.6 * Math.exp(-d / .5);
  for (let j = bs(barT, t); j >= 0 && t - barT[j] < 2; j--) if (barT[j] > DIA_T + .1) sp += .8 * Math.exp(-(t - barT[j]) / .35);
  const q = proj(M(DIA.top)); if (!q || sp < .02) return;
  const r = clamp(.6 * FF / q[2], 10, 60) * Math.min(1.4, .5 + sp * .5), aa = Math.min(1, sp) * a0;
  ctx.save(); ctx.globalCompositeOperation = film > .3 ? 'lighter' : 'source-over'; ctx.shadowColor = '#fff'; ctx.shadowBlur = 12 * scale * dpr;
  ctx.strokeStyle = rgba(mixC([120, 140, 190], [255, 255, 255], film), .95 * aa); ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.moveTo(q[0] - r, q[1]); ctx.lineTo(q[0] + r, q[1]); ctx.moveTo(q[0], q[1] - r * 1.3); ctx.lineTo(q[0], q[1] + r * 1.3); ctx.stroke();
  ctx.lineWidth = .8; ctx.beginPath(); ctx.moveTo(q[0] - r * .35, q[1] - r * .35); ctx.lineTo(q[0] + r * .35, q[1] + r * .35); ctx.moveTo(q[0] + r * .35, q[1] - r * .35); ctx.lineTo(q[0] - r * .35, q[1] + r * .35); ctx.stroke();
  const g = ctx.createRadialGradient(q[0], q[1], 0, q[0], q[1], r * .5); g.addColorStop(0, rgba([255, 255, 255], .9 * aa)); g.addColorStop(1, rgba([255, 255, 255], 0)); ctx.fillStyle = g; ctx.fillRect(q[0] - r, q[1] - r, 2 * r, 2 * r);
  ctx.restore();
}
function drawPetals(t, xf, nk) {
  const fk = flyK(t), list = [];
  const PC = [0, 1, 2].map(i => mixC(PAL_SUN[i], PAL_SUNN[i], nk));
  for (const q of PETALS_H) {
    const dt = t - q.b; if (dt < 0) continue;
    // 炸开 + 旋风
    const ex = mul(q.dir, q.sp * (1 - Math.exp(-dt * 3.2)) / 3.2 * 1.6);
    const rel = sub(q.p0, WC), r0 = Math.hypot(rel[0], rel[2]), th0 = Math.atan2(rel[2], rel[0]);
    const th = th0 + 2.3 * (1 + .6 * q.h0) * dt, rr = lerp(r0, 4.2 + 3.2 * q.h1, 1 - Math.exp(-dt * 1.1)), yy = rel[1] + 1.6 * Math.sin(dt * 1.2 + q.h2 * 6) * (1 - Math.exp(-dt * 1.5)) + .5 * dt * (q.h1 - .35);
    let P0 = add(add(WC, [rr * Math.cos(th), yy, rr * Math.sin(th)]), ex);
    // 落到心上
    const T = xf ? xf(q.T) : q.T, k = E(clamp((t - (q.L - 1.4)) / 1.4)), landed = t > q.L;
    let w = lv(P0, T, k);
    if (landed) w = add(w, [0, .04 * Math.sin(t * 2.2 + q.h0 * 9), 0]);
    const s = proj(w); if (!s) continue;
    const a = (1 - ss(.65, 1, fk)) * ss(0, .08, dt); if (a < .02) continue;
    list.push([s, q, dt, landed, k, a]);
  }
  list.sort((x, y) => y[0][2] - x[0][2]);
  ctx.save();
  for (const [s, q, dt, landed, k, a] of list) {
    const px = clamp(FF * q.sz / s[2], 1.6, 18) * (1 - .6 * fk), spin = landed ? q.h0 * TAU + .15 * Math.sin(t * 1.7 + q.h1 * 9) : q.h0 * TAU + dt * (3 + 4 * q.h1) * (1 - k);
    const flip = landed ? .62 : .3 + .7 * Math.abs(Math.sin(dt * (4 + 3 * q.h2) + q.h1 * 9));
    let c = PC[q.shade]; if (fk > 0) c = mixC(c, mixC(GOLDN, LIGHT, .5), fk);
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, ox * dpr, oy * dpr); ctx.translate(s[0], s[1]); ctx.rotate(spin);
    // 落到戒带上的花瓣：贴着戒圈一闪，化进线里
    const melt = landed ? ss(0, .55, t - q.L) : 0, PA = hasA('petal0');
    if (melt < 1) {
      ctx.save(); ctx.scale(1, flip);
      if (PA) drawA('petal' + (q.shade * 2 + (q.h2 > .5 ? 1 : 0)), nk, -px * 1.25, -px * 1.25, px * 2.5, px * 2.5, .97 * a * (1 - melt));
      else { ctx.fillStyle = rgba(c, .95 * a * (1 - melt)); ctx.beginPath(); ctx.ellipse(0, 0, px, px * .62, 0, 0, TAU); ctx.fill(); }
      ctx.restore();
    }
    if (landed && melt < 1) { const g = 1 - melt, r = px * (1.2 + 2.5 * melt); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = rgba(mixC(c, LIGHT, .6), .35 * a * g * Math.sin(PI * melt)); ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
  }
  ctx.restore();
}
function flushRibbons() {
  const arr = RQ.slice(0, RQn).sort((a, b) => b.z - a.z);
  let path = null, key = '';
  const out = () => { if (!path) return; const [c, a] = key.split('|'), st = `rgba(${c},${(+a / 20).toFixed(2)})`; ctx.fillStyle = st; ctx.fill(path); ctx.strokeStyle = st; ctx.lineWidth = .7; ctx.stroke(path); };
  for (const q of arr) {
    if (q.k !== key) { out(); path = new Path2D(); key = q.k; }
    const x = q.x; path.moveTo(x[0], x[1]); path.lineTo(x[2], x[3]); path.lineTo(x[4], x[5]); path.lineTo(x[6], x[7]); path.closePath();
  }
  out(); RQn = 0;
}
// 倒影（y 取反、带水波抖动）与海面投影
function drawMirror(G, t, colr, oMul, fog, tl, shadow, Ld) {
  let px = 0, py = 0, prev = false; const q = [0, 0, 0];
  for (let i = 0; i < G.n; i++) {
    const o = i * 3, y = G.P[o + 1];
    if (y < .03) { prev = false; continue; }
    let w, hf, wpx;
    if (shadow) { const k = y / Ld[1]; w = [G.P[o] - Ld[0] * k, 0, G.P[o + 2] - Ld[2] * k]; hf = Math.exp(-y / 7); }
    else { w = [G.P[o] + .06 * Math.sin(G.P[o + 2] * 2.3 + t * 2), -y, G.P[o + 2]]; hf = Math.exp(-y / 1.6); }
    const s = proj(w, q); if (!s) { prev = false; continue; }
    if (prev && Math.abs(s[0] - px) + Math.abs(s[1] - py) < .8 && i < G.n - 1) continue;
    const age = t - G.tau[i], a = (1 - ss(tl - 8, tl, age)) * clamp(1.3 - s[2] / fog) * oMul * hf * G.am[i];
    wpx = Math.max(1, (shadow ? .05 + .03 * y : .022) * FF / s[2]);
    if (prev && a > .01 && onScreen(px, py, s[0], s[1])) bkSeg(wpx, a, px, py, s[0], s[1], i);
    prev = true; px = s[0]; py = s[1];
  }
  flushStroke(colr);
}
// 光沿线流动：重拍时一粒光从笔尖出发，沿画过的线往回跑
const PULSE = [];
for (const t of beatT) {
  const ch = (t > 35.7 && t < 106) || (t > 150.7 && t < 201.3);
  if (ch || barT.includes(t)) PULSE.push([t, ch ? .8 : .6]);
}
const PULSEt = PULSE.map(p => p[0]);
function gIndex(G, tau) { const x = (tau - G.tau[0]) * RATE; if (x < 0 || x > G.n - 1) return -1; return Math.round(x); }
function drawPulses(G, t, colr) {
  const i1 = bs(PULSEt, t); if (i1 < 0 || t - PULSE[i1][0] > 1.6) return;
  ctx.save(); shadowGroup(rgba(colr, .9), 10 * scale * dpr, () => {
  for (let j = i1; j >= 0 && j > i1 - 6; j--) {
    const [tb, am] = PULSE[j], d = t - tb; if (d > 1.6) break;
    const tp = tb - 3.2 * d, k = gIndex(G, tp); if (k < 2 || !G.ok[k]) continue;
    const a = am * (1 - d / 1.6) * Math.min(1, d * 8) * G.fa[k];
    // 一小段被点亮的线
    ctx.beginPath(); let on = false;
    for (let m = Math.max(0, k - 14); m <= Math.min(G.n - 1, k + 4); m++) { if (!G.ok[m]) { on = false; continue; } const o = m * 3; on ? ctx.lineTo(G.C[o], G.C[o + 1]) : ctx.moveTo(G.C[o], G.C[o + 1]); on = true; }
    ctx.strokeStyle = rgba(colr, a * .8); ctx.lineWidth = Math.max(1.4, .05 * FF / G.C[k * 3 + 2]); ctx.stroke();
    ctx.fillStyle = rgba(LIGHT, a); ctx.beginPath(); ctx.arc(G.C[k * 3], G.C[k * 3 + 1], Math.max(1.6, Math.min(5, .06 * FF / G.C[k * 3 + 2])), 0, TAU); ctx.fill();
  }
  });
  ctx.restore();
}
// 串在线上的音符珠子：音符响起时笔尖在哪里，就在那里留一颗珠子，响时一亮
const BEADS_I = [], BEADS_S = [];
S.mb.forEach(r => BEADS_I.push([r[0], .55 + r[2] / 160, 0]));
S.mel.forEach(r => BEADS_I.push([r[0], .8, 0]));
S.walk.forEach(r => BEADS_S.push([r[0], .6, 0]));
onsets('竖琴', 35, 106, 20).concat(onsets('钢片琴', 35, 106, 20), onsets('钟琴', 35, 106, 20)).forEach(r => BEADS_S.push([r[0], .45 + r[1] / 300, 0]));
onsets('八音盒', 106, 146).concat(onsets('钢琴', 106, 146)).forEach(r => (r[1] % 2 ? BEADS_I : BEADS_S).push([r[0], .55, 0]));
barT.filter(t => t > 46.4 && t < 57.95).forEach(t => BEADS_I.push([t, 1.6, 1])); // 大盘旋上的灯
BEADS_I.sort((a, b) => a[0] - b[0]); BEADS_S.sort((a, b) => a[0] - b[0]);
function drawBeads(G, list, t, colr, glowC) {
  if (!G.n) return;
  const lo = G.tau[0], j1 = bs(list.map(b => b[0]), t);
  for (let j = j1; j >= 0; j--) {
    const [tb, sz, lamp] = list[j]; if (tb < lo) break;
    const k = gIndex(G, tb); if (k < 0 || !G.ok[k]) continue;
    const o = k * 3, d = t - tb, z = G.C[o + 2], fl = Math.exp(-d / .35);
    const r = Math.max(1, Math.min(lamp ? 9 : 5, (lamp ? .1 : .045) * sz * FF / z)) * (1 + .8 * fl);
    const a = G.fa[k] * (lamp ? .9 : .55 + .45 * fl);
    if (lamp || fl > .05) { const g = ctx.createRadialGradient(G.C[o], G.C[o + 1], 0, G.C[o], G.C[o + 1], r * (lamp ? 5 : 4)); g.addColorStop(0, rgba(glowC, a * (lamp ? .55 : .7 * fl))); g.addColorStop(1, rgba(glowC, 0)); ctx.fillStyle = g; ctx.fillRect(G.C[o] - r * 5, G.C[o + 1] - r * 5, r * 10, r * 10); }
    ctx.fillStyle = rgba(fl > .3 || lamp ? LIGHT : colr, a); ctx.beginPath(); ctx.arc(G.C[o], G.C[o + 1], r * .5, 0, TAU); ctx.fill();
  }
}
// 一整条笔迹
function drawTrail(G, A, NA, t, st, colr, dark, light, wW, minPx, startTau, xf, att, RW, glowC) {
  gather(G, A, NA, t, st.tl, startTau, xf, att, RW);
}
function ring3(c, e1, e2, R, n = 72) { const pts = []; for (let i = 0; i <= n; i++) { const a = i / n * TAU; pts.push(add(c, add(mul(e1, R * Math.cos(a)), mul(e2, R * Math.sin(a))))); } return pts; }
function poly3(pts, colr, a, wW, minW = .5) {
  ctx.beginPath(); let on = false, zs = 0, n = 0;
  for (const p of pts) { const s = proj(p); if (!s) { on = false; continue; } if (!on) ctx.moveTo(s[0], s[1]); else ctx.lineTo(s[0], s[1]); on = true; zs += s[2]; n++; }
  if (!n) return; ctx.lineWidth = Math.max(minW, Math.min(5, wW * FF / (zs / n))); ctx.strokeStyle = rgba(colr, a); ctx.stroke();
}
function horizonPts() {
  const pts = []; const yaw = Math.atan2(CAM.f[0], CAM.f[2]);
  for (let i = -40; i <= 40; i++) { const a = yaw + i * .05, d = [Math.sin(a), 0, Math.cos(a)]; const s = projDir(d); if (s) pts.push(s); }
  return pts;
}
// 海平线远处的连绵群山：画在无穷远（只按方向取），三层由远到近、由淡到浓，山脚化进海雾；
// 太阳所在的方位压出一道山口，日轮永远不被挡住，只让光晕漫过山脊
const MTN = [{ h: .056, a: .5, s: 1.3 }, { h: .04, a: .72, s: 2.1 }, { h: .025, a: 1, s: 3.4 }];
function mtnH(az, L) {
  const m = MTN[L]; let y = 0, f = 2.3 * m.s, am = 1, ws = 0;
  for (let o = 0; o < 5; o++) { y += am * (1 - Math.abs(Math.sin(az * f + hash(L * 11 + o * 3.7) * 40))); ws += am; f *= 2.03; am *= .48; }
  y /= ws; const big = .55 + .45 * Math.sin(az * 1.7 * m.s + L * 2.1) * Math.sin(az * .9 + L);
  return m.h * clamp(y * y * 1.6 * big + .08);
}
function drawMountains(t, so, film, nk, NG) {
  const yaw = Math.atan2(CAM.f[0], CAM.f[2]), sd = sub(so.c, CAM.p), sAz = Math.atan2(sd[0], sd[2]), sDist = Math.hypot(sd[0], sd[2]);
  const sEl = Math.atan2(sd[1], sDist), sR = so.r * (so.d || 1) / Math.hypot(sDist, sd[1]), vw = 1 - ss(sR * 2, sR * 4 + .06, sEl);
  const paper = 1 - film, ink = [58, 54, 60], dusk = mixC([92, 62, 86], [22, 20, 42], NG);
  for (let L = 0; L < 3; L++) {
    const top = [], hz = [];
    for (let i = -70; i <= 70; i++) {
      const az = yaw + i * .03; let da = Math.abs(az - sAz); da = Math.min(da % TAU, TAU - da % TAU);
      const e = mtnH(az, L) * (1 - vw * (1 - ss(sR * 1.25, sR * 2.6 + .015, da)));
      const q = projDir([Math.sin(az), Math.tan(e), Math.cos(az)]), h = projDir([Math.sin(az), 0, Math.cos(az)]);
      if (q && h) { top.push(q); hz.push(h); }
    }
    if (top.length < 2) continue;
    let ymin = 1e9, yh = 0; for (const q of top) ymin = Math.min(ymin, q[1]); for (const q of hz) yh = Math.max(yh, q[1]);
    if (yh - ymin < 1) continue;
    const a = MTN[L].a, c = mixC(ink, dusk, film), al = (paper * .22 + film * .55) * a;
    const g = ctx.createLinearGradient(0, ymin, 0, yh); g.addColorStop(0, rgba(c, al)); g.addColorStop(.6, rgba(c, al * .75)); g.addColorStop(1, rgba(c, al * .25));
    ctx.fillStyle = g; ctx.beginPath(); top.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); for (let i = hz.length - 1; i >= 0; i--) ctx.lineTo(hz[i][0], hz[i][1] + 1); ctx.closePath(); ctx.fill();
    // 山脊一笔淡墨勾线（远的更淡）
    ctx.strokeStyle = rgba(c, al * (paper ? 1.1 : .8)); ctx.lineWidth = .7; ctx.beginPath(); top.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.stroke();
  }
}
function render(t) {
  t = clamp(t, 0, DUR + 30); const tt = Math.min(t, DUR);
  const st = stateAt(tt), nk = st.night;
  {
    let cp = at3(CP, tt); const cq = at3(CQ, tt), fw = nrm(sub(cq, cp));
    cp = add(cp, mul(fw, .28 * Math.min(1.5, barEnv(tt, .35))));
    let dz = 0; for (const z of DZ) { const d = tt - z; if (d > 0 && d < 2.8) dz += E(P(d, 0, .45)) * (1 - E(P(d, .45, 2.8))); }
    FF = F * (1 + .22 * dz); cp = add(cq, mul(sub(cp, cq), 1 + .22 * dz));
    setCam(cp, cq, st.roll);
  }
  const inkC = mixC(mixC(INK, INKN, nk), INKW, NGT(t)), sunC = mixC(SUN, SUNN, nk), goldC = mixC(GOLD, GOLDN, nk), silvC = mixC(SILV, SILVN, nk);
  const film = GLX ? nk : 0, NG = NGT(t), flare = .8 * ss(178, 182, t) * (1 - ss(208.6, 210.6, t)), disc = t < 177.5 || t > 215 ? 1 : 1 - ss(177.6, 179.2, t); // 浑天仪这一场不画日轮，只留光晕和星芒
  if (GLX) { if (film > .001) GLX.draw(t, st.so, 1, flare, NG, starK(t), disc); else GLX.clear(); }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
  if (!GLX) { ctx.fillStyle = '#0e0d0c'; ctx.fillRect(0, 0, cv.width, cv.height); }
  const k = scale * dpr;
  ctx.setTransform(1, 0, 0, 1, ox * dpr, oy * dpr);
  if (film < .999) { ctx.globalAlpha = 1 - film; ctx.drawImage(paper, 0, 0); ctx.globalAlpha = 1; }
  if (!GLX && nk > .001) { ctx.globalAlpha = nk; ctx.drawImage(night, 0, 0); ctx.globalAlpha = 1; }
  ctx.setTransform(k, 0, 0, k, ox * dpr, oy * dpr);
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  if (st.warm > .01) { ctx.fillStyle = rgba([236, 168, 120], .06 * st.warm * (1 - film)); ctx.fillRect(0, 0, W, H); }
  if (!GLX) { const dk = 4 * nk * (1 - nk); if (dk > .01) { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, rgba([92, 70, 120], .45 * dk)); g.addColorStop(.55, rgba([226, 120, 92], .38 * dk)); g.addColorStop(1, rgba([70, 60, 100], .3 * dk)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); } }
  // 星空
  if (!GLX && nk > .01) for (const s of STARS) { const q = projDir(s.d); if (!q || q[0] < -5 || q[0] > W + 5 || q[1] < -5 || q[1] > H + 5) continue; const tw = .55 + .45 * Math.sin(t * (1 + s.s) + s.ph); ctx.fillStyle = rgba([235, 238, 255], nk * tw * (.3 + .3 * s.s)); ctx.beginPath(); ctx.arc(q[0], q[1], s.s * .8, 0, TAU); ctx.fill(); }
  // 海平线（无穷远）
  const hz = horizonPts();
  // 淡墨云
  {
    const amt = (1 - nk) * (1 - .6 * ss(58, 60, t) * (1 - ss(79.5, 81.5, t)));
    if (amt > .02 && CLOUD.length) {
      const cs = 90, cx = Math.floor(CAM.p[0] / cs), cz = Math.floor(CAM.p[2] / cs), list = [];
      for (let ix = cx - 5; ix <= cx + 5; ix++) for (let iz = cz - 5; iz <= cz + 5; iz++) {
        const h = hash(ix * 73.13 + iz * 19.71); if (h < .4) continue;
        const c = [(ix + hash(ix * 3.1 + iz * 7.7)) * cs, 24 + 22 * hash(ix * 5.3 - iz * 2.9), (iz + hash(ix * 1.7 + iz * 9.1)) * cs];
        const s = proj(c); if (!s || s[2] < 18) continue;
        const wW = 46 + 50 * hash(ix + iz * 13.3), sw = FF * wW / s[2];
        if (s[0] + sw < 0 || s[0] - sw > W || s[1] + sw * .3 < 0 || s[1] - sw * .3 > H) continue;
        list.push([s[2], s[0], s[1], sw, (ix * 7 + iz * 3) & 3, h]);
      }
      list.sort((a, b) => b[0] - a[0]);
      const CA = [0, 1, 2, 3, 4, 5].every(i => hasA('cloud' + i)) ? [0, 1, 2, 3, 4, 5].map(i => AIMG('cloud' + i)) : null;
      for (const [z, x, y, sw, k, h] of list) { const fz = clamp((z - 18) / 40) * clamp(1.35 - z / 430);
        if (CA) { ctx.globalAlpha = amt * .62 * fz; ctx.drawImage(CA[Math.floor(h * 97) % 6], x - sw / 2, y - sw * .27, sw, sw * .5); }
        else { ctx.globalAlpha = amt * .3 * fz; ctx.drawImage(CLOUD[k], x - sw / 2, y - sw * .21, sw, sw * .43); } }
      ctx.globalAlpha = 1;
    }
  }
  drawMountains(t, st.so, film, nk, NG);
  // 太阳：光晕、日轮（被海面遮住下半）、海面上的光路
  const so = st.so, sc = proj(so.c);
  const so2 = 1 - film;
  if (sc && so.o * so2 > .01) {
    const R = FF * so.r * (so.d || 1) / sc[2];
    const g = ctx.createRadialGradient(sc[0], sc[1], R * .6, sc[0], sc[1], R * 6);
    g.addColorStop(0, rgba(mixC(sunC, LIGHT, .35), .28 * so.o * so2 * (.6 + st.warm * .5))); g.addColorStop(.4, rgba(sunC, .08 * so.o * so2)); g.addColorStop(1, rgba(sunC, 0));
    ctx.fillStyle = g; ctx.fillRect(sc[0] - R * 6, sc[1] - R * 6, R * 12, R * 12);
    ctx.save();
    if (hz.length > 1) { ctx.beginPath(); ctx.moveTo(hz[0][0], -2000); for (const p of hz) ctx.lineTo(p[0], p[1]); ctx.lineTo(hz[hz.length - 1][0], -2000); ctx.closePath(); ctx.clip(); }
    const g2 = ctx.createRadialGradient(sc[0] - R * .3, sc[1] - R * .3, R * .1, sc[0], sc[1], R);
    g2.addColorStop(0, rgba(mixC(sunC, LIGHT, .3), so.o * so2)); g2.addColorStop(.8, rgba(sunC, so.o * so2 * .92)); g2.addColorStop(1, rgba(sunC, so.o * so2 * .6));
    ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(sc[0], sc[1], R, 0, TAU); ctx.fill();
    ctx.restore();
    // 海面光路：从脚下延伸到太阳下方
    const base = [so.c[0], 0, so.c[2]], dir = sub(base, [CAM.p[0], 0, CAM.p[2]]), dl = len(dir);
    for (let i = 0; i < 70; i++) {
      const u = (i + .5) / 70, wp = add([CAM.p[0], 0, CAM.p[2]], mul(dir, .08 + .92 * u ** .6));
      const side = nrm(cross(UP, nrm(dir))), half = so.r * (.25 + .9 * u) * (.6 + .4 * Math.sin(t * 2.6 + i * 1.7));
      const a = proj(add(wp, mul(side, -half))), b = proj(add(wp, mul(side, half)));
      if (!a || !b) continue;
      ctx.strokeStyle = rgba(i % 3 ? sunC : silvC, so.o * so2 * .45 * (.3 + .7 * u) * (.5 + .5 * Math.sin(t * 3.3 + i))); ctx.lineWidth = Math.max(.6, 2.2 * u);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
  }
  if (hz.length > 1) { ctx.strokeStyle = rgba(inkC, .28 * (1 - film)); ctx.lineWidth = 1; ctx.beginPath(); hz.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); }
  // 海面：随相机流动的世界坐标水纹
  {
    const cz = CAM.p[2], cx = CAM.p[0], fz = CAM.f[2], fx = CAM.f[0];
    const sp = 2.6, base = Math.floor((cz - 60) / sp);
    for (let j = 0; j < 90; j++) {
      const z = (base + j) * sp; const pts = [];
      for (let i = 0; i <= 26; i++) { const x = cx - 80 + i * 160 / 26; pts.push([x, .03 * Math.sin(x * .7 + z * 1.3 + t * 1.6), z]); }
      const mid = [cx, 0, z], s = proj(mid); const d = s ? s[2] : Math.hypot(z - cz, 0);
      const a = .15 * clamp(1.2 - d / 120) * clamp((d - 1.5) / 6) * st.sea * (1 - .4 * nk) * (1 - film);
      if (a > .01) poly3(pts, inkC, a, .012, .5);
    }
  }
  // 远山（余生段）
  {
    const a = ss(204, 208, t) * (1 - ss(244.4, 247.5, t)) * (1 - film);
    if (a > .01) for (const side of [-1, 1]) for (let L = 0; L < 3; L++) {
      const x0 = CAM.p[0] + side * (34 + 22 * L), pts = [];
      for (let i = 0; i <= 80; i++) { const z = CAM.p[2] - 20 + i * 4; let y = 0, f = .02, am = 1; for (let o = 0; o < 4; o++) { y += am * Math.sin(z * f + o * 1.7 + L * 3 + side); f *= 2.1; am *= .5; } pts.push([x0 + side * 6 * Math.sin(z * .013 + L), 6 + 4 * L + 5 * y, z]); }
      poly3(pts, inkC, a * (.5 - .12 * L), .06);
    }
  }
  // 涟漪
  {
    const i1 = bs(RIPt, t);
    for (let i = i1; i >= 0; i--) {
      const r = RIP[i], d = t - r.t; if (d > 10) break; if (d > r.dur) continue;
      const colr = r.col === 'i' ? inkC : r.col === 's' ? sunC : silvC;
      for (let j = 0; j < (r.n || 1); j++) { const dj = d - j * .2; if (dj < 0) continue; const kk = EO(clamp(dj / r.dur)); poly3(ring3(r.c, [1, 0, 0], [0, 0, 1], .2 + r.R * kk * (1 - j * .12), 96), colr, r.o * (1 - kk) ** 1.4 * (1 - j * .2), .03); }
    }
  }
  // 空气里的微尘：近处大、远处小，镜头一动就有视差
  {
    const cs = 5, bx = Math.floor(CAM.p[0] / cs), by = Math.floor(CAM.p[1] / cs), bz = Math.floor(CAM.p[2] / cs);
    const dc = mixC(mixC(INK, GOLD, .55), LIGHT, nk);
    for (let ix = bx - 6; ix <= bx + 6; ix++) for (let iy = Math.max(0, by - 1); iy <= by + 2; iy++) for (let iz = bz - 6; iz <= bz + 6; iz++) {
      const h = hash(ix * 12.9 + iy * 78.2 + iz * 37.7); if (h < .55) continue;
      const p = [(ix + hash(h * 91)) * cs + .6 * Math.sin(t * .23 + h * 40), (iy + hash(h * 37)) * cs + .4 * Math.sin(t * .31 + h * 17), (iz + hash(h * 53)) * cs];
      const s = proj(p); if (!s || s[2] < 1 || s[2] > 32 || s[0] < 0 || s[0] > W || s[1] < 0 || s[1] > H) continue;
      const a = .32 * clamp((s[2] - 1) / 3) * clamp(1 - s[2] / 32) * (.6 + .4 * Math.sin(t * 1.3 + h * 60));
      ctx.fillStyle = rgba(dc, a); ctx.beginPath(); ctx.arc(s[0], s[1], clamp(.025 * FF / s[2], .5, 3.2), 0, TAU); ctx.fill();
    }
  }
  // 银光
  {
    const i1 = bs(SPKt, t);
    for (let i = i1; i >= 0; i--) {
      const s = SPK[i], d = t - s.t; if (d > 4) break; if (d > s.life) continue;
      const q = proj(s.p); if (!q) continue;
      const kk = d / s.life, a = (d < .04 ? d / .04 : 1) * (1 - kk) ** 1.6, sz = Math.min(14, s.s * FF / q[2] * .12 * (1 + 1.5 * (1 - kk)));
      const colr = s.c === 's' ? sunC : silvC;
      ctx.fillStyle = rgba(colr, a); ctx.beginPath(); ctx.arc(q[0], q[1], Math.max(.8, sz * .35), 0, TAU); ctx.fill();
      ctx.strokeStyle = rgba(colr, a * .6); ctx.lineWidth = .9; ctx.beginPath(); ctx.moveTo(q[0] - sz * 1.8, q[1]); ctx.lineTo(q[0] + sz * 1.8, q[1]); ctx.moveTo(q[0], q[1] - sz * .8); ctx.lineTo(q[0], q[1] + sz * .8); ctx.stroke();
    }
  }
  const xf = (t > 144.5 && t < 213) ? wedXform(tt) : null;
  const fade = 1 - .55 * E(P(t, 275.76, 277.76));
  // 余生：河灯、孔明灯、海鸥
  if (t > 203 && t < 249 && film > .01) {
    const vis = film * ss(203, 205, t), WARM = [255, 186, 112], FL = [255, 226, 168], SIL = [58, 32, 44];
    for (const L of LANT_SEA) {
      const d = t - L.t; if (d < 0) continue;
      const ig = ss(0, .5, d), p = [L.p[0] + .3 * Math.sin(.3 * d + L.ph), .12 + .04 * Math.sin(1.7 * t + L.ph), L.p[2] + .25 * d], s = proj(p);
      if (!s || s[2] > 140 || s[0] < -50 || s[0] > W + 50 || s[1] < -50 || s[1] > H + 50) continue;
      const sz = FF * .32 / s[2], a = vis * clamp(1.25 - s[2] / 140) * clamp((s[2] - 1.5) / 3), fl = .8 + .2 * Math.sin(9 * t + L.ph * 3);
      const r = proj([p[0], -.35, p[2]]);
      if (r) { const g = ctx.createRadialGradient(r[0], r[1], 0, r[0], r[1], sz * 3); g.addColorStop(0, rgba(WARM, .5 * a * ig)); g.addColorStop(1, rgba(WARM, 0)); ctx.fillStyle = g; ctx.save(); ctx.translate(r[0], r[1]); ctx.scale(.45, 1.8); ctx.translate(-r[0], -r[1]); ctx.fillRect(r[0] - sz * 3, r[1] - sz * 3, sz * 6, sz * 6); ctx.restore(); }
      const g = ctx.createRadialGradient(s[0], s[1] - sz * .5, 0, s[0], s[1] - sz * .5, sz * 4.5); g.addColorStop(0, rgba(FL, .9 * a * ig * fl)); g.addColorStop(.2, rgba(WARM, .4 * a * ig)); g.addColorStop(1, rgba(WARM, 0));
      ctx.fillStyle = g; ctx.fillRect(s[0] - sz * 4.5, s[1] - sz * 5, sz * 9, sz * 9);
      if (hasA('riverlamp')) { const w2 = sz * 2.7; drawA('riverlamp', nk, s[0] - w2 / 2, s[1] - w2 * .62, w2, w2, a * (.55 + .45 * ig)); continue; }
      ctx.fillStyle = rgba(mixC(SIL, [244, 132, 118], .35 + .55 * ig * fl), .9 * a); ctx.beginPath();
      ctx.moveTo(s[0] - sz, s[1] - sz * .15); ctx.lineTo(s[0] - sz * .55, s[1] - sz * .75); ctx.lineTo(s[0] - sz * .25, s[1] - sz * .3); ctx.lineTo(s[0], s[1] - sz * .95); ctx.lineTo(s[0] + sz * .25, s[1] - sz * .3); ctx.lineTo(s[0] + sz * .55, s[1] - sz * .75); ctx.lineTo(s[0] + sz, s[1] - sz * .15); ctx.quadraticCurveTo(s[0], s[1] + sz * .3, s[0] - sz, s[1] - sz * .15); ctx.fill();
      ctx.fillStyle = rgba(FL, a * ig * fl); ctx.beginPath(); ctx.arc(s[0], s[1] - sz * .45, Math.max(.7, sz * .16), 0, TAU); ctx.fill();
    }
    for (const L of LANT_SKY) {
      const d = t - L.t; if (d < 0) continue;
      const ig = ss(0, 1.2, d), p = [L.p[0] + .8 * Math.sin(.25 * d + L.ph), L.p[1] + L.v * d + .2 * d * d * .02, L.p[2] + .6 * d], s = proj(p);
      if (!s || s[2] > 160) continue;
      const sz = FF * .8 / s[2]; if (s[0] < -sz * 6 || s[0] > W + sz * 6 || s[1] < -sz * 6 || s[1] > H + sz * 6) continue;
      const a = vis * ig * clamp(1.2 - s[2] / 160) * clamp((s[2] - 2) / 4), fl = .85 + .15 * Math.sin(7 * t + L.ph);
      const g = ctx.createRadialGradient(s[0], s[1], 0, s[0], s[1], sz * 4); g.addColorStop(0, rgba(FL, .6 * a * fl)); g.addColorStop(.3, rgba(WARM, .25 * a)); g.addColorStop(1, rgba(WARM, 0));
      ctx.fillStyle = g; ctx.fillRect(s[0] - sz * 4, s[1] - sz * 4, sz * 8, sz * 8);
      if (hasA('skylamp')) { const w2 = sz * 1.9; drawA('skylamp', nk, s[0] - w2 / 2, s[1] - w2 * .55, w2, w2, a * (.6 + .4 * fl)); continue; }
      const gg = ctx.createLinearGradient(0, s[1] - sz * .8, 0, s[1] + sz * .6); gg.addColorStop(0, rgba([214, 104, 66], a)); gg.addColorStop(1, rgba(FL, a * fl));
      ctx.fillStyle = gg; ctx.beginPath(); ctx.moveTo(s[0] - sz * .42, s[1] - sz * .7); ctx.quadraticCurveTo(s[0], s[1] - sz * .9, s[0] + sz * .42, s[1] - sz * .7); ctx.lineTo(s[0] + sz * .32, s[1] + sz * .55); ctx.lineTo(s[0] - sz * .32, s[1] + sz * .55); ctx.closePath(); ctx.fill();
    }
    const ba = 0; // 夜里不要海鸥
    if (ba > .01) {
      const m = midR(Math.max(t, 202.957));
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const B of BIRDS) {
        const tb = t - 215.6, c = add(m, [B.o[0] + 1.2 * Math.sin(.4 * tb + B.ph), B.o[1] + .5 * Math.sin(.6 * tb + B.ph), B.o[2] + B.sp * tb * 1.6 - 6]);
        const s = proj(c); if (!s || s[2] < 2) continue;
        const jb = Math.max(0, bs(beatT, t)), bp = jb + clamp((t - beatT[jb]) / ((beatT[jb + 1] || beatT[jb] + .81) - beatT[jb])); // 节拍相位连续，不在拍点跳变
        const fp = TAU * bp + B.ph, glide = ss(.2, .8, .5 + .5 * Math.sin(.35 * t + B.ph)), fl = Math.sin(fp + .3 * Math.sin(fp)) * (1 - .8 * glide);
        const tip = sd => add(c, [sd * .95, .38 * fl - .05, -.18]), el = sd => add(c, [sd * .42, .14 * fl + .08, -.04]);
        const P5 = [tip(-1), el(-1), c, el(1), tip(1)].map(v => proj(v)); if (P5.some(v => !v)) continue;
        if (hasA('bird1')) {
          const w2 = FF * 2.3 / s[2], a1 = .1 + .55 * fl, a2 = .08 + .45 * Math.sin(fp - .9 + .3 * Math.sin(fp - .9)) * (1 - .8 * glide); // 外翼比内翼慢半拍，像真的鞭打
          const roll = .22 * Math.cos(.4 * tb + B.ph) + .05 * Math.sin(.6 * tb + B.ph * 2);
          if (drawBird(nk, s[0], s[1], w2, a1, a2, roll, 7 * fl, .95 * ba * clamp(1.3 - s[2] / 90))) continue;
        }
        ctx.strokeStyle = rgba(SIL, .85 * ba * clamp(1.3 - s[2] / 90)); ctx.lineWidth = clamp(FF * .1 / s[2], 1, 3.6);
        ctx.beginPath(); ctx.moveTo(P5[0][0], P5[0][1]); ctx.quadraticCurveTo(P5[1][0], P5[1][1], P5[2][0], P5[2][1]); ctx.quadraticCurveTo(P5[3][0], P5[3][1], P5[4][0], P5[4][1]); ctx.stroke();
      }
    }
  }
  // 笔迹：取样 → 海面投影 → 倒影
  gather(G_I, HI, NI, tt, st.tl, 0, xf, false, .075);
  gather(G_S, HS, NSN, tt, st.tl, 3.0, xf, true, .09);
  // 只留贴水的镜面倒影；旧的光照投影（在海面上拖出的灰色大圈）已去掉
  drawMirror(G_I, t, inkC, .22 * fade, st.fog, st.tl, false);
  drawMirror(G_S, t, sunC, .24 * fade, st.fog, st.tl, false);
  projectG(G_S, tt, st.tl, st.fog, fade); projectG(G_I, tt, st.tl, st.fog, fade);
  G_S.cut = G_I.cut = G_S.over = G_I.over = null; if (t > 145.3 && t < 213) { ringCuts(G_S, G_I); ringCuts(G_I, G_S); }
  // 教堂的光束
  {
    const a = ss(58.6, 61, t) * (1 - ss(79.5, 81, t)) * Math.min(1, amp('合唱', t) * 2 + .25);
    if (a > .01) for (let i = 0; i < 26; i++) { const u = i / 25, end = [NX - 3 + 6 * u, 0, ZR - 6 - 22 * hash(i + 40)]; const s0 = proj(add(ROSE, [(u - .5) * 2, 0, 0])), s1 = proj(end); if (!s0 || !s1) continue; const sh = .5 + .5 * Math.sin(t * 1.7 + i * 2.1); const g = ctx.createLinearGradient(s0[0], s0[1], s1[0], s1[1]); g.addColorStop(0, rgba(sunC, .16 * a * sh)); g.addColorStop(1, rgba(sunC, 0)); ctx.strokeStyle = g; ctx.lineWidth = 1 + 3 * sh; ctx.beginPath(); ctx.moveTo(s0[0], s0[1]); ctx.lineTo(s1[0], s1[1]); ctx.stroke(); }
  }
  const linesPass = heads => {
  // 黄昏海面上：两条线发出荧光（叠加混合的宽柔光 + 笔尖光点 + 余生段沿线飘起的光粒）
  if (film > .02) {
    const GS = [255, 132, 96], GI = mixC([150, 200, 255], [236, 242, 255], NG);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = .5 * film;
    shadowGroup(rgba(GS, 1), 16 * scale * dpr, () => drawCore(G_S, GS, .11, 5));
    shadowGroup(rgba(GI, 1), 16 * scale * dpr, () => drawCore(G_I, GI, .1, 4.5));
    ctx.globalAlpha = .55 * film; drawCore(G_S, mixC(GS, LIGHT, .5), .04, 2.2); drawCore(G_I, mixC(GI, LIGHT, .5), .035, 2);
    // 两枚交扣的素圈：缠绕的线圈淡去后，它们亮起来
    const rg = film * ss(176, 180, t) * wedEnd(t) * (.85 + .15 * drums(t));
    if (rg > .01) {
      CORE_TAU = true;
      ctx.globalAlpha = .75 * rg; shadowGroup(rgba(GS, 1), 22 * scale * dpr, () => drawCore(G_S, GS, .16, 6)); shadowGroup(rgba(GI, 1), 22 * scale * dpr, () => drawCore(G_I, GI, .16, 6));
      ctx.globalAlpha = .8 * rg; drawCore(G_S, mixC(GS, LIGHT, .7), .05, 2.6); drawCore(G_I, mixC(GI, LIGHT, .7), .05, 2.6);
      CORE_TAU = null;
    }
    ctx.globalAlpha = film;
    if (heads && !(tt > 201.5 && tt < 202.85)) for (const [A, c] of [[HS, GS], [HI, GI]]) {
      let h = at3(A, tt); if (xf) { const k1 = wedW(tt); h = lv(h, xf(h), k1); }
      const q = proj(h); if (q) { const r = clamp(.9 * FF / q[2], 10, 46), g = ctx.createRadialGradient(q[0], q[1], 0, q[0], q[1], r); g.addColorStop(0, rgba(mixC(c, LIGHT, .7), .9)); g.addColorStop(.25, rgba(c, .45)); g.addColorStop(1, rgba(c, 0)); ctx.fillStyle = g; ctx.fillRect(q[0] - r, q[1] - r, 2 * r, 2 * r); }
    }
    const fa = film * ss(203, 206, t);
    if (heads && fa > .01) for (const [A, c, sd] of [[HS, GS, 1], [HI, GI, 2]]) for (let k = 0; k < 70; k++) {
      const tau = Math.floor(tt * 12) / 12 - k / 12, age = tt - tau, h = hash(Math.round(tau * 12) * 7.3 + sd); if (h < .35) continue;
      const p0 = at3(A, tau), q = proj([p0[0] + .5 * Math.sin(age * 1.3 + h * 20), p0[1] + age * (.12 + .2 * h), p0[2] + .5 * Math.cos(age * 1.1 + h * 30)]); if (!q) continue;
      const a = fa * (1 - age / 6) * ss(0, .3, age) * (.5 + .5 * Math.sin(t * 6 + h * 40)); if (a < .02) continue;
      const r = clamp(.06 * FF / q[2], 1, 3.2); ctx.fillStyle = rgba(mixC(c, LIGHT, .5), a); ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  // 主笔迹：先画两条芯线（只在笔尖附近可见），再把两条绸带按远近一起画
  shadowGroup(rgba(sunC, .5 + .4 * nk), (6 + 10 * nk) * scale * dpr, () => drawCore(G_S, sunC, .024, 1.6));
  shadowGroup(rgba(mixC(INKN, INKW, NG), .6 * nk), nk > .05 ? 10 * nk * scale * dpr : 0, () => drawCore(G_I, inkC, .022, 1.1));
  if (RPASS !== 'behind') {
  pushRibbon(G_S, ribbonPal(...[0, 1, 2].map(i => mixC(PAL_SUN[i], PAL_SUNN[i], nk))));
  pushRibbon(G_I, ribbonPal(...[0, 1, 2].map(i => mixC(mixC(PAL_INK[i], PAL_INKN[i], nk), PAL_WHITE[i], NG))));
  flushRibbons();
  }
  };
  // 高潮绕圈：两颗流星绕着对方的圈转，不留线。转到圈后面的那一截先画、被圈压住；转到前面的再画在圈上
  const drawMet = front => {
    const MET = ss(150.05, 150.4, t) * (1 - ss(172.6, 173.1, t)); if (MET < .01) return;
    ctx.save(); ctx.lineCap = 'round';
    for (const [A, core, glow, sd] of [[HI, [236, 244, 255], [130, 172, 250], 1], [HS, [255, 238, 222], [252, 140, 110], 2]]) {
      const NT = 40, TL = .62, pts = [], bk = [];
      for (let j = 0; j <= NT; j++) {
        const tau = tt - TL * (j / NT) ** 1.2, ww = xf ? wedW(tau) : 0, X = v => ww > 0 ? lv(v, xf(v), ww) : v, u = windU(tau);
        const q = proj(X(at3(A, tau))), rc = proj(X(A === HI ? ringB(u) : ringA(-u)));
        pts.push(q); bk.push(q && rc ? q[2] > rc[2] : false);
      }
      if (!pts[0]) continue;
      const hw = clamp(.08 * FF / pts[0][2], 3, 8), K = scale * dpr;
      const seg = (j, col, a, w) => { const p0 = pts[j], p1 = pts[j + 1]; if (!p0 || !p1 || bk[j] === !!front || a < .01) return; ctx.strokeStyle = rgba(col, a); ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke(); };
      // 光晕沿着流星拉长：尾巴按粗细分成几段，每段一笔画完再模糊，头部不会叠成一团；中间最浓，所以不像描边
      const mid = mixC(glow, core, .2), runs = (bins, f) => {
        for (let b = 0; b < bins; b++) {
          const j0 = Math.floor(NT * b / bins), j1 = Math.floor(NT * (b + 1) / bins), u = (b + .5) / bins;
          ctx.beginPath(); let st = 0;
          for (let j = j0; j <= Math.min(NT, j1); j++) { const q = pts[j]; if (!q || bk[Math.min(j, NT - 1)] === !!front) { st = 0; continue; } if (!st) { ctx.moveTo(q[0], q[1]); st = 1; } else ctx.lineTo(q[0], q[1]); }
          f(u); ctx.stroke();
        }
      };
      ctx.lineJoin = 'round';
      const sat = A === HI ? [80, 132, 255] : [255, 96, 70];
      shadowGroup(rgba(sat, .9), hw * 3.4 * K, () => { for (let pass = 0; pass < 2; pass++) runs(8, u => { ctx.strokeStyle = rgba(mixC(sat, glow, .5), .7 * MET * (1 - u) ** 1.2); ctx.lineWidth = Math.max(.5, hw * .75 * (1 - u)); }); });
      shadowGroup(rgba(glow, 1), hw * 1.1 * K, () => runs(8, u => { ctx.strokeStyle = rgba(mid, .95 * MET * (1 - u) ** 1.2); ctx.lineWidth = Math.max(.4, hw * .38 * (1 - u)); }));
      // 碎光：一粒粒自己发光，同样只用模糊出晕
      shadowGroup(rgba(glow, .8), hw * 1.2 * K, () => {
      for (let j = 0; j < 30; j++) {
        const tk = Math.floor(tt * 30) / 30 - j / 30, h = hash(Math.round(tk * 30) * 3.7 + sd); if (h < .4) continue;
        const age = tt - tk, jj = Math.min(NT, Math.round(NT * Math.min(1, age / TL) ** (1 / 1.2))), q = pts[jj]; if (!q || bk[jj] === !!front) continue;
        const dx = (hash(h * 17) - .5) * 24 * age, dy = (hash(h * 29) - .3) * 20 * age + 10 * age * age, a = MET * (1 - age / 1) * (.4 + .6 * h) * (.65 + .35 * Math.sin(t * 19 + h * 40));
        if (a > .03) { ctx.fillStyle = rgba(mixC(glow, core, .3), a); ctx.beginPath(); ctx.arc(q[0] + dx, q[1] + dy, Math.max(.5, hw * .17), 0, TAU); ctx.fill(); }
      }
      // 头：一小颗亮芯
      if (bk[0] !== !!front) { const q = pts[0]; ctx.fillStyle = rgba(mixC(glow, core, .35), MET); ctx.beginPath(); ctx.arc(q[0], q[1], hw * .24, 0, TAU); ctx.fill(); }
      });
    }
    ctx.restore();
  };
  // 戒指交扣的遮挡：先画被压住的那几截，把压在上面那一截底下的光擦干净，再画其余——前面那枚真的盖住后面那枚
  const ringSplit = fn => {
    if (!G_S.cut && !G_I.cut) return fn(true);
    RPASS = 'behind'; fn(false);
    if (GLX && film > .98) {
      ctx.save(); ctx.globalCompositeOperation = 'destination-out'; ctx.lineCap = 'round'; ctx.strokeStyle = '#000';
      for (const G of [G_S, G_I]) if (G.over) for (let i = 1; i < G.n; i++) {
        if (!G.over[i] || !G.over[i - 1] || !G.ok[i] || !G.ok[i - 1]) continue; const o = i * 3, p = o - 3;
        ctx.lineWidth = clamp(.085 * FF / G.C[o + 2], 2.5, 7); ctx.beginPath(); ctx.moveTo(G.C[p], G.C[p + 1]); ctx.lineTo(G.C[o], G.C[o + 1]); ctx.stroke();
      }
      ctx.restore();
    }
    RPASS = 'front'; fn(true); RPASS = null;
  };
  // 浑天仪罩住戒指：后半球的线 → 戒指（戒带、钻石、落进来的花瓣）→ 前半球的线
  const LZ = (t > 176 && t < 213) ? proj(xf ? xf(WC) : WC) : null;
  if (LZ) {
    LAYER = { z: LZ[2], m: 'back' }; linesPass(false);
    LAYER.m = 'mid'; ringSplit(() => linesPass(false)); LAYER = null;
    drawDiamond(t, xf, nk, film);
    if (t > BURST0 - .1) drawPetals(t, xf, nk);
    LAYER = { z: LZ[2], m: 'front' }; linesPass(true); LAYER = null;
  } else { drawMet(0); ringSplit(h => linesPass(h)); if (t > 173 && t < 179) drawDiamond(t, xf, nk, film); }
  // 浑天仪化成的那颗星：缩成一点之后留在天上，一直亮到最后
  if (t > 209.6 && GLX) {
    const c = xf ? proj(xf(WC)) : projDir(STAR_D), born = ss(210, 211.6, t);
    if (c && born > .01) {
      let pul = 0; for (let j = bs(barT, t); j >= 0 && t - barT[j] < 2; j--) pul += Math.exp(-(t - barT[j]) / .4);
      const r = (16 + 22 * Math.exp(-Math.max(0, t - 212.2) / .6) + 6 * pul) * (.95 + .05 * Math.sin(5.3 * t)), a = born;
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
      const g = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], r * 1.2); g.addColorStop(0, rgba([255, 255, 255], .95 * a)); g.addColorStop(.12, rgba([236, 240, 255], .5 * a)); g.addColorStop(1, rgba([180, 200, 255], 0));
      ctx.fillStyle = g; ctx.fillRect(c[0] - r * 1.2, c[1] - r * 1.2, r * 2.4, r * 2.4);
      ctx.shadowColor = '#fff'; ctx.shadowBlur = 8 * scale * dpr;
      for (const [L, w, al] of [[r * 1.6, 1.4, .9], [r * .55, .9, .6]]) {
        ctx.strokeStyle = rgba([250, 252, 255], al * a); ctx.lineWidth = w; ctx.beginPath();
        if (L > r) { ctx.moveTo(c[0] - L * .8, c[1]); ctx.lineTo(c[0] + L * .8, c[1]); ctx.moveTo(c[0], c[1] - L); ctx.lineTo(c[0], c[1] + L); }
        else { ctx.moveTo(c[0] - L, c[1] - L); ctx.lineTo(c[0] + L, c[1] + L); ctx.moveTo(c[0] + L, c[1] - L); ctx.lineTo(c[0] - L, c[1] + L); }
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  // 线上长出的小玫瑰：贴图，始终朝向镜头；先是花苞，一秒多开成盛开的样子
  if (t > 151.3 && t < 207) {
    if (!ROSE_SPR?.asset && hasA('roseopen') && hasA('irisopen')) ROSE_SPR = { asset: 1, p: [AIMG('rosebud'), AIMG('roseopen')], n: [AIMG('rosebud', 'night'), AIMG('roseopen', 'night')], ip: [AIMG('irisbud'), AIMG('irisopen')], in: [AIMG('irisbud', 'night'), AIMG('irisopen', 'night')] };
    if (!ROSE_SPR) ROSE_SPR = { p: [mkRoseSprite(PAL_SUN, 0), mkRoseSprite(PAL_SUN, 1)], n: [mkRoseSprite(PAL_SUNN, 0), mkRoseSprite(PAL_SUNN, 1)],
      ip: [mkIrisSprite(PAL_IRIS, 0), mkIrisSprite(PAL_IRIS, 1)], in: [mkIrisSprite(PAL_IRISN, 0), mkIrisSprite(PAL_IRISN, 1)] };
    const fk = flyK(t), list = [];
    for (const V of VINE.concat(VINE_I)) {
      const age = t - V.t; if (age < .05 || t > V.tb + .3) continue;
      const wk = wedW(V.t), a = (1 - ss(.65, 1, fk) * wk) * (1 - ss(V.tb, V.tb + .25, t)); if (a < .02) continue;
      let q = V.p; if (xf && wk > 0) q = lv(q, xf(q), wk);
      const sp = proj(q); if (!sp) continue;
      // 先是小花苞，到下一拍「啪」地开：带一点回弹
      const d = t - V.open, pop = d < 0 ? .3 * ss(0, .6, age) : Math.min(1.12, .3 + .82 * EO(clamp(d / .35))) - .12 * ss(.35, .7, d);
      list.push([sp, V, clamp(pop, 0, 1.12), a, d >= 0 ? 1 : 0, 1 + .5 * ss(V.tb - .15, V.tb, t)]);
    }
    list.sort((x, y) => y[0][2] - x[0][2]);
    for (const [sp, V, g, a, opened, swell] of list) {
      const sz = clamp(FF * V.s * 1.5 / sp[2], 5, 70) * g * swell * (1 + .06 * drums(t)), ob = opened ? ss(0, .5, g - .3) : 0;
      ctx.save(); ctx.translate(sp[0], sp[1]); ctx.rotate((V.ph - PI) * .25);
      for (const [set, w] of V.kind ? [[ROSE_SPR.ip, 1 - nk], [ROSE_SPR.in, nk]] : [[ROSE_SPR.p, 1 - nk], [ROSE_SPR.n, nk]]) {
        if (w < .01) continue;
        if (ob < 1) { ctx.globalAlpha = a * w * (1 - ob); ctx.drawImage(set[0], -sz / 2, -sz / 2, sz, sz); }
        if (ob > 0) { ctx.globalAlpha = a * w * ob; ctx.drawImage(set[1], -sz / 2, -sz / 2, sz, sz); }
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
  if (t > BURST0 - .1 && t < 207 && !LZ) drawPetals(t, xf, nk);
  drawBeads(G_I, BEADS_I, tt, inkC, goldC); drawBeads(G_S, BEADS_S, tt, sunC, goldC);
  if (tt < 119.8 || tt > 126.5) { drawPulses(G_I, tt, goldC); drawPulses(G_S, tt, mixC(sunC, LIGHT, .5)); } // 横光到红毯显形这段不放线上的流光
  // ===== 分段加料 =====
  // 太阳花：升调副歌里每个鼓点，橙线笔尖处开出一片花瓣，尖朝外；出段时一片片飘落进海里
  if (t > 84.3 && t < 116 && SUNF.length) {
    const img0 = hasA('sunpetal0');
    for (const big of [0, 1]) for (const q of SUNF) {
      if (!q.small !== !!big) continue; const tk = q.t; if (t < tk) continue;
      const k = q.id, d = t - tk, base = q.base, rad = Math.atan2(base[1] - SH[1], base[0] - SH[0]) + q.tilt, dir = [Math.cos(rad), Math.sin(rad), 0];
      const op = big ? Math.min(1.1, EO(clamp(d / .25)) * 1.1) - .1 * ss(.25, .5, d) : EO(clamp(d / .35)), Lw = q.L * op;
      let b = base, e = add(base, mul(dir, Lw)), a = 1;
      if (t > q.tf) { const u = t - q.tf, fall = [1.2 * Math.sin(u * 1.3 + k), -Math.min(base[1], 2.4 * u * u + .8 * u), .6 * Math.cos(u * .9 + k)], spin = u * (1.6 + hash(k) * 2); b = add(base, fall); const dd = rotY(rotX(dir, spin), spin * .5); e = add(b, mul(dd, Lw)); a = 1 - ss(2.2, 3.2, u); }
      const sb = proj(b), se = proj(e); if (!sb || !se || a < .02) continue;
      const len = Math.hypot(se[0] - sb[0], se[1] - sb[1]); if (len < 1.2) continue;
      ctx.save(); ctx.translate(sb[0], sb[1]); ctx.rotate(Math.atan2(se[1] - sb[1], se[0] - sb[0]));
      if (!(img0 && drawA('sunpetal' + (k % 4), nk, -len * .06, -len * q.w / 2, len * 1.06, len * q.w, a * (big ? .85 + .15 * Math.exp(-d / .3) : .9))))
        { ctx.fillStyle = rgba(sunC, .85 * a); ctx.beginPath(); ctx.ellipse(len / 2, 0, len / 2, len * .16, 0, 0, TAU); ctx.fill(); }
      ctx.restore();
    }
  }
  // 日晕针脚：太阳外圈一圈缓缓转动的虚线
  {
    const a = so.o * (ss(3, 6, t) * (1 - ss(33.5, 35.5, t)) + ss(249, 252, t) * (1 - ss(272, 274, t)) * (1 - film));
    const sc2 = proj(so.c);
    if (a > .02 && sc2) {
      const R = FF * so.r / sc2[2];
      ctx.save(); { const hy = horizonY(so.c); if (hy !== null) { ctx.beginPath(); ctx.rect(-W, -H, 3 * W, H + hy); ctx.clip(); } } ctx.setLineDash([R * .07, R * .09]); ctx.lineDashOffset = -t * R * .12; ctx.strokeStyle = rgba(sunC, .55 * a); ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.arc(sc2[0], sc2[1], R * 1.13, 0, TAU); ctx.stroke();
      ctx.setLineDash([R * .02, R * .16]); ctx.lineDashOffset = t * R * .07; ctx.strokeStyle = rgba(inkC, .35 * a);
      ctx.beginPath(); ctx.arc(sc2[0], sc2[1], R * 1.24, 0, TAU); ctx.stroke(); ctx.restore();
    }
  }
  // 粒子：花瓣、火星、礼花、日珥、落进海里的光
  {
    const i1 = bs(PARTt, t);
    for (let i = i1; i >= 0; i--) {
      const q = PART[i], d = t - q.t; if (d > 7) break; if (d > q.life) continue;
      const pos = d2 => { const k = (1 - Math.exp(-q.drag * d2)) / q.drag; return [q.p[0] + q.v[0] * k + .4 * Math.sin(d2 * 2.1 + q.s * 9) * q.sw, Math.max(0, q.p[1] + q.v[1] * k - .5 * q.g * d2 * d2), q.p[2] + q.v[2] * k + .4 * Math.cos(d2 * 1.7 + q.s * 5) * q.sw]; };
      const fa = Math.min(1, d * 10) * (1 - ss(q.life * .6, q.life, d));
      const colr = q.c === 0 ? sunC : q.c === 1 ? goldC : q.c === 2 ? mixC(sunC, LIGHT, .45) : q.c === 3 ? mixC(goldC, LIGHT, .5) : inkC;
      if (q.k === 0) { // 花瓣：翻转的小椭圆
        const s = proj(pos(d)); if (!s) continue;
        const r = Math.min(9, .16 * FF / s[2]), rot = d * 3 + q.s * 20, flip = Math.abs(Math.sin(d * 4 + q.s * 7));
        ctx.save(); ctx.translate(s[0], s[1]); ctx.rotate(rot); ctx.fillStyle = rgba(colr, .85 * fa); ctx.beginPath(); ctx.ellipse(0, 0, r, r * (.25 + .4 * flip), 0, 0, TAU); ctx.fill(); ctx.restore();
      } else { // 火星/礼花：带一小段拖尾，末尾闪烁
        const a = proj(pos(Math.max(0, d - q.tr))), b = proj(pos(d)); if (!a || !b) continue;
        const tw = q.k === 2 && d > q.life * .5 ? .5 + .5 * Math.sin(t * 40 + q.s * 99) : 1;
        const g = ctx.createLinearGradient(a[0], a[1], b[0], b[1]); g.addColorStop(0, rgba(colr, 0)); g.addColorStop(1, rgba(colr, .95 * fa * tw));
        ctx.strokeStyle = g; ctx.lineWidth = Math.max(.7, Math.min(3, .04 * FF / b[2])); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
        if (q.k === 2) { ctx.fillStyle = rgba(LIGHT, .8 * fa * tw); ctx.beginPath(); ctx.arc(b[0], b[1], Math.max(.9, Math.min(3, .05 * FF / b[2])), 0, TAU); ctx.fill(); }
      }
    }
  }
  // 教堂：透视地砖、柱上凹槽、玫瑰窗随钟声一格格填上彩色玻璃
  {
    const ca = ss(58.4, 60, t) * (1 - ss(80.5, 83, t));
    if (ca > .01) {
      const zEnd = archZ(t) + 1, z0 = ZN - 1;
      for (let k = -4; k <= 4; k++) poly3([[NX + k * .8, 0, z0], [NX + k * .8, 0, zEnd]], inkC, .16 * ca, .015);
      for (let z = z0; z < zEnd; z += 1.6) poly3([[NX - 3.2, 0, z], [NX + 3.2, 0, z]], inkC, .14 * ca, .015);
      for (const A of ARCHES) {
        const da = ss(A.t1 - .2, A.t1 + .6, t) * ca; if (da < .01) continue;
        for (const sx of [-1, 1]) for (const dx of [-.2, .2]) { const x = NX + sx * ARCH_A + dx; poly3([[x, 0, A.z], [x, ARCH_HP - .1, A.z]], inkC, .3 * da, .015); }
      }
      const b0 = bellT.find(b => b > 58 && b < 81), fills = b0 !== undefined && t >= b0 ? [0, 1, 2, 3, 4, 5, 6, 7].map(() => b0) : []; // 第一下钟声整扇窗一起亮
      const PAL = [[186, 66, 46], [206, 146, 70], [164, 84, 80], [214, 112, 66], [176, 126, 86], [196, 92, 58], [150, 104, 96], [222, 168, 96]];
      fills.forEach((tb, j) => {
        const lobe = j, pts = [];
        for (let m = 0; m <= 16; m++) { const th = lobe * PI / 4 - PI / 8 + m / 16 * PI / 4, r = 2.4 * (.28 + .72 * Math.abs(Math.cos(4 * th))); pts.push(proj([ROSE[0] + r * Math.cos(th + PI / 2), ROSE[1] + r * Math.sin(th + PI / 2), ROSE[2]])); }
        const c0 = proj(ROSE); if (!c0 || pts.some(p => !p)) return;
        const fl = Math.exp(-(t - tb) / .5);
        ctx.beginPath(); ctx.moveTo(c0[0], c0[1]); pts.forEach(p => ctx.lineTo(p[0], p[1])); ctx.closePath();
        const RW = AIMG('rosewindow');
        if (RW) { const R = FF * 2.4 / c0[2] / .78; ctx.save(); ctx.clip(); ctx.globalAlpha = (.85 + .15 * fl) * ca; ctx.drawImage(RW, c0[0] - R, c0[1] - R, 2 * R, 2 * R); ctx.globalAlpha = 1; ctx.fillStyle = rgba(LIGHT, .35 * fl * ca); ctx.fill(); ctx.restore(); }
        else { ctx.fillStyle = rgba(mixC(PAL[j % 8], LIGHT, .45 * fl), (.38 + .35 * fl) * ca); ctx.fill(); }
      });
    }
  }
  // 双向奔赴：两条线各执一边，中间铺开一条红毯——丝绒的深红，边上压暗、中间起绒光；顺着走向用细纤维一缕缕画，不再一块块拼
  // 每一拍一道光泽从笔尖扫回去；心跳同步时两边亮起金边；两线开始盘旋就从中间收拢回两条线
  if (t > 120 && t < 133.9) {
    // 整条毯子先画在一张单独的图层上，毯尾一段渐隐再贴回来：不管窗口多高，画面里都看不到毯子的断口
    if (!CARPET || CARPET.width !== cv.width || CARPET.height !== cv.height) CARPET = mkCanvas(cv.width, cv.height);
    const lc = CARPET.getContext('2d'); lc.setTransform(1, 0, 0, 1, 0, 0); lc.clearRect(0, 0, CARPET.width, CARPET.height); lc.setTransform(ctx.getTransform());
    let SL = []; const LB = ss(120, 120.45, t) * (1 - ss(124.9, 126.1, t));
    (ctx => {
    // 2:00 先是一道横光架在两条线中间跟着走，留下一条光带；2.8 秒里光慢慢褪下去、红毯慢慢显出来
    const RG = 1, M = E(P(t, 123.1, 125.9)); // 横光先单独走 3 秒，等毯尾出了画面再显出毯子（直接从透明渐显成红毯，不经过白色光膜）
    const T0 = 120, T1 = Math.min(t, 132.5), close = ss(132.3, 133.8, t), K = 16, CH = 3, S = [];
    const beats = []; for (let j = bs(beatT, t); j >= 0 && beatT[j] > T0 - .1; j--) if (beatT[j] < 132.6 && t - beatT[j] < 2.5) beats.push(beatT[j]);
    for (let tau = T0; ; tau = Math.min(T1, tau + 1 / 30)) {
      const sm = (H, d = 0) => { let o = [0, 0, 0], ws = 0; for (let k = -6; k <= 6; k++) { const w = Math.exp(-k * k / 12); o = add(o, mul(atC(H, clamp(tau + d + k * .07, T0, t)), w)); ws += w; } return mul(o, 1 / ws); }; // 毯边走两条线的平滑轨迹，线跳的时候毯子不跟着跳
      const a = sm(HIc), b = sm(HSc), A = proj(lv(a, b, .04)), B = proj(lv(b, a, .04));
      let f = 1; if (A && B) { const m = lv(a, b, .5), tg = sub(lv(sm(HIc, .12), sm(HSc, .12), .5), m), n = nrm(cross(sub(b, a), tg)); f = lerp(.58, 1, ss(-.25, .25, -dot(n, nrm(sub(CAM.p, m))))); }
      let sh = 0; for (const bb of beats) { const c = t - (t - bb) * 7; sh += Math.exp(-(((tau - c) / .35) ** 2)) * Math.exp(-(t - bb) / .9); }
      S.push(A && B ? { A, B, a3: a, b3: b, tau, gw: RG, f, sh: Math.min(1, sh), sync: 1 } : null); // 一出来就是整幅、带金边
      if (tau >= T1) break;
    }
    const fm = (f, sd) => close > 0 ? (sd ? f * (1 - close) : 1 - (1 - f) * (1 - close)) : f;
    const PT = (q, f, sd = f < .5) => { const g = lerp(.5, fm(f, sd), q.gw); return [lerp(q.A[0], q.B[0], g), lerp(q.A[1], q.B[1], g)]; };
    const SHD = [70, 6, 16], BASE = [158, 16, 30], LITE = [205, 46, 54];
    SL = S.filter(Boolean); const Q0 = SL; if (Q0.length > 1) {
    // 投影之后的两条边再顺一遍，去掉近处一节节的锯齿
    const Q = Q0.map((q, i) => { const o = { ...q, A: [0, 0, q.A[2]], B: [0, 0, q.B[2]] }; let ws = 0; for (let k = -3; k <= 3; k++) { const r = Q0[i + k]; if (!r) continue; const w = 4 - Math.abs(k); ws += w; for (const e of ['A', 'B']) { o[e][0] += r[e][0] * w; o[e][1] += r[e][1] * w; } } for (const e of ['A', 'B']) { o[e][0] /= ws; o[e][1] /= ws; } return o; });
    // 一整条一笔铺下来：宽度方向分成很多条细绒，每条从头到尾是一个面，没有横向接缝
    const band = (f0, f1, i0 = 0, i1 = Q.length - 1) => { const sd = f0 + f1 < 1; ctx.beginPath(); let p = PT(Q[i0], f0, sd); ctx.moveTo(p[0], p[1]); for (let i = i0 + 1; i <= i1; i++) { p = PT(Q[i], f0, sd); ctx.lineTo(p[0], p[1]); } for (let i = i1; i >= i0; i--) { p = PT(Q[i], f1, sd); ctx.lineTo(p[0], p[1]); } ctx.closePath(); };
    const split = close > 0 ? [[0, .5], [.5, 1]] : [[0, 1]];
    ctx.save(); ctx.lineJoin = 'round';
    const K = 22;
    for (let k = 0; k < K; k++) {
      const f0 = k / K, f1 = (k + 1) / K, f = (f0 + f1) / 2, e = Math.abs(f - .5) * 2, nap = 1 + .06 * (hash(k * 3.7) - .5);
      let c = e > .7 ? mixC(BASE, SHD, ss(.7, 1, e)) : mixC(LITE, BASE, ss(0, .7, e)); c = c.map(v => clamp(v * nap, 0, 255));
      ctx.fillStyle = ctx.strokeStyle = rgba(c, 1); ctx.lineWidth = .8; band(f0, f1); ctx.fill(); ctx.stroke();
    }
    // 翻到背面的那几段压暗
    ctx.fillStyle = rgba([36, 0, 8], .42);
    for (let i = 0; i < Q.length; i++) { if (Q[i].f > .8) continue; let j = i; while (j + 1 < Q.length && Q[j + 1].f <= .8) j++; if (j > i) { for (const [s0, s1] of split) { band(s0, s1, Math.max(0, i - 1), Math.min(Q.length - 1, j + 1)); ctx.fill(); } } i = j; }
    // 每一拍一道绒光顺着毯子扫回去
    for (const bb of beats) {
      const a0 = Math.exp(-(t - bb) / .9); if (a0 < .03) continue;
      const c = t - (t - bb) * 7, ia = Q.findIndex(q => q.tau > c - .7), ib = Q.findIndex(q => q.tau > c + .7);
      const i0 = Math.max(0, ia < 0 ? Q.length - 1 : ia), i1 = ib < 0 ? Q.length - 1 : ib; if (i1 - i0 < 2) continue;
      const pa = PT(Q[i0], .5), pb = PT(Q[i1], .5), g = ctx.createLinearGradient(pa[0], pa[1], pb[0], pb[1]);
      g.addColorStop(0, rgba([255, 170, 150], 0)); g.addColorStop(.5, rgba([255, 170, 150], .38 * a0)); g.addColorStop(1, rgba([255, 170, 150], 0));
      ctx.fillStyle = g; for (const [s0, s1] of split) { band(s0 + (s1 - s0) * .15, s1 - (s1 - s0) * .15, i0, i1); ctx.fill(); }
    }
    // 金边：心跳同步之后两侧亮起
    const gi = Q.findIndex(q => q.sync > .02);
    if (gi >= 0 && close < 1) for (const f of [.07, .93]) {
      const L = Q.slice(gi).map(q => PT(q, f)), last = Q[Q.length - 1];
      ctx.strokeStyle = rgba(goldC, .9 * last.sync * (1 - close)); ctx.lineWidth = Math.max(1, Math.hypot(last.B[0] - last.A[0], last.B[1] - last.A[1]) * .025);
      ctx.beginPath(); ctx.moveTo(L[0][0], L[0][1]); for (const p of L) ctx.lineTo(p[0], p[1]); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    }
    })(lc);
    const mid = tau => lv(atC(HIc, tau), atC(HSc, tau), .5), p0 = proj(mid(120.02)), p1 = proj(mid(121.5));
    if (p0 && p1) { lc.save(); lc.globalCompositeOperation = 'destination-out'; const g = lc.createLinearGradient(p0[0], p0[1], p1[0], p1[1]); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); lc.fillStyle = g; lc.fillRect(-1e5, -1e5, 2e5, 2e5); lc.restore(); }
    const MA = ss(123.1, 125.9, t); // 整张毯子一起淡入，避免一条条半透明的接缝
    if (MA > .002) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = MA; ctx.drawImage(CARPET, 0, 0); ctx.restore(); }
    // 横光：架在两支笔之间，跟着往前走（画在主画布上，叠加发光）
    const sl = SL[SL.length - 1];
    if (LB > .01 && sl) {
      const pA = proj(lv(sl.a3, sl.b3, .02)), pB = proj(lv(sl.b3, sl.a3, .02));
      if (pA && pB) {
        const w = clamp(.09 * FF / ((pA[2] + pB[2]) / 2), 2, 10);
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
        ctx.shadowColor = rgba(goldC, LB); ctx.shadowBlur = 22 * scale * dpr;
        for (const [lw, c, al] of [[w * 3.2, goldC, .28], [w * 1.4, [255, 226, 170], .6], [w * .5, [255, 250, 236], .95]]) {
          ctx.strokeStyle = rgba(c, al * LB); ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(pA[0], pA[1]); ctx.lineTo(pB[0], pB[1]); ctx.stroke();
        }
        ctx.restore();
      }
    }
    }
  // 空中光环
  {
    const i1 = bs(RINGt, t);
    for (let i = i1; i >= 0; i--) {
      const r = RINGS[i], d = t - r.t; if (d > 10) break; if (d > r.dur) continue;
      const kk = EO(clamp(d / r.dur)), colr = r.col === 'g' ? goldC : sunC;
      let pts = ring3(r.c, r.e1, r.e2, lerp(r.R0, r.R, kk), 96); if (xf && r.c === WC) pts = pts.map(xf);
      poly3(pts, colr, r.o * (1 - kk) ** 1.5, (r.w || 1) * .03);
    }
  }
  // 浑天仪：已经画完的经线泛起金光
  if (t > 179.6 && t < 212.5) {
    const a = 1 - ss(210.4, 212, t);
    const X = xf || (p => p);
    // 只描前半球：后半球的金线会盖住里面的戒指
    const front = (pts, al, w, c = goldC) => { let run = []; for (const v of pts.map(X)) { const q = LZ && proj(v); if (!LZ || (q && q[2] < LZ[2])) run.push(v); else { if (run.length > 1) poly3(run, c, al, w, 1); run = []; } } if (run.length > 1) poly3(run, c, al, w, 1); };
    const TICK = mixC(goldC, [255, 250, 235], .6);
    shadowGroup(rgba(goldC, .9 * a), 16 * scale * dpr, () => {
    ARM.forEach((r, j) => {
      const done = P(t, r.done - .2, r.done + .8); if (done <= 0) return;
      const al = (r.main ? .55 : .4) * a * done * (.7 + .3 * Math.exp(-(t - r.done) / 1.5)), S = v => armSpin(j, t, v);
      const pts = []; for (let i = 0; i <= 96; i++) pts.push(S(armPt(j, i / 96 * TAU)));
      front(pts, al, r.main ? .04 : .03);
      // 外层三环刻上刻度：每 15° 一短刻，每 90° 一长刻
      if (r.main) for (let i = 0; i < 24; i++) { const th = i / 24 * TAU, p = armPt(j, th), L = i % 6 ? .32 : .7; front([p, add(WC, mul(sub(p, WC), 1 + L / r.R))], Math.min(1, al * 1.6), .045, TICK); }
    });
    // 极轴：外赤道环画完后穿过球心
    const pa = P(t, AXIS.done - .1, AXIS.done + .9);
    if (pa > 0) { const L = SPH * 1.12 * E(pa), e0 = add(WC, mul(POLE, -L)), e1 = add(WC, mul(POLE, L)), pts = []; for (let i = 0; i <= 24; i++) pts.push(lv(e0, e1, i / 24)); front(pts, .7 * a * pa, .04, TICK); }
    });
  }
  drawLyricFX(t, st, nk, film, inkC, sunC, goldC, silvC, xf);
  drawMet(1);
  const MET = ss(150.05, 150.4, t) * (1 - ss(172.6, 173.1, t));
  // 笔尖：像穿线的针
  for (const [A, colr, st0t] of [[HI, inkC, 0], [HS, sunC, 3.0]]) {
    if (t < st0t + .2 || t > 276.5) continue;
    if (MET > .5) continue;
    let h = at3(A, tt), h0 = at3(A, tt - .06); if (xf) { const k1 = wedW(tt); h = lv(h, xf(h), k1); h0 = lv(h0, xf(h0), k1); }
    const dir = sub(h, h0), dl = len(dir); if (dl < 1e-4) continue;
    const tip = add(h, mul(dir, .5 / dl)), a = proj(h), b = proj(tip); if (!a || !b) continue;
    const hk = A === HS && tt < 35.1 ? horizonK(h) : 1; if (hk < .02) continue; ctx.globalAlpha = hk; // 开头绕日：笔尖沉到海平线以下也看不见
    const g = ctx.createLinearGradient(a[0], a[1], b[0], b[1]); g.addColorStop(0, rgba([150, 150, 156], .9)); g.addColorStop(1, rgba([200, 200, 206], .1));
    ctx.strokeStyle = g; ctx.lineWidth = Math.max(.8, Math.min(3, .028 * FF / a[2])); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    ctx.fillStyle = rgba(colr, .95); ctx.beginPath(); ctx.arc(a[0], a[1], Math.max(1.2, Math.min(4, .03 * FF / a[2])), 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
  }
  // 终章：两颗光点走远之后在天上合成一颗星
  if (t > 272.5) {
    const q = proj(endC(t)), sk = ss(272.6, 273.8, t);
    if (q && sk > .01) {
      const tw = 1 + .12 * Math.sin(t * 7), r = 26 * (.4 + .6 * sk) * tw;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(q[0], q[1], 0, q[0], q[1], r * .7); g.addColorStop(0, rgba([255, 250, 240], .95 * sk)); g.addColorStop(.2, rgba([255, 214, 190], .45 * sk)); g.addColorStop(1, rgba([255, 200, 180], 0));
      ctx.fillStyle = g; ctx.fillRect(q[0] - r, q[1] - r, 2 * r, 2 * r);
      ctx.strokeStyle = rgba([255, 246, 236], .9 * sk); ctx.shadowColor = '#fff'; ctx.shadowBlur = 8 * scale * dpr; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(q[0] - r, q[1]); ctx.lineTo(q[0] + r, q[1]); ctx.moveTo(q[0], q[1] - r * 1.25); ctx.lineTo(q[0], q[1] + r * 1.25); ctx.stroke();
      ctx.lineWidth = .7; const d = r * .32; ctx.beginPath(); ctx.moveTo(q[0] - d, q[1] - d); ctx.lineTo(q[0] + d, q[1] + d); ctx.moveTo(q[0] + d, q[1] - d); ctx.lineTo(q[0] - d, q[1] + d); ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
  let fl = 0; for (const [ft, fa] of FLASH) { const d = t - ft; if (d >= 0 && d < 3) fl += fa * Math.exp(-d / .4); }
  if (fl > .005) { ctx.fillStyle = rgba(mixC([255, 236, 210], [255, 250, 235], nk), fl); ctx.fillRect(0, 0, W, H); }
  const intro = 1 - ss(0, .9, t); if (intro > .01) { ctx.fillStyle = rgba([14, 13, 12], intro); ctx.fillRect(0, 0, W, H); }
  drawText(ctx, t, st);
}
const FLASH = [[35.764, .25], [58.621, .15], [84.336, .5], [150.76, .2], [179.715, .45], [201.24, .35]];
window.__render = render; window.__state = stateAt;

// ---------- 诗句 ----------
const TEXT = [
  [6.7, 15.2, ['山有木兮木有枝', '心悦君兮君不知'], '《越人歌》'],
  [23.9, 34.6, ['愿我如星君如月', '夜夜流光相皎洁'], '范成大'],
  [35.9, 46.3, ['愿得一心人', '白头不相离'], '卓文君'],
  [47.4, 57.6, ['落霞与孤鹜齐飞', '秋水共长天一色'], '王勃'],
  [58.8, 69.6, ['死生契阔', '与子成说'], '《诗经·击鼓》'],
  [70.2, 79.6, ['执子之手', '与子偕老'], '《诗经·击鼓》'],
  [80.4, 94.9, ['东风夜放花千树', '更吹落', '星如雨'], '辛弃疾'],
  [95.6, 105.6, ['曾经沧海难为水', '除却巫山不是云'], '元稹'],
  [109.0, 120.4, ['投我以木桃', '报之以琼瑶'], '《诗经·木瓜》'],
  [121.0, 132.4, ['身无彩凤双飞翼', '心有灵犀一点通'], '李商隐'],
  [132.9, 144.4, ['在天愿作比翼鸟', '在地愿为连理枝'], '白居易'],
  [150.9, 161.9, ['桃之夭夭', '灼灼其华', '之子于归', '宜其室家'], '《诗经·桃夭》'],
  [162.4, 172.0, ['金风玉露一相逢', '便胜却人间无数'], '秦观'],
  [203.4, 215.5, ['一生一代一双人'], '纳兰性德'],
  [216.2, 234.8, ['落日熔金', '暮云合璧'], '李清照'],
  [235.6, 243.8, ['相看两不厌'], '李白'],
  [248.6, 260.4, ['记得当时年纪小', '你爱谈天我爱笑'], '邵瑞彭'],
  [261.0, 270.8, ['大漠孤烟直', '长河落日圆'], '王维'],
];

// ---------- 播放与同步 ----------
const $ = id => document.getElementById(id);
const gate = $('gate'), go = $('go'), bar = $('bar'), fill = $('fill'), timeEl = $('time'), toast = $('toast');
let actx = null, buf = null, src = null, startAt = 0, lead = 0, el = null, playing = false, pausedAt = 0, userOff = 0, lastT = -1;
let elT = { mt: 0, pt: 0 };
const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function heardContextTime() {
  if (actx.getOutputTimestamp) { const ts = actx.getOutputTimestamp(); if (ts.contextTime > 0 && ts.performanceTime > 0) return ts.contextTime + (performance.now() - ts.performanceTime) / 1000; }
  return actx.currentTime - (actx.outputLatency || actx.baseLatency || 0);
}
function now() {
  if (!playing) return pausedAt;
  if (buf) return heardContextTime() - startAt - lead + userOff;
  const ct = el.currentTime, p = performance.now();
  if (ct !== elT.mt) elT = { mt: ct, pt: p };
  return elT.mt + Math.min(.25, (p - elT.pt) / 1000) + userOff;
}
function play(at) {
  at = clamp(at, 0, DUR - .05);
  if (buf) {
    if (src) { src.onended = null; try { src.stop(); } catch (e) { } }
    src = actx.createBufferSource(); src.buffer = buf; src.connect(actx.destination);
    const off = at + lead; startAt = actx.currentTime + .03 - off; src.start(actx.currentTime + .03, Math.max(0, off));
    src.onended = () => { if (playing && now() >= DUR - .1) { playing = false; pausedAt = DUR; } };
  } else { if (Math.abs(el.currentTime - at) > .05) el.currentTime = at; elPlay(); elT = { mt: at, pt: performance.now() }; }
  playing = true; $('pp').textContent = '❚❚';
}
// <audio> 起播：被拦（NotAllowed）就记下来，下一次点击/按键时在手势里自动补播；被打断（Abort，常见于 Safari 还在缓冲）就等能播了再试
let blocked = false;
function elPlay() {
  const pr = el.play(); if (!pr) return;
  pr.then(() => { blocked = false; }).catch(e => {
    if (!playing) return;
    if (e && e.name === 'NotAllowedError') { blocked = true; say('浏览器拦截了声音，点一下画面就好'); }
    else el.addEventListener('canplay', () => { if (playing && el.paused) elPlay(); }, { once: true });
  });
}
function pause() {
  if (!playing) return; pausedAt = clamp(now(), 0, DUR); playing = false; $('pp').textContent = '▶';
  if (buf && src) { src.onended = null; try { src.stop(); } catch (e) { } src = null; } else if (el) el.pause();
}
function toggle() { if (playing) pause(); else play(pausedAt >= DUR - .1 ? 0 : pausedAt); }
function seek(t) { if (playing) play(t); else { pausedAt = clamp(t, 0, DUR); lastT = -1; } }
let toastT = 0; function say(s) { toast.textContent = s; toast.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => toast.classList.remove('on'), 1200); }

// iPhone / iPad：整首解码要一百多 MB 内存，Safari 容易解码后卡死或崩溃；直接用 <audio> 流式播放，也不受静音键影响
const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const STREAM = true, AUD = 'audio.mp4';
// 整首下成 blob：Safari 的 <audio> 要求服务器支持分段读取（206），不支持时用本地 blob 播放
let blobURL = null;
async function fetchBlob() {
  if (blobURL) return blobURL;
  const res = await fetch(AUD); if (!res.ok) throw new Error(res.status);
  const total = +res.headers.get('Content-Length') || 0, reader = res.body.getReader(), parts = []; let got = 0;
  for (; ;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; if (go.disabled) go.textContent = total ? `载入中 ${Math.round(got / total * 100)}%` : `载入中 ${(got / 1048576).toFixed(1)} MB`; }
  return blobURL = URL.createObjectURL(new Blob(parts, { type: 'audio/mp4' }));
}
async function rangeOK() {
  try { const r = await fetch(AUD, { headers: { Range: 'bytes=0-1' }, cache: 'no-store' }); const ok = r.status === 206; try { r.body && r.body.cancel(); } catch (e) { } return ok; } catch (e) { return false; }
}
async function load() {
  // 所有设备都直接流式播放：不用先整首下载、解码，点开就能放
  if (STREAM) {
    go.textContent = '载入中';
    if (await rangeOK()) useElement(); else { try { useElement(await fetchBlob()); } catch (e) { useElement(); } }
    await assetsReady; go.disabled = false; go.textContent = '播 放'; return;
  }
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 48000 });
  } catch (e) { actx = new (window.AudioContext || window.webkitAudioContext)(); }
  try {
    const res = await fetch(AUD); if (!res.ok) throw new Error(res.status);
    const total = +res.headers.get('Content-Length') || 0, reader = res.body.getReader(), parts = []; let got = 0;
    for (; ;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; go.textContent = total ? `载入中 ${Math.round(got / total * 100)}%` : `载入中 ${(got / 1048576).toFixed(1)} MB`; }
    const ab = new Uint8Array(got); let o = 0; for (const p of parts) { ab.set(p, o); o += p.length; }
    go.textContent = '解码中';
    buf = await Promise.race([new Promise((ok, no) => { const r = actx.decodeAudioData(ab.buffer, ok, no); if (r && r.then) r.then(ok, no); }), new Promise((_, no) => setTimeout(() => no(new Error('decode timeout')), 25000))]);
    // 若解码器保留了 AAC 编码器起始帧（约 2112 采样），时间零点后移
    const frames = buf.length * 48000 / buf.sampleRate, extra = frames - S.valid_frames;
    lead = extra > 1800 ? 2112 / 48000 : 0;
  } catch (e) {
    buf = null; el = new Audio(AUD); el.preload = 'auto';
    await new Promise(r => { el.addEventListener('canplaythrough', r, { once: true }); el.addEventListener('error', r, { once: true }); setTimeout(r, 4000); });
  }
  go.disabled = false; go.textContent = '播 放';
}
// iPhone / iPad 静音模式下 Web Audio 默认无声：声明媒体播放会话，并用一段静音 <audio> 打开播放通道
const SILENT = 'data:audio/wav;base64,UklGRmQGAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YUAGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
function useElement(url = AUD) {
  if (src) { src.onended = null; try { src.stop(); } catch (e) { } src = null; }
  if (el) { try { el.pause(); } catch (e) { } }
  buf = null; const me = el = new Audio(url); el.preload = 'auto'; el.playsInline = true;
  el.addEventListener('ended', () => { if (playing) { playing = false; pausedAt = DUR; $('pp').textContent = '▶'; } });
  // 流式读取失败（服务器不支持分段等）：整首下到本地再接着放
  if (url === AUD) el.addEventListener('error', async () => {
    if (el !== me) return; const at = now(); say('正在载入音频…');
    try { const u = await fetchBlob(); if (el !== me) return; useElement(u); if (playing) play(at); else pausedAt = at; } catch (e) { say('音频载入失败'); }
  });
}
go.addEventListener('click', async () => {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { }
  if (!IOS) try { const u = new Audio(SILENT); u.playsInline = true; u.play().catch(() => { }); } catch (e) { }
  if (actx && buf) {
    try { await Promise.race([actx.resume(), new Promise(r => setTimeout(r, 800))]); } catch (e) { }
    if (actx.state !== 'running') useElement();
  }
  gate.classList.add('gone'); document.body.classList.add('started'); play(0); wake();
  setTimeout(() => {
    if (buf && actx.state !== 'running') { const at = now(); useElement(); play(at); say('已切换为普通音频播放'); }
    else if (el && el.paused && playing && !blocked) elPlay();
  }, 1200);
});
// 任何一次点击或按键都顺手唤醒音频引擎
let resumedBy = null, resumedAt = -1e9;
const unlock = ev => { try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { } if (actx && actx.state !== 'running') actx.resume().catch(() => { }); if (el && playing && el.paused) { resumedBy = ev; resumedAt = performance.now(); elT = { mt: el.currentTime, pt: performance.now() }; elPlay(); } };
addEventListener('pointerdown', unlock, true); addEventListener('keydown', unlock, true);
$('pp').addEventListener('click', () => { if (performance.now() - resumedAt > 700) toggle(); });
$('fs').addEventListener('click', () => { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); } catch (e) { } });
$('track').addEventListener('click', e => { const r = e.currentTarget.getBoundingClientRect(); seek((e.clientX - r.left) / r.width * DUR); });
addEventListener('keydown', e => {
  if (e.target.tagName === 'TEXTAREA' || $('lyp').classList.contains('on')) return;
  if (!gate.classList.contains('gone')) return;
  if (resumedBy === e) { wake(); return; } // 这一下已经用来补播声音了，不再当暂停
  if (e.code === 'Space') { e.preventDefault(); toggle(); }
  else if (e.key === 'ArrowRight') seek(now() + (e.shiftKey ? 1 : 5));
  else if (e.key === 'ArrowLeft') seek(now() - (e.shiftKey ? 1 : 5));
  else if (e.key === 'f' || e.key === 'F') $('fs').click();
  else if (e.key === '[' || e.key === ']') { userOff += e.key === ']' ? .01 : -.01; say(`画面${userOff >= 0 ? '提前' : '延后'} ${Math.abs(Math.round(userOff * 1000))} ms`); }
  wake();
});
let idle = 0; function wake() { document.body.classList.add('show'); document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => { document.body.classList.remove('show'); document.body.classList.add('idle'); }, 2200); }
addEventListener('mousemove', wake);
// 进度条上的乐章刻度
[35.764, 58.621, 84.336, 108.76, 150.76, 179.715, 202.957, 248.361].forEach(t => { const b = document.createElement('b'); b.style.left = (t / DUR * 100) + '%'; $('track').appendChild(b); });

addEventListener('resize', resize);
resize();
let fpsN = 0, fpsS = 0, fpsLast = 0, fpsBad = 0;
function frame(ts) {
  // 掉帧监测：播放中每 90 帧看一次平均帧间隔，连续两次低于约 50 帧就自动降一档画质
  if (playing && fpsLast && ts - fpsLast < 250) { fpsS += ts - fpsLast; if (++fpsN >= 90) { const avg = fpsS / fpsN; fpsBad = avg > 20 ? fpsBad + 1 : 0; if (fpsBad >= 2 && qualityDown()) { fpsBad = 0; say('画质已自动调低一档'); } fpsN = fpsS = 0; } }
  fpsLast = ts;
  const t = now();
  if (t !== lastT || playing) { render(t); lastT = t; }
  fill.style.width = (clamp(t / DUR) * 100) + '%'; timeEl.textContent = `${fmt(clamp(t, 0, DUR))} / ${fmt(DUR)}`;
  if (playing && t >= DUR + 1.5) { pause(); pausedAt = DUR; }
  requestAnimationFrame(frame);
}
document.fonts && document.fonts.ready.then(() => { lastT = -1; });
try { Promise.all([document.fonts.load('700 30px "Noto Serif SC"'), document.fonts.load('400 30px "Noto Serif SC"'), document.fonts.load('74px "Ma Shan Zheng"')]).then(() => { lastT = -1; }); } catch (e) { }
window.__pl = () => ({ playing, blocked, paused: el && el.paused, ct: el && el.currentTime });
requestAnimationFrame(frame);
load();

// ---------- 字幕：有旋律的段落显示歌词（由观看者自己填入），间奏写诗 ----------
// 歌词不随网页分发：按 L 或点进度条上的「词」粘贴，保存在本机浏览器里；也可在同目录放一个 lyrics.txt。
// 格式：[主歌1] [主歌2] [导歌] [副歌A] [副歌B] 分段，每行一句；副歌会在五轮副歌里重复使用。
// 某句写成 [01:23.45]歌词 则按这个时间显示（本音频的时间轴）。
const LYR_SLOTS = {
  '主歌1': [[6.45, 15.57], [248.361, 260.777]],
  '主歌2': [[15.57, 23.212], [260.777, 273.3]],
  '导歌': [[23.212, 35.042]],
  '副歌A': [[35.042, 46.4706], [57.899, 69.3277], [83.621, 95.042], [150.046, 161.466], [179.001, 190.422]],
  '副歌B': [[46.4706, 57.899], [69.3277, 80.05], [95.042, 105.86], [161.466, 172.285], [190.422, 201.24]],
};
const LYR_ALIAS = { 'V1': '主歌1', '主歌一': '主歌1', 'V2': '主歌2', '主歌二': '主歌2', 'PRE': '导歌', '预副歌': '导歌', '桥段': '导歌', 'CA': '副歌A', '副歌': '副歌A', '副歌一': '副歌A', 'CB': '副歌B', '副歌二': '副歌B' };
// 有歌词时，只在没有旋律的间奏里写诗
const POEM_GAPS = [
  [81.0, 83.45, ['东风夜放花千树'], '辛弃疾'],
  [108.9, 120.4, ['投我以木桃', '报之以琼瑶'], '《诗经·木瓜》'], [121.0, 132.4, ['身无彩凤双飞翼', '心有灵犀一点通'], '李商隐'],
  [132.9, 144.4, ['在天愿作比翼鸟', '在地愿为连理枝'], '白居易'], [144.9, 149.8, ['桃之夭夭', '灼灼其华'], '《诗经·桃夭》'],
  [172.6, 178.8, ['金风玉露一相逢', '便胜却人间无数'], '秦观'],
  [203.4, 215.5, ['一生一代一双人'], '纳兰性德'], [216.2, 234.8, ['落日熔金', '暮云合璧'], '李清照'], [235.6, 243.8, ['相看两不厌'], '李白'],
];
let LYR = [];
function parseLyrics(txt) {
  const sec = {}, timed = []; let cur = null;
  for (let raw of (txt || '').split(/\r?\n/)) {
    const line = raw.trim(); if (!line || line.startsWith('//')) continue;
    const ts = line.match(/^\[(\d+):(\d+(?:\.\d+)?)\]\s*(.*)$/);
    if (ts) { if (ts[3]) timed.push([+ts[1] * 60 + +ts[2], ts[3]]); continue; }
    const h = line.match(/^[\[【#]\s*([^\]】]+?)\s*[\]】]?$/);
    if (h) { const k = h[1].replace(/\s/g, ''); cur = LYR_SLOTS[k] ? k : LYR_ALIAS[k.toUpperCase()] || LYR_ALIAS[k] || null; continue; }
    if (cur) (sec[cur] = sec[cur] || []).push(line);
  }
  const out = [];
  const snap = x => { const i = bs(beatT, x + .35); return i >= 0 && Math.abs(beatT[i] - x) < .5 ? beatT[i] : x; };
  const G = { '主歌1': 'v1', '主歌2': 'v2', '副歌A': 'ca', '副歌B': 'cb' };
  for (const k in sec) for (const [a, b] of LYR_SLOTS[k]) {
    const L = sec[k], n = L.length;
    L.forEach((s, i) => out.push([G[k] ? lineStart(G[k], a, b, i, n) : i ? snap(a + (b - a) * i / n) : a, 0, s]));
    if (out.length) out[out.length - 1][1] = b;
  }
  timed.sort((x, y) => x[0] - y[0]);
  timed.forEach((r, i) => out.push([r[0], i + 1 < timed.length ? Math.min(timed[i + 1][0], r[0] + 12) : r[0] + 8, r[1]]));
  out.sort((x, y) => x[0] - y[0]);
  for (let i = out.length - 1; i >= 0; i--) if (out[i][0] > SHANG[0] - .8 && out[i][0] < SHANG[1]) out.splice(i, 1); // 织浑天仪时只写《上邪》
  for (let i = 0; i < out.length; i++) if (!out[i][1]) out[i][1] = out[i + 1] ? out[i + 1][0] : out[i][0] + 6;
  // 行与行之间的段落末尾，最多再停留 3 秒
  for (let i = 0; i < out.length; i++) { const nx = out[i + 1] ? out[i + 1][0] : 1e9; out[i][1] = Math.min(Math.max(out[i][1], out[i][0] + 1.2), nx, out[i][0] + 14); }
  return out;
}
function setLyrics(txt) { LYR = parseLyrics(txt); lastT = -1; return LYR.length; }

function vtext(c, str, x, y, size, colr, a, font, gap = 1.22, bold = 0) {
  if (bold) { c.lineWidth = bold; c.lineJoin = 'round'; c.strokeStyle = rgba(colr, a); }
  const wm = font.match(/^(\d{3}) (.*)$/); c.font = wm ? `${wm[1]} ${size}px ${wm[2]}` : `${size}px ${font}`; c.fillStyle = rgba(colr, a); c.textAlign = 'center'; c.textBaseline = 'middle';
  let yy = y; // 加粗的竖排：标点只占半格
  [...str].forEach(ch => { if ('，,、。 '.includes(ch)) { if (ch !== ' ') c.fillText('，', x + size * .3, yy - size * .25 + (bold ? size * .12 : 0)); yy += size * gap * (bold ? .5 : 1); } else { if (bold) c.strokeText(ch, x, yy); c.fillText(ch, x, yy); yy += size * gap; } });
}
function seal(c, x, y, s, a, text = '圆满') {
  c.save(); c.globalAlpha = a; c.fillStyle = '#b8352a'; c.translate(x, y); c.rotate(-.03);
  c.beginPath(); c.roundRect ? c.roundRect(-s / 2, -s / 2, s, s, s * .08) : c.rect(-s / 2, -s / 2, s, s); c.fill();
  c.fillStyle = '#f4ead8'; c.font = `${s * .36}px "Ma Shan Zheng","STKaiti","KaiTi",serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(text[0], s * .19, -s * .2); c.fillText(text[1], s * .19, s * .2); c.fillText('印', -s * .2, 0);
  c.restore();
}
const SERIF = '"Noto Serif SC","Songti SC","SimSun",serif', BRUSH = '"Ma Shan Zheng","STKaiti","KaiTi",serif';
function drawPoems(c, t, tc, list) {
  for (const [t0, t1, cols, src] of list) {
    if (t < t0 - .1 || t > t1 + .1) continue;
    const x0 = 1760, y0 = 150, sz = 30, gap = 52;
    cols.forEach((line, j) => {
      const a = ss(t0 + j * .35, t0 + j * .35 + 1.1, t) * (1 - ss(t1 - .9, t1, t));
      vtext(c, line, x0 - j * gap, y0, sz, tc, a * .9, SERIF, 1.32);
    });
    const a = ss(t0 + .8, t0 + 2, t) * (1 - ss(t1 - .9, t1, t));
    c.fillStyle = rgba(SUN, a * .85); c.beginPath(); c.arc(x0, y0 - 40, 3, 0, TAU); c.fill();
    const longest = Math.max(...cols.map(l => l.length));
    vtext(c, src, x0 - cols.length * gap + 6, y0 + longest * sz * 1.32 - src.length * 17 * 1.25 + 8, 17, tc, a * .6, SERIF, 1.25);
  }
}
function drawLyrics(c, t, tc) {
  const i = bs(LYR.map(r => r[0]), t);
  const x0 = 1760, y0 = 150;
  for (let j = Math.max(0, i - 1); j <= i + 1 && j < LYR.length; j++) {
    if (j < 0) continue;
    const [a, b, s] = LYR[j];
    const fin = ss(a - .08, a + .22, t), fout = 1 - ss(b + .35, b + .9, t);
    const shift = E(P(t, b - .06, b + .3)) * (j < i ? 1 : 0); // 下一句一进旋律就换
    const alpha = fin * fout * (1 - .62 * shift); if (alpha < .01) continue;
    const sz = s.length > 14 ? 26 : 30;
    vtext(c, s, x0 - 56 * shift, y0, sz, tc, alpha * .95, '700 ' + SERIF, 1.3);
    // 这一句正在唱：红点沿着字往下走
    if (t >= a && t < b) { const k = P(t, a, b); c.fillStyle = rgba(SUN, .85 * alpha); c.beginPath(); c.arc(x0 + sz * .82, y0 + k * (s.length - 1) * sz * 1.3, 2.6, 0, TAU); c.fill(); }
  }
}
// 织浑天仪那一段：不放歌词，只写《上邪》，整首直接出，加粗加大
const SHANG = [179.35, 201.3], SHANG_C = [['山无陵', 0, 0], ['江水为竭', 0, 3.5], ['冬雷震震', 0, 8], ['夏雨雪', 1, 0], ['天地合', 1, 3.5], ['乃敢与君绝', 1, 7]];
function drawShang(c, t, tc) {
  if (t < SHANG[0] - .1 || t > SHANG[1] + .1) return;
  const x0 = 1750, y0 = 150, sz = 46, lh = 1.26, gap = 84, out = 1 - ss(SHANG[1] - 1, SHANG[1], t);
  c.save(); tc = [118, 20, 30]; // 胭脂红墨，外面一圈暖金的光（光晕由 shadowGroup 垫在下面）
  SHANG_C.forEach(([str, col, k], j) => {
    const t0 = SHANG[0], a = ss(t0, t0 + .9, t) * out; if (a < .01) return;
    vtext(c, str, x0 - col * gap, y0 + k * sz * lh + (1 - E(P(t, t0, t0 + .9))) * 14, sz, tc, a * .96, '900 ' + SERIF, lh, 1.6);
  });
  const a = ss(SHANG[0] + .3, SHANG[0] + 1.2, t) * out;
  c.fillStyle = rgba(SUN, a * .9); c.beginPath(); c.arc(x0, y0 - 52, 4, 0, TAU); c.fill();
  vtext(c, '《上邪》', x0 - 2 * gap + 14, y0 + 11.5 * sz * lh - 3 * 22 * 1.25, 22, tc, a, '700 ' + SERIF, 1.1);
  c.restore();
}
function drawTitle(c, a, nt = 0) {
  vtext(c, '落日亲吻银光海', 470, 200, 74, mixC([43, 40, 44], [246, 240, 232], nt), a, BRUSH, 1.08); seal(c, 400, 760, 62, a * .95);
}
function drawText(c, t, st) {
  const tc = mixC([58, 52, 48], [250, 242, 230], st.night);
  shadowGroup(`rgba(46,22,30,${.6 * st.night})`, st.night > .01 ? 7 * scale * dpr : 0, () => { const c = ctx; c.save(); // 夜里字下面压一层暗影
    if (LYR.length) { drawLyrics(c, t, tc); drawPoems(c, t, tc, POEM_GAPS); }
    else drawPoems(c, t, tc, TEXT);
    c.restore(); });
  if (t > SHANG[0] - .1 && t < SHANG[1] + .1) shadowGroup('rgba(255,230,186,.95)', 11 * scale * dpr, () => drawShang(ctx, t, tc));
  const ta = (1 - ss(5.2, 6.3, t)) * ss(.4, 1.6, t);
  if (ta > .01) drawTitle(c, ta);
  const fa = ss(273.2, 276, t);
  if (fa > .01) drawTitle(c, fa, st.night);
}
// 歌词面板
{
  // 链接里 #ly= 带的歌词（base64url），只在本机读取并保存，不经过服务器
  try { const m = location.hash.match(/ly=([A-Za-z0-9_-]+)/); if (m) { const b = atob(m[1].replace(/-/g, '+').replace(/_/g, '/')); const txt = new TextDecoder().decode(Uint8Array.from(b, c => c.charCodeAt(0))); if (txt.trim()) localStorage.setItem('sunset-lyrics', txt); history.replaceState(null, '', location.pathname + location.search); } } catch (e) { }
  const box = document.getElementById('lyp'), ta = document.getElementById('lyt'), saved = localStorage.getItem('sunset-lyrics');
  const TEMPLATE = '[主歌1]\n\n[主歌2]\n\n[导歌]\n\n[副歌A]\n\n[副歌B]\n';
  ta.value = saved || TEMPLATE;
  if (saved) setLyrics(saved);
  else fetch('lyrics.txt').then(r => r.ok ? r.text() : '').then(s => { if (s && setLyrics(s)) ta.value = s; }).catch(() => { });
  const open = () => { box.classList.add('on'); ta.focus(); };
  window.__openLyrics = open;
  document.getElementById('ly').addEventListener('click', open);
  document.getElementById('lysave').addEventListener('click', () => { localStorage.setItem('sunset-lyrics', ta.value); const n = setLyrics(ta.value); box.classList.remove('on'); say(n ? `已载入 ${n} 句歌词` : '没有歌词，继续写诗'); });
  document.getElementById('lyclear').addEventListener('click', () => { ta.value = TEMPLATE; localStorage.removeItem('sunset-lyrics'); setLyrics(''); });
  document.getElementById('lyclose').addEventListener('click', () => box.classList.remove('on'));
  addEventListener('keydown', e => { if ((e.key === 'l' || e.key === 'L') && e.target !== ta && !box.classList.contains('on')) { e.preventDefault(); open(); } else if (e.key === 'Escape') box.classList.remove('on'); });
}
}
