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
const LINES = [];
{
  const snapB = x => { const i = bs(beatT, x + .35); return i >= 0 && Math.abs(beatT[i] - x) < .5 ? beatT[i] : x; };
  for (const g in LY_SLOT) LY_SLOT[g].forEach(([a, b, keys], rep) => {
    const n = keys.length;
    keys.forEach((key, i) => LINES.push({ key, rep: g[0] === 'c' ? rep : 0, a: i ? snapB(a + (b - a) * i / n) : a, b: 0, end: b }));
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
// 墨线的“不安”与“沉浸”：直接写进笔迹（在预计算前就得准备好）
const LV1B = LN('v1b'), LV2B = LN('v2b');
const DIPS = [LV2B.n[1] || LV2B.a + .6, LV2B.n[Math.max(2, LV2B.n.length - 3)] || LV2B.a + 2.4];
function inkMood(t) {
  let y = 0;
  const w = ss(LV1B.a, LV1B.a + .4, t) * (1 - ss(LV1B.b - .5, LV1B.b, t));
  if (w > 0) { const q = noteAt(LV1B, t), sk = q.i >= 0 && q.i % 3 === 1 ? Math.exp(-q.d / .09) * .55 : 0; y += w * (.11 * Math.sin(t * 37) + .07 * Math.sin(t * 23 + 1) + .05 * Math.sin(t * 61) - sk); }
  for (const d of DIPS) { const u = t - d; if (u > -.35 && u < .9) y -= .95 * Math.sin(PI * clamp((u + .35) / 1.25)) ** 2; }
  return y;
}

// ===== 绘制 =====
const LFX = { init: false };
function lfxInit() {
  LFX.init = true;
  // 海底的秘密：开头沉在水下的暗光点，尾声一粒粒亮起浮上来
  LFX.sec0 = []; LFX.sec1 = [];
  for (let i = 0; i < 38; i++) {
    const h = k => hash(i * 9.13 + k * 3.7), tau = 7 + 16 * h(1), p = inkB(tau);
    LFX.sec0.push({ p: [p[0] + 4 + 10 * h(2), -(.35 + 1.2 * h(3)), p[2] + (h(4) - .5) * 14 + 5], j: i, ph: h(5) * 9, s: .6 + .8 * h(6) });
    const tau2 = 249 + 22 * h(7), p2 = inkT(tau2);
    LFX.sec1.push({ p: [p2[0] + 3 + 10 * h(8), -(.35 + 1.1 * h(9)), p2[2] + (h(10) - .5) * 14 + 5], j: i, ph: h(11) * 9, s: .6 + .8 * h(12) });
  }
  // 一笔侧脸（朝右），x 向右、y 向上，高约 1
  const FP = [[-.3, .5], [-.12, .6], [.06, .57], [.15, .45], [.17, .33], [.15, .25], [.17, .2], [.25, .1], [.18, .06], [.19, .02], [.15, -.005], [.18, -.04], [.13, -.09], [.155, -.15], [.09, -.2], [.04, -.24], [.05, -.46]];
  const cr = (pts, n) => { const out = []; for (let i = 0; i < pts.length - 1; i++) { const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)]; for (let k = 0; k < n; k++) { const u = k / n, u2 = u * u, u3 = u2 * u; out.push([0, 1].map(c => .5 * (2 * p1[c] + (-p0[c] + p2[c]) * u + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * u2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * u3))); } } out.push(pts[pts.length - 1]); return out; };
  LFX.face = cr(FP, 8);
  // 夜空里的星，梦里的泡泡
  LFX.stars = []; for (let i = 0; i < 90; i++) LFX.stars.push([hash(i * 1.7) * W, 30 + hash(i * 2.9) * H * .38, .6 + 1.6 * hash(i * 4.3) ** 2, hash(i * 5.1)]);
}
// 把屏幕上的一段折线按进度 k 画出来，并在笔头放一粒光
function strokePart(pts, k, colr, a, lw, head) { lw *= LFX.lw || 1;
  const n = pts.length - 1, m = k * n; if (m <= 0) return;
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i <= Math.floor(m); i++) ctx.lineTo(pts[i][0], pts[i][1]);
  const i = Math.floor(m), f = m - i; let hx = pts[i][0], hy = pts[i][1];
  if (i < n) { hx = lerp(pts[i][0], pts[i + 1][0], f); hy = lerp(pts[i][1], pts[i + 1][1], f); ctx.lineTo(hx, hy); }
  ctx.strokeStyle = rgba(colr, a); ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
  if (head && k < 1) { const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, 14); g.addColorStop(0, rgba(LIGHT, .9 * a)); g.addColorStop(1, rgba(LIGHT, 0)); ctx.fillStyle = g; ctx.fillRect(hx - 14, hy - 14, 28, 28); }
}
function glowDot(x, y, r, colr, a) { const sb = ctx.shadowBlur; ctx.shadowBlur = 0; const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(mixC(colr, LIGHT, .6), a)); g.addColorStop(.3, rgba(colr, a * .5)); g.addColorStop(1, rgba(colr, 0)); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r); ctx.shadowBlur = sb; }
function heartPath2(x, y, r) { ctx.moveTo(x, y + r * .75); ctx.bezierCurveTo(x - r * 1.25, y - r * .05, x - r * .7, y - r * 1.05, x, y - r * .45); ctx.bezierCurveTo(x + r * .7, y - r * 1.05, x + r * 1.25, y - r * .05, x, y + r * .75); }
const lineAlpha = (L, t, fi = .35, fo = .6) => ss(L.a - .05, L.a + fi, t) * (1 - ss(L.b - fo, L.b + .15, t));
// 海面上一个世界坐标的圈（y=0），返回屏幕折线
function seaLoop(c, fn, n = 72) { const out = []; for (let i = 0; i <= n; i++) { const p = fn(i / n * TAU); const s = proj([c[0] + p[0], 0, c[2] + p[1]]); if (s) out.push(s); else return out.length ? out : null; } return out; }
function polyStroke(pts, colr, a, lw) { lw *= LFX.lw || 1; if (!pts || pts.length < 2) return; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.strokeStyle = rgba(colr, a); ctx.lineWidth = lw; ctx.stroke(); }

