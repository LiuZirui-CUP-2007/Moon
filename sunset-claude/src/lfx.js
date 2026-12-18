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