function drawLyricFX(t, st, nk, film, inkC, sunC, goldC, silvC, xf) {
  if (!LFX.init) lfxInit();
  LFX.lw = 1 + .9 * film; const FB = 1 + .8 * film; // 黄昏里线更粗、光更亮
  const head = A => { let h = at3(A, t); if (xf) { const k1 = wedW(t); h = lv(h, xf(h), k1); } return h; };
  const hI = head(HI), hS = head(HS), sI = proj(hI), sS = proj(hS);
  const cq = at3(CQ, t), D = len(sub(cq, CAM.p)), add2 = false;
  const SILVER = mixC([128, 140, 160], [236, 240, 250], nk), MOON = mixC([206, 214, 230], [250, 248, 240], nk), MOONE = mixC([132, 144, 170], [255, 255, 250], nk);
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const sc = scale * dpr;
  // 黄昏的亮底上：所有线描都带一圈暗色的柔边，才压得住背景
  if (film > .2) { ctx.shadowColor = rgba([70, 24, 36], .55 * film); ctx.shadowBlur = 5 * sc; }
  // —— 海底的秘密 ——
  if (t > 6.3 && t < 24) {
    const L = LN('v1a'), q = noteAt(L, Math.min(t, L.b - .01)), shown = t >= L.b ? 99 : (q.i + 1) * Math.ceil(38 / q.N), fa = 1 - ss(22, 24, t);
    for (const s of LFX.sec0) {
      if (s.j >= shown || t < L.a) continue;
      const born = L.n[Math.min(q.N - 1, Math.floor(s.j / Math.ceil(38 / q.N)))] || L.a, k = ss(born, born + .5, t);
      const p = proj([s.p[0] + .15 * Math.sin(t * 1.3 + s.ph), s.p[1], s.p[2] + .1 * Math.cos(t * 1.1 + s.ph)]); if (!p || p[2] > 120) continue;
      const r = clamp(.5 * s.s * FF / p[2], 2, 16) * (1 + .5 * Math.exp(-(t - born) / .3));
      glowDot(p[0], p[1], r * 2.4, [70, 110, 150], .55 * k * fa * (.7 + .3 * Math.sin(t * 2 + s.ph)));
    }
  }
  // 尾声：秘密一粒粒亮起来、浮上海面
  if (t > 248.2) {
    const L = LN('r1a'), N = L.n.length, per = Math.ceil(38 / N), fa = 1 - ss(274, 277, t);
    for (const s of LFX.sec1) {
      const born = L.n[Math.min(N - 1, Math.floor(s.j / per))] + .12 * (s.j % per); if (t < born) continue;
      const u = t - born, y = s.p[1] + (Math.abs(s.p[1]) + .25 + .5 * s.s) * EO(clamp(u / 3.2)) + .12 * Math.sin(t * 1.2 + s.ph);
      const p = proj([s.p[0] + .2 * Math.sin(t * .7 + s.ph), y, s.p[2]]); if (!p || p[2] > 140) continue;
      const r = clamp(.3 * s.s * FF / p[2], 2, 9) * (1 + .7 * Math.exp(-u / .3));
      glowDot(p[0], p[1], r * 2.2, mixC([110, 140, 170], GOLD, ss(0, .6, u)), (.4 + .4 * ss(0, .6, u)) * fa);
    }
  }
  // —— 慢慢倾听：声波从太阳那边一圈圈传到墨线笔尖 ——
  { const L = LN('v2a'); if (t > L.a - .1 && t < L.b + 1.4 && sI) {
    const sp = proj(st.so.c);
    if (sp) for (const tn of L.n) { const u = (t - tn) / 1.3; if (u < 0 || u > 1) continue;
      const x = lerp(sp[0], sI[0], E(u)), y = lerp(sp[1], sI[1], E(u)), ang = Math.atan2(sI[1] - sp[1], sI[0] - sp[0]), R = lerp(90, 16, u);
      for (let j = 0; j < 3; j++) { ctx.beginPath(); ctx.arc(x - Math.cos(ang) * j * 9, y - Math.sin(ang) * j * 9, R + j * 7, ang - .7, ang + .7); ctx.strokeStyle = rgba(sunC, .8 * Math.min(1, 4 * (1 - u)) * (1 - j * .25)); ctx.lineWidth = 2.2; ctx.stroke(); }
    }
    const pl = pulseL(L, t - 1.3, .3); if (pl > .02 && t > L.a + 1.2) { ctx.beginPath(); ctx.arc(sI[0], sI[1], 6 + 22 * (1 - pl), 0, TAU); ctx.strokeStyle = rgba(inkC, .6 * pl); ctx.lineWidth = 1.4; ctx.stroke(); }
  } }
  // —— 在爱里沉浸：两次入水溅起涟漪；海面上铺出一条通往太阳的银光路 ——
  { const L = LN('v2b'); if (t > L.a - .1 && t < L.b + 1.5) {
    const a = lineAlpha(L, t, .5, .1) * (1 - ss(L.b, L.b + 1.5, t));
    for (const d of DIPS) for (const off of [-.3, .55]) { const u = t - d - off; if (u < 0 || u > 1.8) continue; const c = inkB(d + off); const pts = seaLoop([c[0], 0, c[2]], th => [(.3 + 1.6 * EO(u / 1.8)) * Math.cos(th), (.3 + 1.6 * EO(u / 1.8)) * Math.sin(th)], 48); polyStroke(pts, inkC, .5 * (1 - u / 1.8), 1.2); }
    const so = st.so, base = [so.c[0], 0, so.c[2] - so.r], ip = [hI[0], 0, hI[2]], k = stepK(L, t);
    for (let i = 0; i < 46; i++) { const u = i / 45; if (u > k) break; const p = lv(ip, base, u ** 1.6), s = proj(p); if (!s) continue; const wv = (1 + Math.sin(t * 5 + i * 1.7)) * .5, hw = clamp(.5 * FF / s[2], 1.5, 26);
      ctx.strokeStyle = rgba(SILVER, a * (.25 + .5 * wv) * (1 - u * .4)); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(s[0] - hw * (.4 + wv), s[1]); ctx.lineTo(s[0] + hw * (.4 + wv), s[1]); ctx.stroke(); }
  } }
  // —— 导歌：许愿化作一粒光 → 藏进你的眼睛 → 一笔画你 → 你出现在身边 → 世界醒来 ——
  if (t > 23 && t < 36.5) {
    const L1 = LN('p1'), L2 = LN('p2'), L3 = LN('p3'), L4 = LN('p4'), L5 = LN('p5');
    const so = st.so, sp = proj(so.c), R = sp ? FF * so.r / sp[2] : 0;
    // 种子
    if (sI && t < L2.b + .3) {
      const k = stepK(L1, t), fly = E(P(t, L2.n[0] || L2.a, L2.b - .05));
      if (t < L2.a + .05) for (let i = 0; i < 14; i++) { const ang = i * 2.4 + t * .8, r0 = 90 * (1 - k) + 6; const x = sI[0] + Math.cos(ang) * r0, y = sI[1] - 26 + Math.sin(ang) * r0 * .6; glowDot(x, y, 6, goldC, .55 * (1 - k * .7) * ss(L1.a, L1.a + .3, t)); }
      const x = sp ? lerp(sI[0], sp[0], fly) : sI[0], y = (sp ? lerp(sI[1] - 26, sp[1], fly) : sI[1] - 26) - 60 * Math.sin(PI * fly);
      glowDot(x, y, 10 + 18 * k + 14 * pulseL(t < L2.a ? L1 : L2, t), goldC, .9 * ss(L1.a, L1.a + .4, t) * (1 - ss(L2.b - .1, L2.b + .2, t)));
    }
    // 眼睛：太阳当瞳孔
    if (sp && t > L2.a - .1 && t < L3.a + 1.6) {
      const k = stepK(L2, t), blink = Math.exp(-Math.abs(t - L2.b) / .12), a = ss(L2.a, L2.a + .2, t) * (1 - ss(L3.a + .6, L3.a + 1.6, t));
      const up = [], dn = []; for (let i = 0; i <= 40; i++) { const s = -1 + 2 * i / 40, w = 1 - s * s; up.push([sp[0] + 2.4 * R * s, sp[1] - (1.35 * R * w) * (1 - .85 * blink)]); dn.push([sp[0] - 2.4 * R * s, sp[1] + (1.05 * R * w) * (1 - .85 * blink)]); }
      strokePart(up, clamp(k * 2), inkC, .85 * a, 2.2, true); strokePart(dn, clamp(k * 2 - 1), inkC, .85 * a, 2.2, true);
      if (k > .5) for (let i = 0; i < 7; i++) { const s = -.75 + i * .25, w = 1 - s * s, x = sp[0] + 2.4 * R * s, y = sp[1] - 1.35 * R * w * (1 - .85 * blink); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + s * 10, y - 12); ctx.strokeStyle = rgba(inkC, .7 * a * ss(.5, .8, k)); ctx.lineWidth = 1.4; ctx.stroke(); }
    }
    // 一笔侧脸（墨线画你，橙线画我），踩着导歌的每一个音往前画
    const fy = H * .4, gap = 190, fh = 400, fa = 1 - ss(L5.a, L5.a + 1.4, t);
    const facePts = (dir, cx) => LFX.face.map(([x, y]) => [cx + dir * x * fh, fy - y * fh]);
    if (t > L3.a - .1) {
      const A = facePts(1, W / 2 - gap - 30), k = stepK(L3, Math.min(t, L3.b - .001));
      ctx.save(); ctx.shadowColor = rgba(inkC, .4); ctx.shadowBlur = 6 * sc; strokePart(A, t > L3.b ? 1 : k, inkC, .9 * fa, 3.4, true); ctx.restore();
    }
    if (t > L4.a - .1) {
      const B = facePts(-1, W / 2 + gap + 30), k = stepK(L4, Math.min(t, L4.b - .001));
      ctx.save(); ctx.shadowColor = rgba(sunC, .5); ctx.shadowBlur = 8 * sc; strokePart(B, t > L4.b ? 1 : k, sunC, .95 * fa, 3.4, true); ctx.restore();
    }
    // 世界醒来：星一拍一拍点亮，脸化成光点散开
    if (t > L5.a - .1) {
      const k = stepK(L5, t), fo = 1 - ss(36, 36.5, t);
      LFX.stars.forEach(([x, y, r, h], i) => { if (h > k) return; const tw = .6 + .4 * Math.sin(t * 7 + i); glowDot(x, y, r * 7, goldC, .85 * tw * fo); });
      const u = P(t, L5.a, L5.a + 1.8);
      if (u > 0 && u < 1) for (let i = 0; i < LFX.face.length; i += 3) for (const [dir, cx, c] of [[1, W / 2 - gap - 30, inkC], [-1, W / 2 + gap + 30, sunC]]) {
        const [x, y] = LFX.face[i], h = hash(i * 3.1 + dir); glowDot(cx + dir * x * fh + (h - .5) * 160 * u, fy - y * fh - 120 * u * h, 5, mixC(c, LIGHT, .4), .7 * (1 - u));
      }
    }
  }
  // —— 副歌 A ——
  for (const L of LINES) {
    if (t < L.a - .1 || t > L.b + 3.2) continue;
    const rep = L.rep, big = 1 + .12 * rep, a = lineAlpha(L, t), k = stepK(L, t), pl = pulseL(L, t);
    if (L.key === 'ca1') { // 你追的风：一阵阵风从画面里吹过
      if (t > L.b + .8) continue;
      L.n.forEach((tn, j) => { for (let m = 0; m < 4; m++) { const u = (t - tn - m * .1) / 1.6; if (u < 0 || u > 1) continue; const h = hash(j * 7.1 + m * 2.3 + rep), y0 = H * (.25 + .5 * h), x1 = -200 + (W + 500) * E(u), len0 = 420 + 320 * h;
        const g = ctx.createLinearGradient(x1 - len0, 0, x1, 0); const wc = mixC(mixC(inkC, silvC, .55), [255, 250, 240], nk); g.addColorStop(0, rgba(wc, 0)); g.addColorStop(1, rgba(wc, .75 * Math.sin(PI * u)));
        ctx.strokeStyle = g; ctx.lineWidth = 1.8 + 1.4 * h; ctx.beginPath(); for (let s = 0; s <= 16; s++) { const x = x1 - len0 * (1 - s / 16), y = y0 + 26 * Math.sin(x / 170 + h * 9) - 30 * u; s ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
        for (let q = 0; q < 2; q++) { const x = x1 - len0 * .2 * q, y = y0 + 26 * Math.sin(x / 170 + h * 9) - 30 * u - 8; ctx.save(); ctx.translate(x, y); ctx.rotate(t * 6 + q + h * 9); ctx.fillStyle = rgba(rep === 3 ? sunC : mixC(sunC, LIGHT, .35), .7 * Math.sin(PI * u)); ctx.beginPath(); ctx.ellipse(0, 0, 5, 2.4, 0, 0, TAU); ctx.fill(); ctx.restore(); } } });
    }
    if (L.key === 'ca2') { // 沙漠有海 → 北极有花开
      const mid = L.n[Math.floor(L.n.length / 2)] || (L.a + L.b) / 2, q0 = at3(CQ, L.a), f0 = nrm([CAM.f[0], 0, CAM.f[2]]), r0 = [f0[2], 0, -f0[0]], S0 = D / 10 * big;
      const kD = E(P(t, L.n[1] || L.a + .3, mid)), aD = a * (1 - ss(L.b - .3, L.b + 1.5, t));
      for (let j = 0; j < 6; j++) { const pts = []; for (let i = 0; i <= 60; i++) { const x = (i / 60 - .5) * 26 * S0, z = (4 + 3.2 * j) * S0, ph = x / (3.2 * S0) + j * 1.3;
        const tri = 1 - 2 * Math.abs((ph / TAU % 1 + 1) % 1 - .5) * 2, dune = .55 * S0 * Math.max(0, tri) ** 1.6, wave = .12 * S0 * Math.sin(ph * 2 + t * 2.2);
        const y = lerp(dune, wave, kD), p = add([q0[0], 0, q0[2]], add(mul(r0, x), mul(f0, z))); p[1] = y; const s = proj(p); if (s) pts.push(s); }
        polyStroke(pts, mixC([176, 122, 52], mixC([96, 116, 140], SILVER, nk), kD), aD * (1 - j * .1), 2); }
      if (t > mid - .05) { // 极光 + 海上的小花
        const k2 = stepK({ n: L.n.filter(x => x >= mid - .01), a: mid }, t), ab = ss(mid, mid + .4, t) * (1 - ss(L.b - .2, L.b + 2.5, t));
        for (let i = 0; i < 70; i++) { const u = i / 69, x = W * (.08 + .84 * u), base = H * (.3 + .06 * Math.sin(u * 7 + t * .7)), hh = H * (.1 + .08 * Math.sin(u * 13 + t * 1.3) ** 2) * (.4 + .6 * k2);
          const g = ctx.createLinearGradient(0, base - hh, 0, base); const c1 = mixC([110, 210, 180], [170, 140, 230], .5 + .5 * Math.sin(u * 5 + t * .4)); g.addColorStop(0, rgba(c1, 0)); g.addColorStop(1, rgba(c1, .3 * ab * (.6 + .4 * Math.sin(u * 31 + t * 3)))); ctx.strokeStyle = g; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(x, base - hh); ctx.lineTo(x, base); ctx.stroke(); }
        L.n.filter(x => x >= mid - .01).forEach((tn, j) => { for (let m = 0; m < 2; m++) { const h = hash(j * 5.3 + m * 1.9 + rep * 7), p = add([q0[0], 0, q0[2]], add(mul(r0, (h - .5) * 14 * S0), mul(f0, (3 + 7 * hash(j + m * 3.3 + rep)) * S0))), s = proj(p); if (!s || t < tn) continue;
          const g2 = Math.min(1.15, EO(clamp((t - tn) / .3)) * 1.15) - .15 * ss(.3, .6, t - tn), r = clamp(.6 * S0 * FF / s[2], 8, 34) * g2, fa = ab;
          for (let pp = 0; pp < 5; pp++) { const an = pp * TAU / 5 + h * 3; ctx.fillStyle = rgba(mixC([250, 236, 242], [244, 168, 190], h), .95 * fa); ctx.strokeStyle = rgba([180, 90, 110], .6 * fa); ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(s[0] + Math.cos(an) * r * .55, s[1] + Math.sin(an) * r * .4, r * .5, r * .3, an, 0, TAU); ctx.fill(); ctx.stroke(); }
          ctx.fillStyle = rgba(GOLD, fa); ctx.beginPath(); ctx.arc(s[0], s[1], r * .22, 0, TAU); ctx.fill(); } });
      }
    }
    if (L.key === 'ca3' && sI && sS) { // 等着某天你也在：一根红线牵住两支笔
      const a3 = a * (1 - ss(L.b - .2, L.b + 1, t)), k3 = stepK(L, t, .15, 1.6), dl = clamp(len(sub(hI, hS)), 1.5, 3), sw = dot(sub(hS, hI), CAM.r) >= 0 ? 1 : -1, dr = mul(CAM.r, sw);
      const c1 = add(hI, add(mul(dr, -.8 * dl), [0, -2.4 * dl, 0])), c2 = add(hS, add(mul(dr, .8 * dl), [0, -2.4 * dl, 0]));
      const pts = []; for (let i = 0; i <= 48; i++) { const u = i / 48, v = 1 - u, p = add(add(mul(hI, v * v * v), mul(c1, 3 * v * v * u)), add(mul(c2, 3 * v * u * u), mul(hS, u * u * u))), s = proj(p); if (s) pts.push(s); }
      ctx.save(); ctx.shadowColor = rgba([255, 40, 90], .9); ctx.shadowBlur = (10 + 12 * pl) * sc;
      strokePart(pts, clamp(k3), mixC([206, 18, 64], [255, 70, 120], nk), .95 * a3, 3.6 + 2 * pl, true); ctx.restore(); strokePart(pts, clamp(k3), [255, 170, 190], .7 * a3, 1, false);
      if (k3 >= 1 && pts.length > 24) { const m = pts[24]; ctx.beginPath(); heartPath2(m[0], m[1] + 6, 11 + 5 * pl); ctx.fillStyle = rgba([206, 18, 64], .95 * a3); ctx.fill(); }
    }
    if (L.key === 'ca4') { // 随月光降落心海
      const mx = W * .2, my = H * .15, mr = 34 * big, aM = a * (1 - ss(L.b, L.b + 2.5, t));
      const gm = ctx.createRadialGradient(mx, my, mr * .6, mx, my, mr * 3); gm.addColorStop(0, rgba(MOON, .35 * aM)); gm.addColorStop(1, rgba(MOON, 0)); ctx.fillStyle = gm; ctx.fillRect(mx - mr * 3, my - mr * 3, mr * 6, mr * 6);
      ctx.fillStyle = rgba(MOON, .95 * aM); ctx.beginPath(); ctx.arc(mx, my, mr, 0, TAU); ctx.fill(); ctx.strokeStyle = rgba(MOONE, .8 * aM); ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = rgba(mixC(MOON, [150, 150, 165], .5), .25 * aM); for (const [dx, dy, rr] of [[-.3, -.2, .22], [.25, .1, .16], [-.05, .35, .12]]) { ctx.beginPath(); ctx.arc(mx + dx * mr, my + dy * mr, rr * mr, 0, TAU); ctx.fill(); }
      const last = L.n[L.n.length - 1], q0 = at3(CQ, Math.min(t, last)), land = [q0[0], 0, q0[2]], ls = proj(land), kb = stepK(L, Math.min(t, last), 0, 1);
      if (ls) { const bx = lerp(mx, ls[0], kb), by = lerp(my, ls[1], kb), wB = 18 + 40 * kb;
        const cols = rep === 1 ? [[220, 80, 90], [240, 190, 90], [90, 160, 220], [150, 110, 210]] : [MOON];
        cols.forEach((c, ci) => { const off = (ci - (cols.length - 1) / 2) * wB * .5; const g = ctx.createLinearGradient(mx, my, bx, by); const cb = rep === 1 ? c : mixC(MOONE, MOON, .4); g.addColorStop(0, rgba(cb, .12 * aM)); g.addColorStop(1, rgba(cb, (rep === 1 ? .3 : .45) * aM));
          ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(mx - 6 + off * .2, my); ctx.lineTo(mx + 6 + off * .2, my); ctx.lineTo(bx + wB / cols.length + off, by); ctx.lineTo(bx - wB / cols.length + off, by); ctx.fill(); });
        if (t < last + .2) glowDot(bx, by, 20, MOON, .8 * aM);
      }
      // 落点：心形涟漪
      const S0 = D / 10 * big, f0 = nrm([CAM.f[0], 0, CAM.f[2]]), r0 = [f0[2], 0, -f0[0]];
      for (let m = 0; m < 3; m++) { const u = (t - last - m * .45) / 2.6; if (u < 0 || u > 1) continue; const sz = (.06 + .2 * EO(u)) * S0;
        const pts = []; for (let i = 0; i <= 80; i++) { const s = i / 80 * TAU, hx = 16 * Math.sin(s) ** 3, hz = 13 * Math.cos(s) - 5 * Math.cos(2 * s) - 2 * Math.cos(3 * s) - Math.cos(4 * s); const p = add(land, add(mul(r0, hx * sz), mul(f0, (hz + 3) * sz))), q = proj(p); if (q) pts.push(q); }
        const hc = rep === 3 ? sunC : rep === 4 ? [255, 150, 140] : mixC(sunC, MOON, .3);
        ctx.save(); ctx.shadowColor = rgba(hc, .7); ctx.shadowBlur = 8 * sc; polyStroke(pts, hc, .85 * (1 - u), 2.2 - m * .5); ctx.restore();
        if (rep === 3 && m === 0 && ROSE_SPR) for (let i = 0; i < pts.length; i += 8) { const q = pts[i], s2 = 16 * (1 - u * .4); ctx.globalAlpha = .9 * (1 - u); ctx.drawImage(i % 16 ? ROSE_SPR.ip[1] : ROSE_SPR.p[1], q[0] - s2 / 2, q[1] - s2 / 2, s2, s2); ctx.globalAlpha = 1; }
      }
    }
    // —— 副歌 B ——
    if (L.key === 'cb1') { // 偏离航线的星掉下来
      const rp = [[W * .06, H * .4], [W * .5, H * .02], [W * .94, H * .36]], route = []; for (let i = 0; i <= 60; i++) { const u = i / 60, v = 1 - u; route.push([v * v * rp[0][0] + 2 * v * u * rp[1][0] + u * u * rp[2][0], v * v * rp[0][1] + 2 * v * u * rp[1][1] + u * u * rp[2][1]]); }
      const aR = a * (1 - ss(L.b - .2, L.b + 1.2, t));
      ctx.setLineDash([12, 12]); ctx.lineDashOffset = -t * 30; polyStroke(route, mixC(mixC(goldC, inkC, .3), [255, 244, 225], nk), .85 * aR, 2); ctx.setLineDash([]);
      const N = L.n.length, dev = L.n[Math.max(1, N - 3)] || L.a + 1.6, kR = stepK(L, Math.min(t, dev), 0, .62), sc0 = rep === 2 ? sunC : mixC(goldC, LIGHT, .4);
      const at = u => { const v = 1 - u; return [v * v * rp[0][0] + 2 * v * u * rp[1][0] + u * u * rp[2][0], v * v * rp[0][1] + 2 * v * u * rp[1][1] + u * u * rp[2][1]]; };
      const pDev = at(kR), tgt = sI || [W / 2, H * .6], kF = E(P(t, dev, L.b));
      const star = t < dev ? pDev : bez([pDev[0], pDev[1], 0], [pDev[0] + 160, pDev[1] - 40, 0], [tgt[0], tgt[1], 0], kF);
      if (t < L.b + .05) { if (t > dev) { ctx.beginPath(); for (let i = 0; i <= 20; i++) { const kk = Math.max(0, kF - .3 * (1 - i / 20)), p = bez([pDev[0], pDev[1], 0], [pDev[0] + 160, pDev[1] - 40, 0], [tgt[0], tgt[1], 0], kk); i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); } ctx.strokeStyle = rgba(sc0, .9 * aR); ctx.lineWidth = 3.4; ctx.stroke(); }
        glowDot(star[0], star[1], (30 + 16 * pl) * FB, sc0, .95 * aR); ctx.fillStyle = rgba(mixC(sc0, LIGHT, .3), aR); ctx.beginPath(); for (let i = 0; i < 10; i++) { const an = -PI / 2 + i * PI / 5, r = i % 2 ? 5 : 13; ctx.lineTo(star[0] + r * Math.cos(an), star[1] + r * Math.sin(an)); } ctx.fill(); }
      const u = (t - L.b) / 1.2; if (u > 0 && u < 1) { for (let i = 0; i < 16; i++) { const an = i * TAU / 16, r = 10 + 90 * EO(u); glowDot(tgt[0] + r * Math.cos(an), tgt[1] + r * Math.sin(an), 6, sc0, .8 * (1 - u)); } ctx.beginPath(); ctx.arc(tgt[0], tgt[1], 8 + 70 * EO(u), 0, TAU); ctx.strokeStyle = rgba(sc0, .6 * (1 - u)); ctx.lineWidth = 2; ctx.stroke(); }
    }
    if (L.key === 'cb2') { // 落日亲吻银光海：日轮碰到海面的那一拍，银光一圈圈荡开
      const so0 = st.so, sp0 = proj(so0.c), onS = sp0 && sp0[0] > 80 && sp0[0] < W - 80 && sp0[1] > 0 && sp0[1] < H;
      const so = onS ? so0 : (() => { const f = nrm([CAM.f[0], 0, CAM.f[2]]), c = add(CAM.p, mul(f, 120)); return { c: [c[0], 0, c[2]], r: 7 }; })();
      const Hc = [so.c[0], 0, so.c[2]], hs = proj(Hc), aK = a * (1 - ss(L.b, L.b + 2.8, t));
      if (hs) { const g = ctx.createLinearGradient(hs[0] - W * .45, 0, hs[0] + W * .45, 0); g.addColorStop(0, rgba(SILVER, 0)); g.addColorStop(.5, rgba(mixC(SILVER, LIGHT, .4), (.55 + .4 * pl) * aK)); g.addColorStop(1, rgba(SILVER, 0)); ctx.fillStyle = g; ctx.fillRect(hs[0] - W * .45, hs[1] - 1.5 - 2 * pl, W * .9, 3 + 4 * pl); glowDot(hs[0], hs[1], 40 + 40 * pl, mixC(SILVER, LIGHT, .5), .7 * aK); }
      L.n.forEach((tn, j) => { const u = (t - tn) / 2.6; if (u < 0 || u > 1) return; const R = so.r * (.4 + 6 * EO(u)) * big; polyStroke(seaLoop(Hc, th => [R * Math.cos(th), R * Math.sin(th)], 96), SILVER, (1 - u) * (j ? .8 : 1), j ? 1.8 : 3); });
      if (!onS && hs) { const sr = 26 * big * (1 - .3 * ss(L.a, L.b, t)); ctx.save(); ctx.beginPath(); ctx.rect(hs[0] - 80, hs[1] - 80, 160, 80); ctx.clip(); glowDot(hs[0], hs[1] - sr * .3, sr * 3, sunC, .5 * aK); ctx.fillStyle = rgba(sunC, .9 * aK); ctx.beginPath(); ctx.arc(hs[0], hs[1] - sr * .3, sr, 0, TAU); ctx.fill(); ctx.restore(); }
    }
    if (L.key === 'cb3') { // 藏在梦境里所有期待：泡泡里装着走过的画面
      const icons = ['heart', 'ecg', 'arch', 'star', 'ring', 'sun', 'flower'];
      L.n.forEach((tn, j) => { if (t < tn) return; const u = t - tn, h = hash(j * 4.7 + rep * 3), endT = L.b + .5 + .3 * h, pop = P(t, endT, endT + .35);
        if (pop >= 1) return; const x = W * (.22 + .56 * ((j * .618 + rep * .3) % 1)) + 24 * Math.sin(u * 1.4 + h * 6), y = H * (.78 - .1 * h) - 70 * u, r = (60 + 26 * h) * big * EO(clamp(u / .35)) * (1 + .5 * pop);
        const aB = (1 - pop) * a;
        const g = ctx.createRadialGradient(x - r * .3, y - r * .35, r * .1, x, y, r); g.addColorStop(0, rgba([255, 255, 255], .12 * FB * aB)); g.addColorStop(.85, rgba(mixC([150, 200, 240], [240, 170, 220], h), .1 * aB)); g.addColorStop(1, rgba([255, 255, 255], .0)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        ctx.strokeStyle = rgba(mixC([90, 140, 200], [210, 110, 170], .5 + .5 * Math.sin(t * 2 + h * 9)), .9 * aB); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
        ctx.fillStyle = rgba([255, 255, 255], .7 * aB); ctx.beginPath(); ctx.ellipse(x - r * .38, y - r * .42, r * .16, r * .08, -.6, 0, TAU); ctx.fill();
        const ic = icons[(j + rep * 2) % icons.length], s = r * .42, c = j % 2 ? sunC : inkC; ctx.strokeStyle = rgba(c, .85 * aB); ctx.fillStyle = rgba(c, .85 * aB); ctx.lineWidth = 2.4; ctx.beginPath();
        if (ic === 'heart') { heartPath2(x, y, s * .8); ctx.fill(); }
        else if (ic === 'ecg') { ctx.moveTo(x - s, y); ctx.lineTo(x - s * .3, y); ctx.lineTo(x - s * .1, y - s * .8); ctx.lineTo(x + s * .15, y + s * .5); ctx.lineTo(x + s * .35, y); ctx.lineTo(x + s, y); ctx.stroke(); }
        else if (ic === 'arch') { ctx.moveTo(x - s * .6, y + s * .7); ctx.lineTo(x - s * .6, y - s * .1); ctx.quadraticCurveTo(x - s * .6, y - s * .8, x, y - s * .9); ctx.quadraticCurveTo(x + s * .6, y - s * .8, x + s * .6, y - s * .1); ctx.lineTo(x + s * .6, y + s * .7); ctx.stroke(); }
        else if (ic === 'star') { for (let i = 0; i < 10; i++) { const an = -PI / 2 + i * PI / 5, rr = i % 2 ? s * .35 : s * .8; ctx.lineTo(x + rr * Math.cos(an), y + rr * Math.sin(an)); } ctx.closePath(); ctx.fill(); }
        else if (ic === 'ring') { ctx.arc(x - s * .25, y, s * .45, 0, TAU); ctx.moveTo(x + s * .65, y); ctx.arc(x + s * .2, y, s * .45, 0, TAU); ctx.stroke(); }
        else if (ic === 'sun') { ctx.moveTo(x - s, y + s * .3); ctx.lineTo(x + s, y + s * .3); ctx.moveTo(x + s * .5, y + s * .3); ctx.arc(x, y + s * .3, s * .5, 0, PI, true); ctx.stroke(); }
        else { for (let i = 0; i < 5; i++) { const an = i * TAU / 5; ctx.moveTo(x, y); ctx.ellipse(x + Math.cos(an) * s * .4, y + Math.sin(an) * s * .4, s * .35, s * .2, an, 0, TAU); } ctx.fill(); }
        if (pop > 0) for (let i = 0; i < 8; i++) { const an = i * TAU / 8; glowDot(x + Math.cos(an) * r * 1.2, y + Math.sin(an) * r * 1.2, 4, [220, 230, 255], .7 * (1 - pop)); } });
    }
    if (L.key === 'cb4' && sI && sS) { // 是你向着我而来：一道彗光从橙线飞向墨线，四周的速度线一起收向笔尖
      const last = L.n[L.n.length - 1] || L.b - .3, kC = stepK(L, Math.min(t, last), 0, 1), aC = a;
      const ctrl = [lerp(sS[0], sI[0], .5), Math.min(sS[1], sI[1]) - 140, 0], cp = u => bez([sS[0], sS[1], 0], ctrl, [sI[0], sI[1], 0], u);
      if (t < last + .1) { ctx.beginPath(); for (let i = 0; i <= 24; i++) { const p = cp(Math.max(0, kC - .35 * (1 - i / 24))); i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); } ctx.strokeStyle = rgba(mixC(sunC, LIGHT, .3 * film), .95 * aC); ctx.lineWidth = 4.5 * FB; ctx.stroke(); const hp = cp(kC); glowDot(hp[0], hp[1], (34 + 16 * pl) * FB, sunC, .95 * aC); }
      const sp = ss(L.a + (L.b - L.a) * .45, last, t) * (1 - ss(last + .1, last + .6, t));
      if (sp > .01) for (let i = 0; i < 28; i++) { const an = i * TAU / 28 + hash(i) * .2, r1 = 160 + 260 * hash(i * 3.3), ph = (t * 1.6 + hash(i * 7.7)) % 1, ra = r1 * (1 - ph), rb = ra + 60;
        ctx.strokeStyle = rgba(mixC(sunC, inkC, .3 * (1 - nk)), .55 * sp * Math.sin(PI * ph)); ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(sI[0] + ra * Math.cos(an), sI[1] + ra * Math.sin(an)); ctx.lineTo(sI[0] + rb * Math.cos(an), sI[1] + rb * Math.sin(an)); ctx.stroke(); }
      const u = (t - last) / 1.1; if (u > 0 && u < 1) { ctx.beginPath(); ctx.arc(sI[0], sI[1], 6 + 80 * EO(u), 0, TAU); ctx.strokeStyle = rgba(mixC(sunC, LIGHT, .4), .8 * (1 - u)); ctx.lineWidth = 2.5 * (1 - u) + .5; ctx.stroke(); glowDot(sI[0], sI[1], 50 * (1 - u * .5), sunC, .7 * (1 - u)); }
    }
    // —— 尾声：两条线并肩同行，每个音一齐在脚下荡开一圈 ——
    if ((L.key === 'r1b' || L.key === 'r2a' || L.key === 'r2b') && t > L.a) {
      L.n.forEach(tn => { const u = (t - tn) / 1.6; if (u < 0 || u > 1 || tn < 256) return; for (const A of [HI, HS]) { const c = at3(A, tn); polyStroke(seaLoop([c[0], 0, c[2]], th => [(.2 + 1.2 * EO(u)) * Math.cos(th), (.2 + 1.2 * EO(u)) * Math.sin(th)], 40), SILVER, .55 * (1 - u), 1.1); } });
    }
  }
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
// H 升调副歌：太阳近在眼前，橙线绕日画出随鼓点起伏的日冕，墨线在倾斜的轨道上环绕
const SH = [NX, 13, ZR + 64];
function sunH(t) {
  const u = t - 84.336, th = PI / 2 + .56 * u, B = ss(95.04, 96.2, t);
  const r = 10.5 + 1.6 * B + (1.5 + 1.4 * B) * Math.min(1.4, beatEnv(t, .16)) + .4 * Math.sin(16 * th) * Math.min(1, amp('合唱', t) * 2);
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
function pairJ(t) {
  const z = zJ(t), s = sepJ(t), c = ss(120.76, 132.76, t);
  const w = ss(118, 122, t) * (1 - ss(130.5, 133.5, t)), ph = lerp(2.2, 0, c);
  const yI = 1.0 + .85 * ecgL(t) + w * .7 * Math.sin(1.3 * (t - 108.76));
  const yS = 1.0 + .85 * ecgR(t) + w * .7 * Math.sin(1.3 * (t - 108.76) + ph);
  return { ink: [NX - s + lunge(t, 0), yI, z], sun: [NX + s - lunge(t, 1), yS, z] };
}
function helixL(t) {
  const z = zJ(t), ph = PI + 3.6 * (t - 132.76) * ss(132.76, 134.5, t), R = 1.3, ax = [NX, 1.0 + .6 * ss(132.76, 136, t) + .4 * ss(140, 144.7, t) * (t - 140), z];
  const hl = ecgL(t) * .3, hr = ecgR(t) * .3;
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
function windB(t, u, v, r) { const er = [Math.cos(u), 0, Math.sin(u)]; return add(ringB(u), add(mul(er, r * Math.cos(v)), mul([0, 1, 0], r * Math.sin(v)))); }
function windA(t, u, v, r) { const er = [Math.cos(u), Math.sin(u), 0]; return add(ringA(u), add(mul(er, r * Math.cos(v)), mul([0, 0, 1], r * Math.sin(v)))); }
const meridian = (k, a, side) => { const ph = k * PI / 8 + (side ? PI : 0); return add(WC, [SPH * Math.sin(a) * Math.cos(ph), SPH * Math.cos(a), SPH * Math.sin(a) * Math.sin(ph)]); };
const MER_END = [...deepT.slice(1), 201.9];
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
    if (t < 173) { const e = wedHeads(172.289), k = E(P(t, 172.29, 173)); return { ink: lv(e.ink, heartPt(0, -1), k), sun: lv(e.sun, heartPt(0, 1), k) }; }
    if (t < 178.3) { const u = PI * E(P(t, 173, 178.3)); return { ink: heartPt(u, -1), sun: heartPt(u, 1) }; }
    const k = E(P(t, 178.3, deepT[0] - .03)), tip = heartPt(PI, 1);
    return { ink: bez(tip, add(add(WC, mul(HE1, -11)), [0, 3, 0]), NP, k), sun: bez(tip, add(add(WC, mul(HE1, 11)), [0, 3, 0]), NP, k) };
  }
  let j = bs(deepT, t); j = clamp(j, 0, 7);
  const u = E(P(t, deepT[j], MER_END[j])), a = j % 2 ? PI * (1 - u) : PI * u;
  return { ink: meridian(j, a, 0), sun: meridian(j, a, 1) };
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
function wedYaw(t) { const x = Math.max(0, t - 146); return .17 * (x - (1 - Math.exp(-x))) + .12 * Math.max(0, t - 179.7) ** 1.3 * .3; }
{ const a = .6785 * (1 - E(P(176.5, 172.3, 203))); HE1 = rotY([Math.cos(a), 0, Math.sin(a)], -wedYaw(176.5)); }
function sW(t) {
  const h = wedHeads(t), az = t < 172.3 ? -.55 + .045 * (t - 145) : .6785 * (1 - E(P(t, 172.3, 203))), back = ss(172.3, 178, t), dist = lerp(15, 27, back) - 3 * ss(190, 201, t);
  const fs = ss(172.3, 177, t);
  return st0({ ink: h.ink, sun: h.sun, cam: { p: add(WC, [dist * Math.sin(az), 2.6 + 3 * ss(151, 158, t) * (1 - back) + 5 * back - 2.5 * ss(195, 203, t), -dist * Math.cos(az)]), q: add(WC, [0, -.3 + 1.5 * back - 1.2 * ss(195, 203, t), 0]) }, so: { c: lv([NX, 5, WC[2] + 150], FILM_SUN, fs), r: lerp(8, 7, fs), o: .9 }, warm: .4, tl: 64, fog: lerp(200, 320, fs) });
}
// Q/R 余生：黎明，两支笔回到海面，并肩向着落日前行，远山在两侧掠过
const ZR0 = WC[2] + 14;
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
  return st0({ ink: pr.ink, sun: pr.sun, cam: { p: add(m, [-Rr * Math.sin(az), hh, -Rr * Math.cos(az)]), q: add(m, [0, .9 * w0 + 1.1 * b, 10 * w0 - 3 * b + 7 * c]) }, so: { c: [m[0] + 14, lerp(9, 4.6, E(k)), m[2] + 190], r: 7, o: .95 }, warm: lerp(.2, .7, k), tl: lerp(64, 40, ss(205, 210, t)), fog: 320 });
}
// S/T 回望：回到开头的构图——墨线贴海前行，主旋律的每个音在两线上同时跳动；橙线再描一次太阳
const RT = pairR(248.36), X0 = RT.ink[0], Z0 = RT.ink[2];
const sunObjT = t => ({ c: [X0 + 2.6 * clamp(t - 248.36, 0, 22.72) + 6, lerp(9, 3.6, E(P(t, 248.36, 271.08))) - 3.6 * E(P(t, 271.08, 276.2)), Z0 + 72], r: 7, d: .5 + .25 * ss(266, 272, t), o: .95 });
function inkT(t) { const u = t - 248.36; return [X0 + 2.6 * u, .05 + .75 * ecgMel(t), Z0 + 3 * Math.sin(.35 * u)]; }
function sunCirT(t) { const so = sunObjT(t), u = t - 248.36; return sunOnCircle(so, PI / 2 - TAU * u / 11.36, 1 - .08 * P(u, 0, 22) + .05 * ecgMel(t)); }
// 白头偕老：第二句起，橙线从太阳上落下来，走到墨线身旁，两条线踩着同一段旋律并肩往前
const WALK0 = 254.569, WALK1 = 256.13;
function sunWalk(t) { const i = inkT(t); return [i[0], i[1], i[2] + 1.5]; }
function sunT(t) {
  if (t < WALK0) return sunCirT(t);
  const k = E(P(t, WALK0, WALK1)); if (k >= 1) return sunWalk(t);
  const a = sunCirT(WALK0), b = sunWalk(WALK1);
  return lv(bez(a, [lerp(a[0], b[0], .5), a[1] + 1.5, lerp(a[2], b[2], .3)], b, k), sunWalk(t), k * k);
}
function sT(t) {
  const ink = t < 248.36 ? lv(pairR(t).ink, inkT(248.36), E(P(t, 244.36, 248.36))) : inkT(t);
  const sun = t < 248.36 ? lv(pairR(t).sun, sunT(248.36), E(P(t, 244.36, 248.36))) : sunT(t);
  const yw = .5 * Math.sin(.2 * (t - 248.36) + 1);
  return st0({ ink, sun, cam: { p: add(ink, [-1.5 - 9.5 * Math.sin(yw), 1.5, -9.5 * Math.cos(yw)]), q: add(ink, [3, .9, 10]) }, so: sunObjT(t), warm: lerp(.5, .8, P(t, 248, 271)), tl: 40 });
}
// U 终章：橙线从太阳一路落到海面，与墨线相遇、打一个结；镜头缓缓退远
const KP = add(inkT(271.08), [1.6, .25, 4.2]);
function sU(t) {
  const so = sunObjT(t), k = E(P(t, 271.08, 273.4));
  let ink = lv(inkT(271.08 + (t - 271.08) * .5), KP, k);
  let sun = lv(sunT(271.08 + (t - 271.08) * .5), add(KP, [0, 0, 0]), k);
  if (t > 273.4) {
    const s = t - 273.4, w = TAU / 1.25 * s * (1 - .35 * P(s, 0, 2.4)), r = .5 * (1 - ss(1.6, 2.6, s) * .4);
    ink = add(KP, [r * Math.cos(w + PI), .25 * Math.sin(w), r * Math.sin(w + PI)]);
    sun = add(KP, [r * Math.cos(w), -.25 * Math.sin(w), r * Math.sin(w)]);
  }
  const b = E(P(t, 273.8, 277.76));
  return st0({ ink, sun, cam: { p: add(KP, [-3.5 - 4 * b, 1.4 + 2.2 * b, -6.5 - 6 * b]), q: add(lv(KP, so.c, .25 + .1 * b), [0, .3, 0]) }, so, warm: .9, tl: 40 });
}

const SECT = [
  [0, 0, sA], [6.45, 1.2, sB], [23.212, 1.4, sC], [35.042, .3, sD], [46.471, 1.0, sE],
  [57.899, .72, sF], [80.05, .9, sG], [84.336, .3, sH], [105.86, .4, sI], [108.76, .5, sJ],
  [144.76, 1.4, sW], [201.24, .2, sR], [244.36, .2, sT], [271.08, .3, sU],
];
const SECTt = SECT.map(r => r[0]);
// 电影感黄昏：从婚礼过门进入，一直到回望开头时褪回宣纸
const FILM = t => ss(172.5, 178.5, t) * (1 - ss(244, 248.6, t));
function mixS(A, B, k) {
  if (Array.isArray(B)) return B.map((v, i) => lerp(A[i], v, k));
  if (typeof B === 'number') return lerp(A, B, k);
  const o = {}; for (const key in B) o[key] = A[key] === undefined ? B[key] : mixS(A[key], B[key], k); return o;
}
function stateAt(t) {
  t = clamp(t, 0, DUR);
  const i = Math.max(0, bs(SECTt, t)), [t0, d, fn] = SECT[i], cur = fn(t);
  const out = i > 0 && d > 0 && t < t0 + d ? mixS(SECT[i - 1][2](t), cur, E((t - t0) / d)) : cur;
  out.night = FILM(t); return out;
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
const flyK = t => E(P(t, 201.24, 205.2));
function wedXform(t, so) {
  const yaw = wedYaw(t), tilt = .16 * Math.sin(.13 * t) * (1 - flyK(t)), sc = 1 + .035 * drums(t), k = flyK(t), fs = so.r / SPH;
  return p => { let v = sub(p, WC); v = rotY(v, yaw); v = rotX(v, tilt); v = mul(v, sc); return k > 0 ? lv(add(WC, v), add(so.c, mul(v, fs)), k) : add(WC, v); };
}
const wedW = tau => ss(144.9, 145.7, tau) * (1 - ss(201.3, 202.6, tau));

// ---------- 由事件派生的立体元素 ----------
const RIP = []; // 水面涟漪 {t,c,R,dur,o,n,col}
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
RIP.push({ t: 273.4, c: [KP[0], 0, KP[2]], R: 6, dur: 5, o: .6, n: 4, col: 's' });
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
const BURST0 = 172.3, BURST_W = .9, PETAL_N = 44;
let PETALS_H = [];
function initPetals() {
  const nb = t => { const i = bs(beatT, t); return beatT[Math.min(beatT.length - 1, i + 1)] || t; };
  const dummy = { c: [0, 0, 0], r: 1 };
  // 心上第 u 处被笔画到的时刻（u = π·E(P(t,173,178.3)) 的反函数）
  const tOfU = u => { let lo = 0, hi = 1; for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (PI * E(m) < u) lo = m; else hi = m; } return 173 + 5.3 * lo; };
  VINE_I.forEach(V => { V.open = nb(V.t + .15); V.tb = BURST0 + BURST_W * clamp((V.t - VINE[0].t) / (VINE[VINE.length - 1].t - VINE[0].t)); });
  VINE.forEach((V, i) => {
    V.open = nb(V.t + .15); V.tb = BURST0 + BURST_W * i / Math.max(1, VINE.length - 1);
    V.pb = wedXform(V.tb, dummy)(V.p);
    for (let j = 0; j < PETAL_N; j++) {
      const id = i * PETAL_N + j, h = k => hash(id * 13.17 + k * 7.31);
      const side = h(1) < .5 ? -1 : 1, u = PI * Math.pow(h(2), .85), off = [(h(3) - .5) * .55, (h(4) - .5) * .55, (h(5) - .5) * .35];
      const T = add(heartPt(u, side), add(mul(HE1, off[0]), [0, off[1], 0])), nz = nrm(cross(HE1, [0, 1, 0]));
      const dir = nrm([h(6) - .5, h(7) - .3, h(8) - .5]);
      PETALS_H.push({ b: V.tb + .05 * h(9), p0: V.pb, T: add(T, mul(nz, off[2])), L: Math.max(V.tb + 1.2, tOfU(u) + .2 + .7 * h(10)), dir, sp: 1.6 + 2.2 * h(11), h0: h(12), h1: h(13), h2: h(14), sz: .11 + .07 * h(15), shade: (id * 7) % 3 });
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

// 互相绕圈时带出的线上长出玫瑰：橙线每隔一小段开一朵，墨线上长叶
const VINE = [];
{
  let k = 0;
  for (let tau = 151.3; tau < 172.1; tau += .95, k++) {
    const p = at3(HS, tau), o = Math.floor(tau * RATE) * 3, n = [NSN[o], NSN[o + 1], NSN[o + 2]], out = sub(p, WC);
    const ax = nrm(dot(n, out) < 0 ? mul(n, -1) : n), tg = nrm(sub(at3(HS, tau + .02), at3(HS, tau - .02)));
    VINE.push({ t: tau, p, ax, u: nrm(cross(ax, tg)), v: tg, s: .34 + .14 * hash(k * 3.1) + .1 * (k % 3 === 0), ph: hash(k * 7.7) * TAU, kind: 0 });
  }
}
// 墨线上开蓝黑色的鸢尾，和橙线上的玫瑰错开半拍
const VINE_I = [];
{
  let k = 0;
  for (let tau = 151.77; tau < 172.1; tau += .95, k++) {
    VINE_I.push({ t: tau, p: at3(HI, tau), s: .3 + .12 * hash(k * 5.9 + 2) + .08 * (k % 3 === 1), ph: hash(k * 3.3 + 9) * TAU, kind: 1 });
  }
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

// ---------- 渲染 ----------
const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
let scale = 1, ox = 0, oy = 0, dpr = 1, paper, night, CLOUD = [];
function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function buildTextures() {
  const pw = Math.round(W * scale * dpr), ph = Math.round(H * scale * dpr);
  paper = mkCanvas(pw, ph); const p = paper.getContext('2d');
  p.fillStyle = '#efe8da'; p.fillRect(0, 0, pw, ph);
  const id = p.getImageData(0, 0, pw, ph), d = id.data;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < d.length; i += 4) { const n = (rnd() - .5) * 10; d[i] += n; d[i + 1] += n; d[i + 2] += n * .9; }
  p.putImageData(id, 0, 0);
  p.globalAlpha = .05; p.strokeStyle = '#8a7a60';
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
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2.5);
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
uniform vec2 uRes, uOff; uniform float uK, uFF, uT, uFlare, uFade;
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
    c = mix(c, cc, m * .85);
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
    float disc = 1. - smoothstep(sr * .97, sr * 1.01, ang);
    vec3 dc = mix(vec3(3.2, 1.55, .55), vec3(2.4, .62, .2), smoothstep(0., sr, ang) * .8 + .3 * (1. - smoothstep(0., .04, s.y)));
    col = mix(col, dc, disc);
    col += vec3(2., .9, .4) * exp(-ang / (sr * (1.2 + 3. * uFlare))) * (.25 + 2.5 * uFlare);
    float hb = exp(-abs(d.y) * 220.) * .35; col += vec3(1.3, .55, .3) * hb * (.4 + .6 * pow(max(dot(normalize(vec3(d.x, 0, d.z)), normalize(vec3(s.x, 0, s.z))), 0.), 6.));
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
    vec3 deep = vec3(.025, .03, .075) + vec3(.16, .06, .06) * exp(-abs(d.y) * 6.);
    vec3 rc = sky(r, s, true);
    col = mix(deep, rc, clamp(fres, 0., 1.));
    float sp = pow(max(dot(r, s), 0.), 900.) * 60. + pow(max(dot(r, s), 0.), 120.) * 4.;
    vec2 gq = p.xz * 3.1; float gn = vn(mat2(.8, .6, -.6, .8) * gq * vec2(1., 2.6) + uT * .9) * vn(mat2(.6, -.8, .8, .6) * gq * vec2(1.3, 3.1) - uT * 1.1);
    float gk = smoothstep(.0, .5, lod * lod * 2.), glint = mix(.12, smoothstep(.25, .7, gn), gk) * pow(max(dot(r, s), 0.), 30.) * 3.6;
    col += vec3(2.2, 1.15, .55) * (sp + glint) * (.6 + .4 * lod);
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
  const U = {}; for (const n of ['uRes', 'uOff', 'uK', 'uFF', 'uT', 'uFlare', 'uFade', 'uP', 'uF', 'uR', 'uU', 'uSun', 'uCr', 'uSr', 'uSunR', 'uSunV', 'uSunS']) U[n] = gl.getUniformLocation(pr, n);
  let on = true, gdpr = 1;
  return {
    clear() { if (!on) return; gl.viewport(0, 0, glc.width, glc.height); gl.clearColor(.055, .051, .047, 1); gl.clear(gl.COLOR_BUFFER_BIT); on = false; },
    draw(t, so, nk, flare) {
      on = true;
      const k = scale * gdpr, vx = Math.round(ox * gdpr), vw = Math.round(W * k), vh = Math.round(H * k), vy = glc.height - Math.round(oy * gdpr) - vh;
      gl.viewport(0, 0, glc.width, glc.height); gl.clearColor(.055, .051, .047, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.viewport(vx, vy, vw, vh);
      gl.uniform2f(U.uOff, vx, vy); gl.uniform1f(U.uK, k); gl.uniform1f(U.uFF, FF); gl.uniform1f(U.uT, t);
      gl.uniform1f(U.uFlare, flare); gl.uniform1f(U.uFade, nk);
      gl.uniform3fv(U.uP, CAM.p); gl.uniform3fv(U.uF, CAM.f); gl.uniform3fv(U.uR, CAM.r); gl.uniform3fv(U.uU, CAM.u);
      gl.uniform1f(U.uCr, CAM.cr); gl.uniform1f(U.uSr, CAM.sr); gl.uniform3fv(U.uSun, so.c); gl.uniform1f(U.uSunR, so.r);
      const q = proj(so.c); let v = 0;
      if (q) { const m = Math.min(q[0] + 200, W + 200 - q[0], q[1] + 200, H + 200 - q[1]); v = clamp(m / 300) * (1 + 1.6 * flare); }
      gl.uniform2f(U.uSunS, q ? q[0] : -1e4, q ? q[1] : -1e4); gl.uniform1f(U.uSunV, v);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    resize(cw, ch) { gdpr = Math.min(dpr, 1.5); glc.width = Math.round(cw * gdpr); glc.height = Math.round(ch * gdpr); on = true; }
  };
})();
const INK = [38, 34, 33], INKN = [214, 220, 234], SUN = [196, 70, 44], SUNN = [220, 72, 74], GOLD = [196, 150, 78], GOLDN = [238, 204, 140], SILV = [150, 156, 166], SILVN = [218, 226, 240];
// 统一色板：绸带每种颜色只在同一色相里变明暗，避免两面色差
const PAL_SUN = [[148, 46, 28], [196, 70, 44], [222, 104, 68]], PAL_SUNN = [[118, 22, 36], [204, 56, 64], [244, 128, 116]];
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
const ATT = [[0, 35.042, 35.042], [248.36, 254.569, 1e9]];
const attEnd = tau => { for (const [a, b, e] of ATT) if (tau >= a && tau < b) return e; return 0; };
// 绸带：全片从第一段主歌开始慢慢展开；笔尖后面先是一小段素线，再渐渐变宽
// 绸带只在画教堂拱门时出现，其余时间是原来的线
const ribbonOn = tau => ss(58.0, 59.8, tau) * (1 - ss(78.6, 80.05, tau));
function gather(G, A, NA, t, tl, startTau, xf, att, RW) {
  const i1 = Math.floor(t * RATE), i0 = Math.max(Math.ceil(startTau * RATE), Math.floor((t - tl) * RATE), 0);
  let n = 0;
  for (let i = i0; i <= i1 + 1 && n < MAXG; i++) {
    const last = i === i1 + 1, tau = last ? t : i / RATE;
    if (tau < startTau) continue;
    let w = last ? at3(A, t) : [A[i * 3], A[i * 3 + 1], A[i * 3 + 2]];
    let nv = last ? at3(NA, t) : [NA[i * 3], NA[i * 3 + 1], NA[i * 3 + 2]];
    let am = 1;
    // 飞进落日之后，婚礼段的笔迹不再回到原处
    if (!xf && t > 205 && t < 262 && tau > 144.5 && tau < 202.6) am = 0;
    // 开始织浑天仪时，互相缠绕的线圈慢慢淡去，只留两枚交扣的素圈和爱心
    if (tau > 150.05 && tau < 172.95) am *= 1 - ss(178.3, 181.8, t);
    // 飞进落日：整套婚礼笔迹一路缓缓淡去，不再一下消失
    if (tau > 144.5 && tau < 202.6) am *= 1 - ss(203.2, 206.9, t);
    if (xf) {
      const rk = roseK(t, tau); if (rk > 0) { const s = (tau - RS0) / (RS1 - RS0); w = lv(w, A === HS ? roseBloom(s) : roseStem(s), rk); }
      const k = wedW(tau); if (k > 0) { const a = xf(w), b = xf(add(w, nv)); w = lv(w, a, k); nv = lv(nv, sub(b, a), k); am *= 1 - .7 * ss(.25, 1, flyK(t)) * k; }
    }
    if (A === HI && tau > 19 && tau < 23.5 && w[1] < 0) am *= .3 + .7 * clamp(1 + w[1] / .25);
    if (A === HS && tau > 248.36 && tau < WALK0) am *= 1 - ss(WALK1, WALK1 + 3, t);
    if (tau > 201.2 && tau < 203.2 && t > 205) am *= 1 - ss(205.5, 212.5, t);
    if (att) { const e = attEnd(tau); if (e) { const c1 = at3(SCN, Math.min(t, e)), c0 = at3(SCN, tau); w = [w[0] + c1[0] - c0[0], w[1] + c1[1] - c0[1], w[2] + c1[2] - c0[2]]; } }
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
let CORE_TAU = null;
function drawCore(G, colr, wW, minPx) {
  for (let i = 1; i < G.n; i++) {
    if (!G.ok[i] || !G.ok[i - 1]) continue;
    if (CORE_TAU && (G.tau[i] < CORE_TAU[0] || G.tau[i] > CORE_TAU[1])) continue;
    const o = i * 3, p = o - 3; if (!onScreen(G.C[p], G.C[p + 1], G.C[o], G.C[o + 1])) continue;
    let wpx = wW * FF / G.C[o + 2], a = G.fa[i];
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
    // 落到心上的花瓣变成一颗颗朝向镜头的小爱心：大心转到侧面时，看到的仍是小爱心
    const m = ss(.55, 1, k);
    if (m < 1) {
      ctx.fillStyle = rgba(c, .95 * a * (1 - m)); ctx.beginPath(); ctx.ellipse(0, 0, px, px * .62 * flip, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba(mixC(c, LIGHT, .45), .55 * a * (1 - m)); ctx.beginPath(); ctx.ellipse(-px * .25, -px * .12 * flip, px * .45, px * .22 * flip, 0, 0, TAU); ctx.fill();
    }
    if (m > 0) {
      ctx.rotate(-spin + (q.h0 - .5) * .5 * (1 - m * .6)); const hs = px * (.9 + .25 * m) * (1 + .1 * drums(t)) * (.8 + .4 * m * q.h2);
      heartPath(hs); ctx.fillStyle = rgba(c, .97 * a * m); ctx.fill(); ctx.strokeStyle = rgba(mixC(c, PC[0], .6), .7 * a * m); ctx.lineWidth = .6; ctx.stroke();
      ctx.fillStyle = rgba(mixC(c, LIGHT, .55), .6 * a * m); ctx.beginPath(); ctx.ellipse(-hs * .32, -hs * .28, hs * .2, hs * .12, -.6, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
  // 铺好的心在黄昏里透光
  if (nk > .02 && t > 174) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const gl = nk * ss(174, 179, t) * (1 - ss(.65, 1, fk)) * (.55 + .25 * drums(t));
    for (const [s, q, dt, landed] of list) { if (!landed || (q.shade !== 2)) continue; const r = clamp(FF * .35 / s[2], 4, 26), g = ctx.createRadialGradient(s[0], s[1], 0, s[0], s[1], r); g.addColorStop(0, rgba([255, 150, 120], .22 * gl)); g.addColorStop(1, rgba([255, 150, 120], 0)); ctx.fillStyle = g; ctx.fillRect(s[0] - r, s[1] - r, 2 * r, 2 * r); }
    ctx.restore();
  }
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
  const i1 = bs(PULSEt, t);
  ctx.save(); ctx.shadowColor = rgba(colr, .9); ctx.shadowBlur = 10 * scale * dpr;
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
  const wh = .55 * ss(WALK1, 268, t), inkC = mixC(mixC(INK, INKN, nk), [138, 142, 150], wh), sunC = mixC(mixC(SUN, SUNN, nk), [176, 150, 150], wh * 1.1), goldC = mixC(GOLD, GOLDN, nk), silvC = mixC(SILV, SILVN, nk);
  const film = GLX ? nk : 0, flare = Math.max(.8 * ss(178, 182, t), ss(204.2, 205.3, t) * (1 - ss(205.5, 208.5, t)));
  if (GLX) { if (film > .001) GLX.draw(t, st.so, 1, flare); else GLX.clear(); }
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
      for (const [z, x, y, sw, k, h] of list) { ctx.globalAlpha = amt * .3 * clamp((z - 18) / 40) * clamp(1.35 - z / 430); ctx.drawImage(CLOUD[k], x - sw / 2, y - sw * .21, sw, sw * .43); }
      ctx.globalAlpha = 1;
    }
  }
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
  const xf = (t > 144.5 && t < 207) ? wedXform(tt, st.so) : null;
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
      const gg = ctx.createLinearGradient(0, s[1] - sz * .8, 0, s[1] + sz * .6); gg.addColorStop(0, rgba([214, 104, 66], a)); gg.addColorStop(1, rgba(FL, a * fl));
      ctx.fillStyle = gg; ctx.beginPath(); ctx.moveTo(s[0] - sz * .42, s[1] - sz * .7); ctx.quadraticCurveTo(s[0], s[1] - sz * .9, s[0] + sz * .42, s[1] - sz * .7); ctx.lineTo(s[0] + sz * .32, s[1] + sz * .55); ctx.lineTo(s[0] - sz * .32, s[1] + sz * .55); ctx.closePath(); ctx.fill();
    }
    const ba = vis * ss(215.6, 218, t) * (1 - ss(240, 244, t));
    if (ba > .01) {
      const m = midR(Math.max(t, 202.957));
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const B of BIRDS) {
        const tb = t - 215.6, c = add(m, [B.o[0] + 1.2 * Math.sin(.4 * tb + B.ph), B.o[1] + .5 * Math.sin(.6 * tb + B.ph), B.o[2] + B.sp * tb * 1.6 - 6]);
        const s = proj(c); if (!s || s[2] < 2) continue;
        const fp = TAU * (t - beatT[Math.max(0, bs(beatT, t))]) / .81, glide = .5 + .5 * Math.sin(.9 * t + B.ph), fl = Math.sin(fp + B.ph) * (1 - .7 * glide);
        const tip = sd => add(c, [sd * .95, .38 * fl - .05, -.18]), el = sd => add(c, [sd * .42, .14 * fl + .08, -.04]);
        const P5 = [tip(-1), el(-1), c, el(1), tip(1)].map(v => proj(v)); if (P5.some(v => !v)) continue;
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
  // 教堂的光束
  {
    const a = ss(58.6, 61, t) * (1 - ss(79.5, 81, t)) * Math.min(1, amp('合唱', t) * 2 + .25);
    if (a > .01) for (let i = 0; i < 26; i++) { const u = i / 25, end = [NX - 3 + 6 * u, 0, ZR - 6 - 22 * hash(i + 40)]; const s0 = proj(add(ROSE, [(u - .5) * 2, 0, 0])), s1 = proj(end); if (!s0 || !s1) continue; const sh = .5 + .5 * Math.sin(t * 1.7 + i * 2.1); const g = ctx.createLinearGradient(s0[0], s0[1], s1[0], s1[1]); g.addColorStop(0, rgba(sunC, .16 * a * sh)); g.addColorStop(1, rgba(sunC, 0)); ctx.strokeStyle = g; ctx.lineWidth = 1 + 3 * sh; ctx.beginPath(); ctx.moveTo(s0[0], s0[1]); ctx.lineTo(s1[0], s1[1]); ctx.stroke(); }
  }
  // 黄昏海面上：两条线发出荧光（叠加混合的宽柔光 + 笔尖光点 + 余生段沿线飘起的光粒）
  if (film > .02) {
    const GS = [255, 132, 96], GI = [150, 200, 255];
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = .5 * film; ctx.shadowBlur = 16 * scale * dpr;
    ctx.shadowColor = rgba(GS, 1); drawCore(G_S, GS, .11, 5);
    ctx.shadowColor = rgba(GI, 1); drawCore(G_I, GI, .1, 4.5);
    ctx.shadowBlur = 0; ctx.globalAlpha = .55 * film; drawCore(G_S, mixC(GS, LIGHT, .5), .04, 2.2); drawCore(G_I, mixC(GI, LIGHT, .5), .035, 2);
    // 两枚交扣的素圈：缠绕的线圈淡去后，它们亮起来
    const rg = film * ss(178.3, 182, t) * (1 - ss(203.2, 206.9, t)) * (.85 + .15 * drums(t));
    if (rg > .01) {
      CORE_TAU = [145.0, 150.05]; ctx.shadowBlur = 22 * scale * dpr;
      ctx.globalAlpha = .75 * rg; ctx.shadowColor = rgba(GS, 1); drawCore(G_S, GS, .16, 6); ctx.shadowColor = rgba(GI, 1); drawCore(G_I, GI, .16, 6);
      ctx.shadowBlur = 0; ctx.globalAlpha = .8 * rg; drawCore(G_S, mixC(GS, LIGHT, .7), .05, 2.6); drawCore(G_I, mixC(GI, LIGHT, .7), .05, 2.6);
      CORE_TAU = null;
    }
    ctx.globalAlpha = film;
    for (const [A, c] of [[HS, GS], [HI, GI]]) {
      let h = at3(A, tt); if (xf) { const k1 = wedW(tt); h = lv(h, xf(h), k1); }
      const q = proj(h); if (q) { const r = clamp(.9 * FF / q[2], 10, 46), g = ctx.createRadialGradient(q[0], q[1], 0, q[0], q[1], r); g.addColorStop(0, rgba(mixC(c, LIGHT, .7), .9)); g.addColorStop(.25, rgba(c, .45)); g.addColorStop(1, rgba(c, 0)); ctx.fillStyle = g; ctx.fillRect(q[0] - r, q[1] - r, 2 * r, 2 * r); }
    }
    const fa = film * ss(203, 206, t);
    if (fa > .01) for (const [A, c, sd] of [[HS, GS, 1], [HI, GI, 2]]) for (let k = 0; k < 70; k++) {
      const tau = Math.floor(tt * 12) / 12 - k / 12, age = tt - tau, h = hash(Math.round(tau * 12) * 7.3 + sd); if (h < .35) continue;
      const p0 = at3(A, tau), q = proj([p0[0] + .5 * Math.sin(age * 1.3 + h * 20), p0[1] + age * (.12 + .2 * h), p0[2] + .5 * Math.cos(age * 1.1 + h * 30)]); if (!q) continue;
      const a = fa * (1 - age / 6) * ss(0, .3, age) * (.5 + .5 * Math.sin(t * 6 + h * 40)); if (a < .02) continue;
      const r = clamp(.06 * FF / q[2], 1, 3.2); ctx.fillStyle = rgba(mixC(c, LIGHT, .5), a); ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  // 主笔迹：先画两条芯线（只在笔尖附近可见），再把两条绸带按远近一起画
  ctx.save(); ctx.shadowColor = rgba(sunC, .5 + .4 * nk); ctx.shadowBlur = (6 + 10 * nk) * scale * dpr;
  drawCore(G_S, sunC, .024, 1.6);
  ctx.restore();
  if (nk > .05) { ctx.save(); ctx.shadowColor = rgba(INKN, .6 * nk); ctx.shadowBlur = 10 * nk * scale * dpr; }
  drawCore(G_I, inkC, .022, 1.1);
  if (nk > .05) ctx.restore();
  pushRibbon(G_S, ribbonPal(...[0, 1, 2].map(i => mixC(PAL_SUN[i], PAL_SUNN[i], nk))));
  pushRibbon(G_I, ribbonPal(...[0, 1, 2].map(i => mixC(PAL_INK[i], PAL_INKN[i], nk))));
  flushRibbons();
  // 线上长出的小玫瑰：贴图，始终朝向镜头；先是花苞，一秒多开成盛开的样子
  if (t > 151.3 && t < 207) {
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
  if (t > BURST0 - .1 && t < 207) drawPetals(t, xf, nk);
  drawBeads(G_I, BEADS_I, tt, inkC, goldC); drawBeads(G_S, BEADS_S, tt, sunC, goldC);
  drawPulses(G_I, tt, goldC); drawPulses(G_S, tt, mixC(sunC, LIGHT, .5));
  // ===== 分段加料 =====
  // 日晕针脚：太阳外圈一圈缓缓转动的虚线
  {
    const a = so.o * (ss(3, 6, t) * (1 - ss(33.5, 35.5, t)) + ss(249, 252, t) * (1 - ss(272, 274, t)));
    const sc2 = proj(so.c);
    if (a > .02 && sc2) {
      const R = FF * so.r / sc2[2];
      ctx.save(); ctx.setLineDash([R * .07, R * .09]); ctx.lineDashOffset = -t * R * .12; ctx.strokeStyle = rgba(sunC, .55 * a); ctx.lineWidth = 1.1;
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
      const fills = bellT.filter(b => b > 58 && b < 81 && b <= t);
      const PAL = [[186, 66, 46], [206, 146, 70], [164, 84, 80], [214, 112, 66], [176, 126, 86], [196, 92, 58], [150, 104, 96], [222, 168, 96]];
      fills.forEach((tb, j) => {
        const lobe = (j * 3) % 8, pts = [];
        for (let m = 0; m <= 16; m++) { const th = lobe * PI / 4 - PI / 8 + m / 16 * PI / 4, r = 2.4 * (.28 + .72 * Math.abs(Math.cos(4 * th))); pts.push(proj([ROSE[0] + r * Math.cos(th + PI / 2), ROSE[1] + r * Math.sin(th + PI / 2), ROSE[2]])); }
        const c0 = proj(ROSE); if (!c0 || pts.some(p => !p)) return;
        const fl = Math.exp(-(t - tb) / .5);
        ctx.beginPath(); ctx.moveTo(c0[0], c0[1]); pts.forEach(p => ctx.lineTo(p[0], p[1])); ctx.closePath();
        ctx.fillStyle = rgba(mixC(PAL[j % 8], LIGHT, .45 * fl), (.38 + .35 * fl) * ca); ctx.fill();
      });
    }
  }
  // 双向奔赴：每一拍在两条线之间搭一根梯级，心跳同步之后一齐亮起来
  if (t > 120 && t < 160) {
    const j1 = bs(beatT, t);
    for (let j = j1; j >= 0; j--) {
      const tb = beatT[j]; if (tb < 120.76) break; if (tb > 132.5 || t - tb > 18) continue;
      const a = proj(at3(HI, tb)), b = proj(at3(HS, tb)); if (!a || !b) continue;
      const sync = ss(128, 132, tb), fl = Math.exp(-(t - tb) / .4), age = (1 - ss(12, 18, t - tb)) * (1 - ss(132.3, 133.8, t)); // 两线开始盘旋就收起梯子
      const g = ctx.createLinearGradient(a[0], a[1], b[0], b[1]); g.addColorStop(0, rgba(inkC, .55 * age)); g.addColorStop(.5, rgba(goldC, (.35 + .5 * sync + .4 * fl) * age)); g.addColorStop(1, rgba(sunC, .55 * age));
      ctx.strokeStyle = g; ctx.lineWidth = Math.max(.8, Math.min(3, .035 * FF / a[2])) * (1 + fl); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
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
  if (t > 179.6 && t < 204) {
    const a = 1 - ss(201.6, 203.4, t);
    deepT.forEach((tb, j) => {
      const done = P(t, MER_END[j] - .2, MER_END[j] + .8); if (done <= 0) return;
      const pts = []; for (let i = 0; i <= 96; i++) { const q = i / 96 * TAU; pts.push(add(WC, [SPH * Math.sin(q) * Math.cos(j * PI / 8), SPH * Math.cos(q), SPH * Math.sin(q) * Math.sin(j * PI / 8)])); }
      ctx.save(); ctx.shadowColor = rgba(goldC, .9 * a); ctx.shadowBlur = 16 * scale * dpr;
      poly3(pts.map(xf || (p => p)), goldC, .55 * a * done * (.7 + .3 * Math.exp(-(t - MER_END[j]) / 1.5)), .035); ctx.restore();
    });
  }
  drawLyricFX(t, st, nk, film, inkC, sunC, goldC, silvC, xf);
  // 笔尖：像穿线的针
  for (const [A, colr, st0t] of [[HI, inkC, 0], [HS, sunC, 3.0]]) {
    if (t < st0t + .2 || t > 276.5) continue;
    let h = at3(A, tt), h0 = at3(A, tt - .06); if (xf) { const k1 = wedW(tt); h = lv(h, xf(h), k1); h0 = lv(h0, xf(h0), k1); }
    const dir = sub(h, h0), dl = len(dir); if (dl < 1e-4) continue;
    const tip = add(h, mul(dir, .5 / dl)), a = proj(h), b = proj(tip); if (!a || !b) continue;
    const g = ctx.createLinearGradient(a[0], a[1], b[0], b[1]); g.addColorStop(0, rgba([150, 150, 156], .9)); g.addColorStop(1, rgba([200, 200, 206], .1));
    ctx.strokeStyle = g; ctx.lineWidth = Math.max(.8, Math.min(3, .028 * FF / a[2])); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    ctx.fillStyle = rgba(colr, .95); ctx.beginPath(); ctx.arc(a[0], a[1], Math.max(1.2, Math.min(4, .03 * FF / a[2])), 0, TAU); ctx.fill();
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
  [179.9, 190.9, ['山无陵', '江水为竭', '冬雷震震', '夏雨雪', '天地合', '乃敢与君绝'], '《上邪》'],
  [191.3, 200.9, ['只愿君心似我心', '定不负相思意'], '李之仪'],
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
const STREAM = true, AUD = '../sunset/audio.mp4';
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
    go.disabled = false; go.textContent = '播 放'; return;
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
function frame() {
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
  for (const k in sec) for (const [a, b] of LYR_SLOTS[k]) {
    const L = sec[k], n = L.length;
    L.forEach((s, i) => out.push([i ? snap(a + (b - a) * i / n) : a, 0, s]));
    if (out.length) out[out.length - 1][1] = b;
  }
  timed.sort((x, y) => x[0] - y[0]);
  timed.forEach((r, i) => out.push([r[0], i + 1 < timed.length ? Math.min(timed[i + 1][0], r[0] + 12) : r[0] + 8, r[1]]));
  out.sort((x, y) => x[0] - y[0]);
  for (let i = 0; i < out.length; i++) if (!out[i][1]) out[i][1] = out[i + 1] ? out[i + 1][0] : out[i][0] + 6;
  // 行与行之间的段落末尾，最多再停留 3 秒
  for (let i = 0; i < out.length; i++) { const nx = out[i + 1] ? out[i + 1][0] : 1e9; out[i][1] = Math.min(Math.max(out[i][1], out[i][0] + 1.2), nx, out[i][0] + 14); }
  return out;
}
function setLyrics(txt) { LYR = parseLyrics(txt); lastT = -1; return LYR.length; }

function vtext(c, str, x, y, size, colr, a, font, gap = 1.22) {
  const wm = font.match(/^(\d{3}) (.*)$/); c.font = wm ? `${wm[1]} ${size}px ${wm[2]}` : `${size}px ${font}`; c.fillStyle = rgba(colr, a); c.textAlign = 'center'; c.textBaseline = 'middle';
  [...str].forEach((ch, i) => { if ('，,、。 '.includes(ch)) { if (ch !== ' ') c.fillText('，', x + size * .3, y + i * size * gap - size * .25); } else c.fillText(ch, x, y + i * size * gap); });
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
    const fin = ss(a - .15, a + .45, t), fout = 1 - ss(b + .5, b + 1.2, t);
    const shift = E(P(t, b - .1, b + .5)) * (j < i ? 1 : 0);
    const alpha = fin * fout * (1 - .62 * shift); if (alpha < .01) continue;
    const sz = s.length > 14 ? 26 : 30;
    vtext(c, s, x0 - 56 * shift, y0, sz, tc, alpha * .95, '700 ' + SERIF, 1.3);
    // 这一句正在唱：红点沿着字往下走
    if (t >= a && t < b) { const k = P(t, a, b); c.fillStyle = rgba(SUN, .85 * alpha); c.beginPath(); c.arc(x0 + sz * .82, y0 + k * (s.length - 1) * sz * 1.3, 2.6, 0, TAU); c.fill(); }
  }
}
function drawTitle(c, a) {
  vtext(c, '落日亲吻银光海', 470, 200, 74, [43, 40, 44], a, BRUSH, 1.08); seal(c, 400, 760, 62, a * .95);
}
function drawText(c, t, st) {
  const tc = mixC([58, 52, 48], [250, 242, 230], st.night);
  c.save(); if (st.night > .01) { c.shadowColor = `rgba(46,22,30,${.6 * st.night})`; c.shadowBlur = 7 * scale * dpr; }
  if (LYR.length) { drawLyrics(c, t, tc); drawPoems(c, t, tc, POEM_GAPS); }
  else drawPoems(c, t, tc, TEXT);
  c.restore();
  const ta = (1 - ss(5.2, 6.3, t)) * ss(.4, 1.6, t);
  if (ta > .01) drawTitle(c, ta);
  const fa = ss(273.2, 276, t);
  if (fa > .01) drawTitle(c, fa);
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
