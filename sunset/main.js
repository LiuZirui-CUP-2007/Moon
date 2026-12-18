// 《落日亲吻银光海》圆满版 · 实时线条动画
// 画面是时间 t（秒，音频第一个有效采样为 0）的纯函数：render(t)。
// 时间轴来自 data.js（由 音乐卡点.json 与 乐器分轨峰值.json 压缩而来）。
{
const S = window.SCORE;
const W = 1920, H = 1080, HY = 640, N = 640, DUR = S.dur;
const PI = Math.PI, TAU = PI * 2;

// ---------- 基础工具 ----------
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const lerp = (a, b, k) => a + (b - a) * k;
const P = (t, a, b) => clamp((t - a) / (b - a));
const E = k => k < .5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
const EO = k => 1 - (1 - k) ** 3;
const ss = (a, b, t) => { const k = P(t, a, b); return k * k * (3 - 2 * k); };
const hash = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const gauss = (x, w) => Math.exp(-((x / w) ** 2));
const backOut = k => { const c = 1.9; return 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2; };
function bs(arr, t) { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m] <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; }

// ---------- 音乐数据 ----------
const col = (rows, i = 0) => rows.map(r => r[i]);
const peaks = {}; for (const k in S.peaks) peaks[k] = Float32Array.from(S.peaks[k], v => (v / 255) ** 2);
function amp(name, t) {
  const p = peaks[name]; if (!p) return 0;
  const x = t / S.bin - .5, i = Math.floor(x), f = x - i;
  const a = p[clamp(i, 0, p.length - 1)], b = p[clamp(i + 1, 0, p.length - 1)];
  return lerp(a, b, f);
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
const hbRows = side => S.hb.filter(r => r[2] === side);
const hb0 = hbRows(''), hbLr = hbRows('L'), hbRr = hbRows('R');
const hbC = mkEnv(col(hb0), hb0.map(r => r[1] ? 1 : .55));
const hbL = mkEnv(col(hbLr), hbLr.map(r => r[1] ? 1 : .55));
const hbR = mkEnv(col(hbRr), hbRr.map(r => r[1] ? 1 : .55));
const beatT = col(S.beat), beatEnv = mkEnv(beatT);
const barT = S.beat.filter(r => r[1]).map(r => r[0]), barEnv = mkEnv(barT);
const bdT = col(S.bd), bdEnv = mkEnv(bdT, S.bd.map(r => r[1] / 127));
const accDrum = S.acc.filter(r => r[1] === 0), accCym = S.acc.filter(r => r[1] === 1);
const drumEnv = mkEnv(col(accDrum), accDrum.map(r => r[2] / 127));
const cymEnv = mkEnv(col(accCym));
const bellT = col(S.bell), bellEnv = mkEnv(bellT);
const deepT = col(S.deep);
const melEnv = mkEnv(col(S.mel), S.mel.map(r => r[2] / 100));
const walkEnv = mkEnv(col(S.walk), S.walk.map(r => r[2] / 100));
const mbEnv = mkEnv(col(S.mb), S.mb.map(r => r[2] / 100));
const fireBeats = beatT.filter(t => t >= 80 && t < 84.3);
const drums = t => bdEnv(t, .22) + drumEnv(t, .3);

// ---------- 几何 ----------
function resample(p, n = N) {
  const m = p.length, out = new Array(n);
  if (m < 2) { const q = p[0] || [W / 2, H / 2]; for (let k = 0; k < n; k++) out[k] = [q[0], q[1]]; return out; }
  const cum = new Float64Array(m);
  for (let i = 1; i < m; i++) cum[i] = cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  const L = cum[m - 1];
  if (L < 1e-6) { for (let k = 0; k < n; k++) out[k] = [p[0][0], p[0][1]]; return out; }
  let j = 0;
  for (let k = 0; k < n; k++) {
    const s = L * k / (n - 1);
    while (j < m - 2 && cum[j + 1] < s) j++;
    const seg = cum[j + 1] - cum[j], u = seg > 0 ? (s - cum[j]) / seg : 0;
    out[k] = [lerp(p[j][0], p[j + 1][0], u), lerp(p[j][1], p[j + 1][1], u)];
  }
  return out;
}
const samp = (n, f) => { const a = new Array(n); for (let i = 0; i < n; i++) a[i] = f(i / (n - 1)); return a; };
const arc = (cx, cy, rx, ry, a0, a1, n = 200, rot = 0) => samp(n, u => {
  const a = lerp(a0, a1, u), x = rx * Math.cos(a), y = ry * Math.sin(a);
  return [cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)];
});
const quad = (p0, p1, p2, n = 80) => samp(n, u => { const v = 1 - u; return [v * v * p0[0] + 2 * v * u * p1[0] + u * u * p2[0], v * v * p0[1] + 2 * v * u * p1[1] + u * u * p2[1]]; });
const cat = (...a) => [].concat(...a);
// 太阳轮廓：完全在海平线上方时画整圆（从底部起笔），否则只画海面以上的弧
function sunArc(cx, cy, r, hy, n = 220) {
  if (r < .5) return [[cx, cy]];
  if (cy + r <= hy) return arc(cx, cy, r, r, PI / 2, PI / 2 + TAU, n);
  const al = Math.asin(clamp((hy - cy) / r, -1, 1));
  return arc(cx, cy, r, r, PI - al, TAU + al, n);
}
function sea(t, y, a, x0 = -60, x1 = W + 60, extra) {
  return samp(360, u => {
    const x = lerp(x0, x1, u);
    let yy = y + a * (Math.sin(x * .006 + t * .7) * .6 + Math.sin(x * .017 - t * 1.1) * .3 + Math.sin(x * .041 + t * 1.9) * .1);
    if (extra) yy += extra(x);
    return [x, yy];
  });
}
// 心电式双脉冲包形
const ecg = (d, w) => gauss(d, w) * Math.cos(d / w * 2.4);
const line = (p, a = 0, b = 1, w = 2.4, o = 1, gl = 0) => ({ p: resample(p), a, b, w, o, gl });

function base() {
  return {
    ink: null, sun: null,
    disc: { x: 1380, y: HY, r: 0, o: 0 },
    hy: HY, layers: 0, lwave: 2, hz: 0, night: 0, warm: 0, dim: 0, glow: 0, refl: .32,
    cam: { z: 1, x: 0, y: 0 },
    anchor: { x: 960, y: HY },
    echoS: { n: 0, o: 0, rot: 0, sc: 0, cx: 960, cy: 540 },
    echoI: { n: 0, o: 0, rot: 0, sc: 0, cx: 960, cy: 540 },
    tips: 0, fade: 1,
  };
}

// ---------- 分镜（每个函数只依赖 t） ----------
function sIntro(t) {
  const s = base();
  s.ink = line(sea(t, HY, 2.5), 0, E(P(t, .25, 6.1)), 2.4);
  const r = lerp(0, 30, E(P(t, 2.6, 6.4)));
  s.sun = line(sunArc(1380, HY + 4, r, HY), 0, E(P(t, 2.9, 6.4)), 2.2, P(t, 2.6, 3.4));
  s.disc = { x: 1380, y: HY + 4, r, o: 0 };
  s.anchor = { x: 1380, y: HY };
  s.glow = .08 * P(t, 3, 6);
  return s;
}
function sunEarly(t, cy, r, wob = 0) {
  const pts = sunArc(1380, cy, r, HY);
  if (wob > 0) for (let i = 0; i < pts.length; i++) {
    const a = i / pts.length * TAU;
    pts[i][0] += wob * Math.sin(a * 7 + t * 23); pts[i][1] += wob * Math.cos(a * 5 - t * 19);
  }
  return pts;
}
function sV1(t) {
  const s = base(), k = P(t, 6.45, 15.57), hb = hbC(t, .12);
  const cy = HY - lerp(4, 22, E(k)), r = lerp(30, 40, k) * (1 + .07 * hb);
  s.ink = line(sea(t, HY, 2.5, -60, W + 60, x => -9 * hb * ecg(x - 1380, 70)), 0, 1, 2.4);
  s.sun = line(sunEarly(t, cy, r), 0, 1, 2.3);
  s.disc = { x: 1380, y: cy, r, o: .12 + .12 * hb };
  s.anchor = { x: 1380, y: cy }; s.glow = .1 + .14 * hb; s.warm = .05;
  return s;
}
function sV2(t) {
  const s = base(), k = P(t, 15.57, 23.212), hb = hbC(t, .11);
  const cy = HY - lerp(22, 58, E(k)), r = lerp(40, 58, k) * (1 + .07 * hb);
  const rip = x => 5 * k * gauss(x - 1380, 230) * Math.sin(x * .07 - t * 4) - 9 * hb * ecg(x - 1380, 70);
  s.ink = line(sea(t, HY, 2.6, -60, W + 60, rip), 0, 1, 2.4);
  s.sun = line(sunEarly(t, cy, r), 0, 1, 2.4);
  s.disc = { x: 1380, y: cy, r, o: .22 + .14 * hb };
  s.anchor = { x: 1380, y: cy }; s.glow = .16 + .16 * hb; s.warm = .1; s.layers = .6 * k;
  return s;
}
function sL1(t) {
  const s = base(), k = P(t, 23.212, 30.05), hb = hbC(t, .1), st = amp('弦乐合奏', t) + amp('小提琴组', t);
  const cy = HY - lerp(58, 112, E(k)), r = lerp(58, 80, k) * (1 + .06 * hb);
  s.ink = line(sea(t, HY, 3 + 4 * st, -60, W + 60, x => -8 * hb * ecg(x - 1380, 70)), 0, 1, 2.5);
  s.sun = line(sunEarly(t, cy, r), 0, 1, 2.5);
  s.disc = { x: 1380, y: cy, r, o: .32 + .12 * hb };
  s.layers = .6 + 3.4 * E(k) * (.6 + .6 * Math.min(1, st * 2)); s.lwave = 3 + 4 * st;
  s.anchor = { x: 1380, y: cy }; s.glow = .22 + .14 * hb; s.warm = .15 + .1 * k;
  s.cam = { z: lerp(1, 1.05, E(k)), x: lerp(0, -40, E(k)), y: 0 };
  return s;
}
function sL2(t) {
  const s = base(), k = P(t, 30.05, 35.042), hb = hbC(t, .09), st = amp('弦乐合奏', t) + amp('小提琴组', t);
  const hold = P(t, 34.16, 35.0);
  const cy = HY - lerp(112, 160, E(k)), r = lerp(80, 94, k) * (1 + .05 * hb);
  s.ink = line(sea(t, HY, 3 + 5 * st, -60, W + 60, x => -7 * hb * ecg(x - 1380, 70) - 10 * k * gauss(x - 1380, 300)), 0, 1, 2.6);
  s.sun = line(sunEarly(t, cy, r, 2.6 * P(t, 30.05, 34.16) * (1 - .6 * hold)), 0, 1, 2.6);
  s.disc = { x: 1380, y: cy, r, o: .4 + .2 * hold };
  s.layers = 4 + st; s.lwave = 3 + 5 * st;
  s.anchor = { x: 1380, y: cy }; s.glow = .3 + .35 * hold; s.warm = .25 + .15 * hold;
  s.cam = { z: lerp(1.05, 1.09, E(k)), x: -40 - 30 * k, y: -10 * k };
  return s;
}
function sAna(t) {
  const s = base(), k = E(P(t, 35.042, 35.764));
  const cy = HY - 190, r = lerp(94, 62, k);
  s.ink = line(sea(t, HY, 1.5), 0, 1, 2.6);
  s.sun = line(sunArc(1380, cy, r, HY), 0, 1, 2.8);
  s.disc = { x: 1380, y: cy, r, o: .55 };
  s.layers = 4; s.lwave = 1.5; s.anchor = { x: 1380, y: cy }; s.glow = .65; s.warm = .4;
  s.cam = { z: 1.1, x: -60, y: -14 };
  return s;
}
function ribbon(t, sx, sy, R) {
  const p0 = [sx - R * .3, sy + R * .96], p1 = [sx - 120, HY - 10], p2 = [1020, HY - 10];
  const tail = samp(240, u => { const x = 1020 - 1080 * u; return [x, HY - 10 - (70 * u + 24 * Math.sin(x * .012 + t * 2.1)) * u ** .8]; });
  return cat(quad(p0, p1, p2, 90), tail);
}
function sCh1A(t) {
  const s = base(), st = amp('弦乐合奏', t) + amp('圆号', t) + amp('小号', t), be = barEnv(t, .5);
  const sx = 1380, sy = HY - 190;
  const crest = x => -12 * be * gauss(x - 1020, 170) * Math.sin(x * .05 - t * 5);
  s.ink = line(sea(t, HY, 4 + 9 * st, -60, W + 60, crest), 0, 1, 2.6);
  s.sun = line(ribbon(t, sx, sy, 86), 0, E(P(t, 35.764, 38.6)), 3);
  s.disc = { x: sx, y: sy, r: 86 * (1 + .03 * beatEnv(t, .25)), o: .92 * EO(P(t, 35.764, 36.5)) };
  s.layers = 5; s.lwave = 4 + 8 * st; s.anchor = { x: 1020, y: HY };
  s.glow = .55 + .2 * be; s.warm = .45; s.cam = { z: 1.02, x: 0, y: 0 };
  return s;
}
function spiral(t, sx, sy) {
  const rot = t * .16;
  const sp = samp(380, u => { const a = -PI / 2 + rot + u * 1.6 * TAU, r = 100 + 175 * u; return [sx + r * Math.cos(a), sy + r * Math.sin(a)]; });
  const e = sp[sp.length - 1];
  return cat(sp, quad(e, [e[0] - 160, HY - 20], [240, HY - 40 - 20 * Math.sin(t)], 90));
}
function sCh1B(t) {
  const s = base(), st = amp('弦乐合奏', t) + amp('圆号', t) + amp('小号', t), be = barEnv(t, .5);
  const sx = 1240, sy = 350;
  s.ink = line(sea(t, HY, 5 + 10 * st), 0, 1, 2.6);
  s.sun = line(spiral(t, sx, sy), 0, E(P(t, 47.19, 50.5)) * .999 + .001, 2.9);
  s.disc = { x: sx, y: sy, r: 92 * (1 + .03 * beatEnv(t, .25)), o: .92 };
  s.layers = 5; s.lwave = 5 + 9 * st; s.anchor = { x: sx, y: sy };
  s.glow = .6 + .2 * be; s.warm = .5; s.cam = { z: 1, x: 0, y: 0 };
  s.echoS = { n: 2, o: .3 * ss(50, 55, t), rot: -.05, sc: .04, cx: sx, cy: sy };
  return s;
}
// 教堂：一笔画出尖拱窗、中梃和圆窗
const ARCH = (() => {
  const L = 720, R = 1200, SL = 440, B = HY, rr = 384;
  const lc = [L + rr, SL], rc = [R - rr, SL];
  const th = Math.acos((960 - lc[0]) / rr);
  const left = arc(lc[0], lc[1], rr, rr, -PI, -th, 120);
  const right = arc(rc[0], rc[1], rr, rr, -(PI - th), 0, 120);
  return cat([[L, B]], [[L, SL]], left, right, [[R, SL]], [[R, B]], [[960, B]], [[960, 432]], arc(960, 330, 102, 102, PI / 2, PI / 2 + TAU, 160));
})();
function rose(t, cx, cy, R, wig) {
  return samp(720, u => {
    const a = -PI / 2 + u * TAU;
    let r = R * (.36 + .64 * Math.abs(Math.cos(4 * a + t * .12)));
    r += wig * Math.sin(28 * a + t * 7);
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
}
function sChurch(t) {
  const s = base(), be = bellEnv(t, .9), col = amp('花腔人声', t) * ss(69.3, 70.6, t);
  s.ink = line(ARCH, 0, E(P(t, 57.9, 61.4)), 2.8);
  s.sun = line(rose(t, 960, 330, 84 * (1 + .14 * be), 2 + 14 * col), 0, E(P(t, 58.62, 62.2)), 2.4);
  s.disc = { x: 960, y: 330, r: 104, o: .22 + .12 * be };
  s.layers = 3; s.lwave = 2; s.hz = .55; s.anchor = { x: 960, y: 330 };
  s.glow = .45 + .25 * be; s.warm = .35; s.dim = .08;
  s.echoI = { n: 2, o: .5 * Math.min(1, amp('管风琴', t) * 2.4), rot: 0, sc: .055, cx: 960, cy: HY };
  s.echoS = { n: 3, o: .35 * col + .15 * be, rot: .12, sc: .08, cx: 960, cy: 330 };
  s.cam = { z: 1, x: 0, y: 30 };
  return s;
}
const FIRE = [[700, 300, 150], [1260, 250, 170], [520, 400, 175], [1430, 350, 200], [930, 210, 240], [960, 230, 300]];
function sFire(t) {
  const s = base();
  s.ink = line(sea(t, HY, 2 + 4 * amp('定音鼓', t)), 0, 1, 2.5);
  const j = clamp(bs(fireBeats, t), 0, fireBeats.length - 1), tb = fireBeats[j] ?? 80.05, f = FIRE[Math.min(j, 5)];
  if (t < 83.62) {
    s.sun = line(quad([960 + (f[0] - 960) * .2, HY], [f[0], HY - 60], [f[0], f[1]], 120), E(P(t, tb, tb + .6)), 1, 2.4);
  } else {
    const k = Math.floor(P(t, 83.62, 84.336) * 4 + 1e-6) / 4 + P(t, 83.62, 84.336) * .02;
    s.sun = line([[960, HY], [960, 480]], 0, clamp(k + .25), 2.8);
  }
  s.disc = { x: 960, y: 460, r: 40, o: 0 };
  s.layers = 3; s.hz = .2; s.anchor = { x: f[0], y: f[1] };
  s.glow = .2; s.warm = .3 + .3 * P(t, 82.9, 84.3); s.dim = .04;
  return s;
}
function corona(t, cx, cy, R, spike, nsp, rot) {
  return samp(900, u => {
    const a = -PI / 2 + u * TAU;
    const r = R + spike * Math.abs(Math.sin(nsp / 2 * a + rot)) ** 7;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
}
function sMod(t) {
  const s = base(), d = drums(t), be = beatEnv(t, .22), st = amp('弦乐合奏', t) + amp('小号', t) + amp('合唱', t);
  const hy = 770;
  s.hy = hy;
  s.ink = line(sea(t, hy, 6 + 16 * d + 6 * st, -60, W + 60, x => -14 * d * gauss(x - 960, 260)), 0, 1, 2.8);
  s.sun = line(corona(t, 960, 420, 178 * (1 + .025 * be), 16 + 26 * be + 14 * st, 16, t * .12), 0, EO(P(t, 84.336, 85.4)), 2.8);
  s.disc = { x: 960, y: 420, r: 142 * (1 + .03 * d), o: .95 };
  s.layers = 6; s.lwave = 6 + 14 * d; s.anchor = { x: 960, y: 420 };
  s.glow = .85 + .25 * d; s.warm = 1; s.cam = { z: 1, x: 0, y: 0 };
  return s;
}
function sModB(t) {
  const s = sMod(t), be = beatEnv(t, .22), st = amp('弦乐合奏', t) + amp('合唱', t);
  s.sun = line(corona(t, 960, 420, 190 * (1 + .025 * be), 22 + 30 * be + 16 * st, 24, -t * .14), 0, 1, 3);
  s.echoS = { n: 3, o: .55, rot: .07 + .02 * Math.sin(t), sc: .06, cx: 960, cy: 420 };
  return s;
}
function sHold(t) {
  const s = base(), k = E(P(t, 105.86, 108.6));
  s.ink = line(sea(t, HY, lerp(6, 2.5, k)), 0, 1, 2.6);
  s.sun = line(sunArc(lerp(960, 700, k), lerp(420, HY - 150, k), lerp(150, 70, k), HY), 0, 1, 2.6);
  s.disc = { x: lerp(960, 700, k), y: lerp(420, HY - 150, k), r: lerp(142, 64, k), o: .9 };
  s.layers = lerp(6, 3, k); s.anchor = { x: 700, y: HY - 150 };
  s.glow = lerp(.85, .35, k); s.warm = lerp(.9, .3, k);
  return s;
}
// 双向奔赴
function sMutA(t) {
  const s = base(), q = E(P(t, 108.76, 115.5)), qa = P(t, 114.76, 116);
  const pl = amp('钢琴', t), mb = amp('八音盒', t) + amp('小提琴 · 独奏', t);
  const hl = hbL(t, .1), hr = hbR(t, .1);
  const sx = 560, sy = 300, R = 64;
  const tipS = [lerp(600, 830, q) + qa * 70 * pl, lerp(390, 440, q) - qa * 30 * pl];
  const tipI = [lerp(1320, 1030, q) - qa * 80 * mb, lerp(HY - 4, 450, q) - qa * 20 * mb];
  const thread = quad([sx, sy + R], [sx + 60, 520], tipS, 160);
  for (let i = 0; i < thread.length; i++) { const u = i / (thread.length - 1); thread[i][1] -= 16 * hl * ecg(u - .45, .07); }
  const lift = quad([1320, HY], [1180, HY], tipI, 120);
  for (let i = 0; i < lift.length; i++) { const u = i / (lift.length - 1); lift[i][1] -= 14 * hr * ecg(u - .7, .07); }
  s.ink = line(cat(samp(80, u => [W + 60 - u * (W + 60 - 1320), HY + 2 * Math.sin(u * 9 + t)]), lift), 0, 1, 2.5);
  s.sun = line(thread, 0, 1, 2.5);
  s.disc = { x: sx, y: sy, r: R * (1 + .05 * hl), o: .88 };
  s.layers = 2.5; s.hz = .55; s.anchor = { x: 960, y: 440 };
  s.glow = .3 + .1 * hl; s.warm = .25; s.tips = 1;
  return s;
}
function sMut2(t) {
  const s = base(), c = ss(120.76, 132.76, t), A = 46 + 16 * ss(132.76, 136, t) + 6 * beatEnv(t, .3);
  const hl = hbL(t, .1), hr = hbR(t, .1);
  const k2 = lerp(.0074, .0052, c), w2 = lerp(1.9, 1.2, c), ph = lerp(.4, PI, c);
  s.sun = line(samp(400, u => { const x = lerp(-60, W + 60, u); return [x, 440 + A * Math.sin(.0052 * x - 1.2 * t) - 18 * hl * ecg(x - 420, 60)]; }), 0, 1, 2.6);
  s.ink = line(samp(400, u => { const x = lerp(-60, W + 60, u); return [x, 446 + A * Math.sin(k2 * x - w2 * t + ph) - 18 * hr * ecg(x - 1500, 60)]; }), 0, 1, 2.6);
  s.disc = { x: lerp(560, 960, c), y: lerp(300, 230, c), r: lerp(64, 48, c), o: lerp(.85, .55, c) };
  s.layers = 2.5; s.hz = .55; s.anchor = { x: 960, y: 446 };
  s.glow = .3 + .15 * c; s.warm = .25 + .1 * c;
  return s;
}
// 婚礼：两枚交扣的环
function rings(t, cx, cy, R, a1, a2, sc = 1) {
  R *= sc;
  return {
    o: arc(cx - .48 * R, cy, R * Math.cos(a1), R, -PI / 2, -PI / 2 + TAU, 300, .18),
    i: arc(cx + .48 * R, cy, R, R * Math.cos(a2), PI / 2, PI / 2 + TAU, 300, -.12),
  };
}
function sWedIn(t) {
  const s = base(), k = P(t, 144.76, 150.0);
  const r = rings(t, 960, 380, 130, .1, .1);
  s.sun = line(r.o, 0, E(P(t, 145.0, 149.4)), 2.8, 1, .5 * k);
  s.ink = line(r.i, 0, E(P(t, 145.4, 149.9)), 2.8, 1, .5 * k);
  s.disc = { x: 960, y: 380, r: 40, o: .28 };
  s.layers = 3; s.hz = .55; s.anchor = { x: 960, y: 380 };
  s.glow = .45 + .3 * bellEnv(t, 1.2); s.warm = .3; s.dim = .14 * k;
  s.echoI = { n: 2, o: .35 * Math.min(1, amp('管风琴', t) * 2.4), rot: 0, sc: .07, cx: 960, cy: 380 };
  return s;
}
function sWed1(t) {
  const s = base(), d = drums(t), B = ss(161.5, 163, t);
  const a1 = .25 + (.35 + .5 * B) * Math.sin(.55 * (t - 150.76)), a2 = .35 + (.3 + .45 * B) * Math.sin(.47 * (t - 150.76) + 1.3);
  const r = rings(t, 960, 380, 130, a1, a2, 1 + .045 * d);
  s.sun = line(r.o, 0, 1, 3, 1, .8);
  s.ink = line(r.i, 0, 1, 3, 1, .8);
  s.disc = { x: 960, y: 380, r: 46 * (1 + .1 * d), o: .3 };
  s.layers = 4; s.lwave = 3 + 8 * d; s.hz = .5; s.anchor = { x: 960, y: 380 };
  s.glow = .55 + .3 * d; s.warm = .45; s.dim = .1;
  s.echoS = { n: 2, o: .3 * d, rot: 0, sc: .08, cx: 960, cy: 380 };
  return s;
}
function sWedHold(t) {
  const s = sWed1(Math.min(t, 172.285 + (t - 172.285) * .5)), k = E(P(t, 173.5, 179.0));
  const a1 = .25 + .6 * Math.sin(.3 * (t - 150.76)), a2 = .35 + .5 * Math.sin(.25 * (t - 150.76) + 1.3);
  const r = rings(t, 960, lerp(380, 370, k), 140, a1, a2, lerp(1, 1.05, k));
  s.sun = line(r.o, 0, 1, 3, 1, .8); s.ink = line(r.i, 0, 1, 3, 1, .8);
  s.night = ss(174.0, 179.3, t); s.hy = lerp(HY, 720, k); s.dim = .1 * (1 - k);
  s.disc = { x: 960, y: 370, r: 46, o: .3 * (1 - k) };
  s.echoS = { n: 0, o: 0, rot: 0, sc: 0, cx: 960, cy: 380 };
  return s;
}
function sWed2(t) {
  const s = base(), d = drums(t), B = ss(190.4, 191.9, t);
  const sc = t < 179.715 ? lerp(1.05, .84, E(P(t, 179.0, 179.7))) : .84 + .36 * backOut(P(t, 179.715, 180.6));
  const tt = t - 179.715;
  const a1 = .3 + (.5 + .35 * B) * Math.sin(.42 * tt + .6), a2 = .3 + (.45 + .35 * B) * Math.sin(.37 * tt + 2.0);
  const r = rings(t, 960, 370, 140, a1, a2, sc * (1 + .04 * d));
  s.sun = line(r.o, 0, 1, 3.2, 1, 1); s.ink = line(r.i, 0, 1, 3.2, 1, 1);
  s.night = 1; s.hy = 720; s.layers = 5; s.lwave = 3 + 9 * d; s.hz = .6; s.refl = .45;
  s.disc = { x: 960, y: 370, r: 50 * (1 + .15 * d), o: .25 };
  s.anchor = { x: 960, y: 370 }; s.glow = .7 + .3 * d; s.warm = .2;
  s.echoS = { n: 2, o: .35 * d + .2 * B, rot: .05, sc: .07, cx: 960, cy: 370 };
  s.echoI = { n: 2, o: .3 * d, rot: -.05, sc: .07, cx: 960, cy: 370 };
  return s;
}
function sDawn(t) {
  const s = sWed2(Math.min(t, 201.24)), k = E(P(t, 201.3, 203.4));
  const r = rings(t, 960, lerp(370, 520, k), 140, .3, .3, lerp(1.2, .6, k));
  s.sun = line(r.o, 0, 1, 3, 1, 1 - k); s.ink = line(r.i, 0, 1, 3, 1, 1 - k);
  s.night = 1 - k; s.hy = lerp(720, HY, k); s.echoS.o = 0; s.echoI.o = 0;
  s.disc = { x: lerp(960, 1560, k), y: lerp(370, 250, k), r: lerp(50, 70, k), o: lerp(.25, .85, k) };
  return s;
}
// 往后余生：两条线并肩前行
function sTogether(t) {
  const s = base(), k = P(t, 202.957, 244.36), c = ss(235.357, 241, t), bob = beatEnv(t, .3);
  const hx = 1380 + 40 * Math.sin(t * .23);
  const ph = lerp(2.4, .5, c), gap = lerp(15, 5, c);
  s.sun = line(samp(320, u => { const x = lerp(-60, hx, u); return [x, 596 + 12 * Math.sin(.011 * x - 1.1 * t) - (u > .97 ? 3 * bob : 0)]; }), 0, 1, 2.5);
  s.ink = line(samp(320, u => { const x = lerp(-60, hx - 10, u); return [x, 596 + gap + 12 * Math.sin(.011 * x - 1.1 * t + ph) - (u > .97 ? 3 * bob : 0)]; }), 0, 1, 2.5);
  s.disc = { x: lerp(1560, 1470, E(k)), y: lerp(250, HY - 64, E(k)), r: lerp(70, 80, k), o: .88 };
  s.layers = 3; s.hz = .6; s.tips = 1; s.anchor = { x: hx, y: 600 };
  s.glow = .3 + .3 * k; s.warm = lerp(.15, .7, k);
  return s;
}
function sTrans(t) {
  const s = base(), k = E(P(t, 244.36, 248.36));
  s.ink = line(sea(t, HY, 2.5), 0, 1, 2.5);
  s.sun = line(sunArc(1380, HY - 150, 72, HY), 0, 1, 2.5);
  s.disc = { x: 1380, y: HY - 150, r: 72, o: .88 };
  s.layers = 2; s.hz = 0; s.anchor = { x: 1380, y: HY - 150 }; s.glow = .4; s.warm = .6; s.refl = .4;
  return s;
}
function sunDescent(t) {
  // 248.36 → 271.08 从高处缓缓落到恰好触到海面；之后半沉
  const k1 = E(P(t, 248.36, 271.08)), k2 = E(P(t, 271.08, 276.2));
  const r = lerp(72, 82, P(t, 248.36, 276));
  return { cy: lerp(HY - 150, HY - r - 1, k1) + (HY + 8 - (HY - r - 1)) * k2, r };
}
function sRecap(t) {
  const s = base(), m = melEnv(t, .35), w = walkEnv(t, .25), b = bellEnv(t, 1.5);
  const { cy, r } = sunDescent(t);
  const rip = x => 4 * w * gauss(x - 1380, 260) * Math.sin(x * .06 - t * 3.5) - 6 * m * ecg(x - 1380, 80);
  s.ink = line(sea(t, HY, 2.6, -60, W + 60, rip), 0, 1, 2.5);
  s.sun = line(sunArc(1380, cy, r * (1 + .04 * m), HY), 0, 1, 2.5);
  s.disc = { x: 1380, y: cy, r: r * (1 + .04 * m), o: .9 };
  s.layers = lerp(2, 3.5, P(t, 260.7, 271)); s.lwave = 2 + 3 * amp('大提琴', t);
  s.anchor = { x: 1380, y: cy }; s.glow = .4 + .15 * m + .2 * b; s.warm = lerp(.55, .85, P(t, 248, 271)); s.refl = .45;
  s.cam = { z: lerp(1, 1.04, P(t, 260.7, 277)), x: lerp(0, -60, P(t, 260.7, 277)), y: 0 };
  return s;
}
function sFinal(t) {
  const s = sRecap(t);
  s.fade = 1 - .7 * E(P(t, 275.76, 277.76));
  s.glow = .55 + .3 * P(t, 271, 274); s.warm = .95;
  return s;
}

const SC = [
  [0, 0, sIntro], [6.45, 1.2, sV1], [15.57, 1.6, sV2], [23.212, 1.4, sL1], [30.05, 1.4, sL2],
  [35.042, .4, sAna], [35.764, .3, sCh1A], [46.471, .72, sCh1B], [57.899, .72, sChurch],
  [80.05, 1.0, sFire], [84.336, .22, sMod], [95.042, .72, sModB], [105.86, 1.8, sHold],
  [108.76, 2.6, sMutA], [120.76, 3.2, sMut2], [144.76, 3.0, sWedIn], [150.046, .71, sWed1],
  [172.285, 2.0, sWedHold], [179.001, .5, sWed2], [201.24, .3, sDawn], [202.957, 3.2, sTogether],
  [244.36, 3.6, sTrans], [248.361, 1.2, sRecap], [271.082, 1.0, sFinal],
];
const SCt = SC.map(r => r[0]);

function mixLine(A, B, k) {
  if (!A) return B;
  const p = new Array(N);
  for (let i = 0; i < N; i++) p[i] = [lerp(A.p[i][0], B.p[i][0], k), lerp(A.p[i][1], B.p[i][1], k)];
  return { p, a: lerp(A.a, B.a, k), b: lerp(A.b, B.b, k), w: lerp(A.w, B.w, k), o: lerp(A.o, B.o, k), gl: lerp(A.gl, B.gl, k) };
}
function mixS(A, B, k) {
  const o = {};
  for (const key in B) {
    const a = A[key], b = B[key];
    if (typeof b === 'number') o[key] = a === undefined ? b : lerp(a, b, k);
    else if (b && b.p) o[key] = mixLine(a, b, k);
    else if (b && typeof b === 'object') o[key] = mixS(a || b, b, k);
    else o[key] = b;
  }
  return o;
}
function stateAt(t) {
  const i = Math.max(0, bs(SCt, t)), [t0, inD, fn] = SC[i];
  const cur = fn(t);
  if (i > 0 && inD > 0 && t < t0 + inD) return mixS(SC[i - 1][2](t), cur, E((t - t0) / inD));
  return cur;
}

// ---------- 事件派生的视觉元素（预计算，便于任意跳转） ----------
const RIP = [];
const addRip = (t, o) => RIP.push({ t, ...o });
for (const r of hb0) if (r[1]) { const st = stateAt(r[0]); addRip(r[0], { x: st.disc.x, y: st.disc.y, air: 1, R0: st.disc.r, R: st.disc.r + 60, dur: 1.4, o: .22, c: 's' }); }
addRip(35.764, { x: 1020, y: HY, R: 760, dur: 5, o: .75, c: 'i', n: 4 });
for (const t of barT.filter(t => t > 36 && t < 57.8)) addRip(t, { x: 1020, y: HY, R: 300, dur: 2.6, o: .35, c: 'i', n: 2 });
for (const t of bellT) {
  if (t > 240) continue;
  const st = stateAt(t + .01);
  addRip(t, { x: st.anchor.x, y: st.anchor.y, air: 1, R0: 90, R: 520, dur: 4.2, o: .45, c: t > 144 ? 'g' : 's', n: 2 });
}
for (const t of bdT) { const st = stateAt(t); addRip(t, { x: st.anchor.x, y: st.hy, R: 420, dur: 2.2, o: .4, c: 'i', n: 2 }); }
for (const r of accDrum) addRip(r[0], { x: 960, y: r[0] > 179 ? 370 : 380, air: 1, R0: 150, R: 700, dur: 2.4, o: .5 * r[2] / 127, c: 'g' });
for (const t of deepT) {
  addRip(t, { x: 960, y: 370, air: 1, R0: 120, R: 1500, dur: 9, o: .85, c: 'v', w: 3.2, deep: 1 });
  addRip(t, { x: 960, y: 720, R: 1100, dur: 8, o: .55, c: 'v', n: 3 });
}
for (const t of bellT.filter(t => t > 240)) { addRip(t, { x: 1380, y: HY, R: 520, dur: 6, o: .45, c: 's', n: 3 }); addRip(t, { x: 1380, y: sunDescent(t).cy, air: 1, R0: 80, R: 420, dur: 5, o: .3, c: 's' }); }
RIP.sort((a, b) => a.t - b.t);
const RIPt = RIP.map(r => r.t);

// 水面银光：八音盒、主旋律、游走钢琴音符 + 由分轨峰值推得的起音
const SPK = [];
const onsets = (name, t0, t1, th = 16) => { const p = S.peaks[name], out = []; for (let i = 1; i < p.length; i++) { const t = i * S.bin; if (t >= t0 && t < t1 && p[i] - p[i - 1] > th && p[i] > 50) out.push([t, p[i]]); } return out; };
S.mb.forEach((r, i) => SPK.push({ t: r[0], x: 760 + (r[1] - 78) / 14 * 820 + (hash(i) - .5) * 160, y: HY + 14 + hash(i + 50) * 120, life: 1.6 + r[3], s: .6 + r[2] / 80, c: 'v' }));
S.mel.forEach((r, i) => SPK.push({ t: r[0], x: 1380 + (hash(i + 7) - .5) * 420, y: HY + 12 + hash(i + 70) * 150, life: 2.2, s: .7 + r[2] / 90, c: 'v' }));
S.walk.forEach((r, i) => SPK.push({ t: r[0], x: 1380 + (r[1] - 68) * 22, y: HY - 4 - hash(i + 9) * 8, life: 1.2, s: .55, c: 's' }));
onsets('八音盒', 106, 146).concat(onsets('钢琴', 106, 146), onsets('竖琴', 106, 146, 22)).forEach((r, i) => SPK.push({ t: r[0], x: 200 + hash(i + 300) * 1520, y: HY + 12 + hash(i + 400) * 150, life: 1.8, s: .5 + r[1] / 200, c: 'v' }));
onsets('钢片琴', 0, 300, 20).concat(onsets('钟琴', 0, 300, 20)).forEach((r, i) => SPK.push({ t: r[0], x: 300 + hash(i + 900) * 1320, y: HY + 14 + hash(i + 950) * 150, life: 1.5, s: .45 + r[1] / 240, c: 'v' }));
SPK.sort((a, b) => a.t - b.t);
const SPKt = SPK.map(r => r.t);

const STARS = Array.from({ length: 420 }, (_, i) => ({ x: hash(i * 3 + 1) * W, y: hash(i * 3 + 2) * 700, s: .4 + hash(i * 3 + 3) ** 3 * 2.2, ph: hash(i + 999) * TAU }));
const PETALS = Array.from({ length: 140 }, (_, i) => ({ x: hash(i + 2000) * (W + 200) - 100, sp: 40 + hash(i + 2100) * 60, ph: hash(i + 2200) * TAU, s: 4 + hash(i + 2300) * 6, off: hash(i + 2400) * 40 }));

// ---------- 文案：竖排古典诗句（每段若干列，末项为出处） ----------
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

// ---------- 渲染 ----------
const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
let scale = 1, ox = 0, oy = 0, dpr = 1;
let paper, night, reflC, rctx;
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
  v.addColorStop(0, 'rgba(120,100,70,0)'); v.addColorStop(1, 'rgba(120,100,70,.32)');
  p.fillStyle = v; p.fillRect(0, 0, pw, ph);
  night = mkCanvas(pw, ph); const n = night.getContext('2d');
  const g = n.createLinearGradient(0, 0, 0, ph); g.addColorStop(0, '#0f1426'); g.addColorStop(.55, '#1d2541'); g.addColorStop(.7, '#2a3152'); g.addColorStop(1, '#141a2e');
  n.fillStyle = g; n.fillRect(0, 0, pw, ph);
  for (let i = 0; i < 9; i++) { const gx = rnd() * pw, gy = rnd() * ph * .7, gg = n.createRadialGradient(gx, gy, 0, gx, gy, pw * (.15 + rnd() * .25)); gg.addColorStop(0, 'rgba(120,130,180,.08)'); gg.addColorStop(1, 'rgba(120,130,180,0)'); n.fillStyle = gg; n.fillRect(0, 0, pw, ph); }
  const v2 = n.createRadialGradient(pw / 2, ph * .45, pw * .2, pw / 2, ph / 2, pw * .75); v2.addColorStop(0, 'rgba(0,0,0,0)'); v2.addColorStop(1, 'rgba(0,0,0,.45)');
  n.fillStyle = v2; n.fillRect(0, 0, pw, ph);
  reflC = mkCanvas(pw, ph); rctx = reflC.getContext('2d');
}
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const cw = innerWidth, ch = innerHeight;
  cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
  scale = Math.min(cw / W, ch / H); ox = (cw - W * scale) / 2; oy = (ch - H * scale) / 2;
  buildTextures(); lastT = -1;
}

const INK = [40, 37, 42], INKN = [214, 222, 240], SUN = [200, 72, 44], SUNN = [246, 150, 98], GOLD = [198, 152, 74], GOLDN = [240, 206, 130], SILV = [150, 162, 184], SILVN = [220, 230, 250];
const mixC = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${clamp(a)})`;

function pathOf(c, p, i0, i1) { c.beginPath(); c.moveTo(p[i0][0], p[i0][1]); for (let i = i0 + 1; i <= i1; i++) c.lineTo(p[i][0], p[i][1]); }
// 毛笔线：晕染 + 三股笔毛 + 收笔渐细 + 笔尖
function brush(c, L, colr, oMul = 1, glowN = 0, gold = null) {
  const o = L.o * oMul; if (o < .004) return;
  const p = L.p, i0 = Math.floor(clamp(Math.min(L.a, L.b)) * (N - 1)), i1 = Math.ceil(clamp(Math.max(L.a, L.b)) * (N - 1));
  if (i1 - i0 < 1) return;
  c.lineCap = 'round'; c.lineJoin = 'round';
  if (glowN > 0) { c.save(); c.shadowColor = rgba(colr, .9 * glowN * o); c.shadowBlur = 18 * scale * dpr; }
  c.strokeStyle = rgba(colr, .07 * o); c.lineWidth = L.w * 4.2; pathOf(c, p, i0, i1); c.stroke();
  if (glowN > 0) c.restore();
  const span = i1 - i0, CH = 6;
  for (let s = i0; s < i1; s += CH) {
    const e = Math.min(i1, s + CH), u = ((s + e) / 2 - i0) / span;
    const tp = Math.min(1, u / .1, (1 - u) / .1) ** .55;
    const w = L.w * (.3 + .7 * tp) * (.9 + .2 * Math.sin(s * .21));
    c.strokeStyle = rgba(colr, o * (.86 + .14 * Math.sin(s * .37)));
    c.lineWidth = w; pathOf(c, p, s, e); c.stroke();
    c.strokeStyle = rgba(colr, o * .28); c.lineWidth = w * .45;
    c.save(); c.translate(.7, -.6); pathOf(c, p, s, e); c.stroke(); c.restore();
  }
  if (gold && L.gl > .01) {
    c.save(); c.translate(1.6, -1.6); c.strokeStyle = rgba(gold, .75 * L.gl * o); c.lineWidth = Math.max(.8, L.w * .5); pathOf(c, p, i0, i1); c.stroke(); c.restore();
  }
  if (L.b < .995 && L.b > L.a + .002) { const q = p[i1]; c.fillStyle = rgba(colr, o); c.beginPath(); c.arc(q[0], q[1], L.w * 1.15, 0, TAU); c.fill(); }
}
function echo(c, L, colr, E2, gold) {
  if (E2.o < .01 || E2.n < 1) return;
  for (let k = 1; k <= Math.round(E2.n); k++) {
    c.save(); c.translate(E2.cx, E2.cy); c.rotate(E2.rot * k); c.scale(1 + E2.sc * k, 1 + E2.sc * k); c.translate(-E2.cx, -E2.cy);
    brush(c, { ...L, w: L.w * .7 }, colr, E2.o / k, 0, gold); c.restore();
  }
}
function drawDisc(c, st, sunC, nightK) {
  const d = st.disc; if (d.o < .01 || d.r < 1) return;
  c.save(); c.beginPath(); c.rect(-400, -400, W + 800, st.hy + 400); c.clip();
  const g = c.createRadialGradient(d.x - d.r * .3, d.y - d.r * .3, d.r * .1, d.x, d.y, d.r);
  g.addColorStop(0, rgba(mixC(sunC, [255, 210, 170], .35), d.o)); g.addColorStop(.8, rgba(sunC, d.o * .92)); g.addColorStop(1, rgba(sunC, d.o * .55));
  c.fillStyle = g; c.beginPath(); c.arc(d.x, d.y, d.r, 0, TAU); c.fill();
  c.restore();
}
function drawGlow(c, st, sunC) {
  const d = st.disc, a = st.glow * (.45 + .55 * d.o); if (a < .01) return;
  const R = Math.max(80, d.r * 5.5);
  const g = c.createRadialGradient(d.x, d.y, d.r * .6, d.x, d.y, R);
  g.addColorStop(0, rgba(mixC(sunC, [255, 200, 140], .4), .32 * a)); g.addColorStop(.4, rgba(sunC, .1 * a)); g.addColorStop(1, rgba(sunC, 0));
  c.fillStyle = g; c.fillRect(d.x - R, d.y - R, R * 2, R * 2);
}
function drawLayers(c, st, t, inkC) {
  const n = st.layers;
  if (st.hz > .01) { c.strokeStyle = rgba(inkC, .35 * st.hz); c.lineWidth = 1.2; pathOf(c, sea(t, st.hy, 1.5), 0, 359); c.stroke(); }
  for (let k = 1; k <= Math.ceil(n); k++) {
    const a = clamp(n - k + 1) * (.34 - k * .025), y = st.hy + 16 * k ** 1.35;
    if (a <= .005) continue;
    const half = 820 - 70 * k, cx = 960 + 120 * Math.sin(k * 1.7);
    const pts = samp(120, u => { const x = cx - half + 2 * half * u; return [x, y + st.lwave * .6 * Math.sin(x * (.008 + k * .002) + t * (.8 + .15 * k) + k)]; });
    c.lineCap = 'round';
    for (let s = 0; s < 119; s += 6) {
      const u = (s + 3) / 119, tp = Math.min(1, u / .2, (1 - u) / .2);
      c.strokeStyle = rgba(inkC, a * tp); c.lineWidth = 1.3 + .4 / k; pathOf(c, pts, s, Math.min(119, s + 6)); c.stroke();
    }
  }
}
function drawRipples(c, t, inkC, sunC, goldC, silvC) {
  const i1 = bs(RIPt, t);
  for (let i = i1; i >= 0; i--) {
    const r = RIP[i], d = t - r.t; if (d > 10) break; if (d > r.dur) continue;
    const colr = r.c === 'i' ? inkC : r.c === 's' ? sunC : r.c === 'g' ? goldC : silvC;
    const n = r.n || 1;
    for (let j = 0; j < n; j++) {
      const dj = d - j * .18; if (dj < 0) continue;
      const k = EO(clamp(dj / r.dur)), R = lerp(r.R0 || 4, r.R, k) * (1 - j * .12), a = r.o * (1 - k) ** 1.4 * (1 - j * .2);
      if (a < .004) continue;
      c.strokeStyle = rgba(colr, a); c.lineWidth = (r.w || 1.6) * (1 - .6 * k);
      c.beginPath();
      if (r.air) c.arc(r.x, r.y, R, 0, TAU); else c.ellipse(r.x, r.y + 6, R, R * .16, 0, 0, TAU);
      c.stroke();
    }
  }
}
function drawSparks(c, t, silvC, sunC, hy) {
  const i1 = bs(SPKt, t);
  for (let i = i1; i >= 0; i--) {
    const s = SPK[i], d = t - s.t; if (d > 4) break; if (d > s.life) continue;
    const k = d / s.life, a = (d < .04 ? d / .04 : 1) * (1 - k) ** 1.6, sz = s.s * (3 + 5 * (1 - k));
    const colr = s.c === 's' ? sunC : silvC, y = s.y + (hy - HY);
    c.fillStyle = rgba(colr, a * .9); c.beginPath(); c.arc(s.x, y, sz * .35, 0, TAU); c.fill();
    c.strokeStyle = rgba(colr, a * .6); c.lineWidth = .9;
    c.beginPath(); c.moveTo(s.x - sz * 1.8, y); c.lineTo(s.x + sz * 1.8, y); c.moveTo(s.x, y - sz * .9); c.lineTo(s.x, y + sz * .9); c.stroke();
  }
}
function drawFire(c, t, sunC, inkC, goldC) {
  if (t < 79.9 || t > 88) return;
  fireBeats.forEach((tb, j) => {
    const d = t - tb; if (d < 0 || d > 2.8) return;
    const [x, y, R] = FIRE[Math.min(j, 5)], nr = 18 + j * 4;
    for (let i = 0; i < nr; i++) {
      const a = i / nr * TAU + j * .7 + hash(i + j * 50) * .2, len = R * (.65 + .35 * hash(i * 7 + j));
      const k = EO(clamp(d / .9)), fadeA = (1 - clamp((d - .5) / 2.3)) ** 1.5;
      const r1 = len * k, r0 = len * clamp((d - .35) / 1.6) ** .7;
      const colr = i % 3 === 0 ? inkC : i % 3 === 1 ? sunC : goldC;
      const sag = 18 * d * d;
      c.strokeStyle = rgba(colr, .85 * fadeA); c.lineWidth = 1.8 * (1 - .5 * k);
      c.beginPath(); c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0 + sag * (r0 / len)); c.quadraticCurveTo(x + Math.cos(a) * (r0 + r1) / 2, y + Math.sin(a) * (r0 + r1) / 2, x + Math.cos(a) * r1, y + Math.sin(a) * r1 + sag); c.stroke();
      if (d > .4) { c.fillStyle = rgba(goldC, .7 * fadeA); c.beginPath(); c.arc(x + Math.cos(a) * r1, y + Math.sin(a) * r1 + sag + 6 * d * d, 1.8, 0, TAU); c.fill(); }
    }
  });
  if (t > 82.9 && t < 84.6) {
    const a = ss(82.9, 83.3, t) * (1 - ss(84.2, 84.6, t));
    for (let i = 0; i < 60; i++) { const ph = hash(i + 600), x = 300 + hash(i + 700) * 1320, y = HY - 40 - ((t * 260 * (.5 + ph) + ph * 500) % 520); c.fillStyle = rgba(goldC, .55 * a * hash(i + 800)); c.beginPath(); c.arc(x, y, 1.3 + ph * 1.6, 0, TAU); c.fill(); }
  }
  if (t > 83.6 && t < 84.6) {
    for (let k = 0; k < 4; k++) { const tk = 83.621 + k * .1786, d = t - tk; if (d < 0) continue; const a = (1 - clamp((d - .4) / .5)); c.fillStyle = rgba(sunC, a); c.beginPath(); c.arc(960, HY - 40 - k * 50, 5 + 2 * k, 0, TAU); c.fill(); }
  }
}
function drawChurchRays(c, t, sunC) {
  const a = ss(58.6, 61, t) * (1 - ss(79.5, 80.8, t)); if (a < .01) return;
  const ch = Math.min(1, amp('合唱', t) * 2 + .25);
  for (let i = 0; i < 34; i++) {
    const u = i / 33, x1 = 680 + 560 * u + 30 * Math.sin(t * .6 + i), sh = .5 + .5 * Math.sin(t * 1.7 + i * 2.1);
    const g = c.createLinearGradient(960, 330, x1, HY);
    g.addColorStop(0, rgba(sunC, .14 * a * ch * sh)); g.addColorStop(1, rgba(sunC, 0));
    c.strokeStyle = g; c.lineWidth = 1 + 2 * sh; c.beginPath(); c.moveTo(960 + (u - .5) * 120, 330); c.lineTo(x1, HY); c.stroke();
  }
}
function drawWedding(c, t, st, goldC, sunC) {
  const on = ss(150.0, 151, t) * (1 - ss(201.5, 203.4, t)); if (on < .01) return;
  const wp = amp('钢琴 · 游奏', t), nb = Math.round(6 + 26 * Math.min(1, wp * 2.2));
  for (const [L, sp] of [[st.sun, .09], [st.ink, -.07]]) for (let i = 0; i < nb; i++) {
    const u = ((hash(i + (sp > 0 ? 0 : 99)) + t * sp * (1 + hash(i + 5) * .6)) % 1 + 1) % 1, q = L.p[Math.floor(u * (N - 1))];
    c.fillStyle = rgba(goldC, on * (.45 + .5 * hash(i + 40))); c.beginPath(); c.arc(q[0], q[1], 1.6 + 1.8 * hash(i + 77), 0, TAU); c.fill();
  }
  const ch = Math.min(1, amp('合唱', t) * 1.8) * on;
  for (let i = 0; i < PETALS.length; i++) {
    const p = PETALS[i], yy = ((t * p.sp + p.off * 30 + i * 37) % (st.hy + 80)) - 40, xx = p.x + 30 * Math.sin(t * .8 + p.ph) + 20 * Math.sin(yy * .01);
    const a = ch * (.25 + .5 * hash(i + 3000)) * (1 - clamp((yy - st.hy + 60) / 60));
    if (a < .01) continue;
    c.save(); c.translate(xx, yy); c.rotate(t * 1.3 + p.ph); c.fillStyle = rgba(i % 4 ? sunC : goldC, a);
    c.beginPath(); c.ellipse(0, 0, p.s, p.s * .45, 0, 0, TAU); c.fill(); c.restore();
  }
  const cy = cymEnv(t, .5);
  if (cy > .02) for (let i = 0; i < 40; i++) { const a = i / 40 * TAU + hash(i) * .3, r = 180 + 200 * (1 - cy) + 40 * hash(i + 2); c.fillStyle = rgba(goldC, .8 * cy); c.beginPath(); c.arc(st.anchor.x + Math.cos(a) * r, st.anchor.y + Math.sin(a) * r, 2, 0, TAU); c.fill(); }
  // 八声深钟：每一下画出契约圆的八分之一
  if (t > 179.6) {
    const a = 1 - ss(201.6, 203.2, t), R = 285;
    c.lineCap = 'round';
    deepT.forEach((tb, k) => {
      const pr = EO(P(t, tb, tb + 1.5)); if (pr <= 0) return;
      const a0 = -PI / 2 + k * PI / 4, a1 = a0 + pr * PI / 4 + (k === 7 ? .002 : 0);
      c.save(); c.shadowColor = rgba(goldC, .9 * a); c.shadowBlur = 20 * scale * dpr;
      c.strokeStyle = rgba(goldC, .95 * a); c.lineWidth = 3.4; c.beginPath(); c.arc(960, 370, R, a0, a1); c.stroke(); c.restore();
      const hd = [960 + Math.cos(a1) * R, 370 + Math.sin(a1) * R];
      const fl = Math.exp(-(t - tb) / 1.2) * a; c.fillStyle = rgba([255, 240, 210], fl); c.beginPath(); c.arc(hd[0], hd[1], 6, 0, TAU); c.fill();
      c.strokeStyle = rgba(goldC, .5 * a); c.lineWidth = 1; const ta = a0; c.beginPath(); c.moveTo(960 + Math.cos(ta) * (R - 14), 370 + Math.sin(ta) * (R - 14)); c.lineTo(960 + Math.cos(ta) * (R + 14), 370 + Math.sin(ta) * (R + 14)); c.stroke();
    });
    const done = P(t, 199.67 + 1.3, 199.67 + 3); if (done > 0) { c.save(); c.shadowColor = rgba(goldC, a); c.shadowBlur = 40 * scale * dpr; c.strokeStyle = rgba(goldC, .5 * done * a); c.lineWidth = 7; c.beginPath(); c.arc(960, 370, R, 0, TAU); c.stroke(); c.restore(); }
  }
  if (t > 190 && t < 202) {
    const a = ss(190.6, 192.5, t) * (1 - ss(200.5, 202, t)) * st.night * Math.min(1, amp('合唱', t) * 1.6 + .2);
    for (let i = 0; i < 70; i++) { const x = hash(i + 5000) * W, l = 120 + 260 * hash(i + 5100), sh = .5 + .5 * Math.sin(t * 1.2 + i); const g = c.createLinearGradient(x, 0, x, l); g.addColorStop(0, rgba(goldC, .16 * a * sh)); g.addColorStop(1, rgba(goldC, 0)); c.strokeStyle = g; c.lineWidth = 1 + 2 * sh; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 10 * Math.sin(t + i), l); c.stroke(); }
  }
}
function drawNodes(c, t, st, goldC) {
  const a = ss(132.5, 134.5, t) * (1 - ss(144.8, 146.5, t)); if (a < .01) return;
  const h = hbL(t, .14) + hbR(t, .14);
  for (let i = 0; i < N; i += 1) {
    const p = st.sun.p[i], q = st.ink.p[i];
    if (i > 0) { const p0 = st.sun.p[i - 1], q0 = st.ink.p[i - 1]; if ((p0[1] - q0[1]) * (p[1] - q[1]) <= 0) { c.fillStyle = rgba(goldC, a * (.4 + .6 * Math.min(1, h))); c.beginPath(); c.arc(p[0], (p[1] + q[1]) / 2, 3 + 5 * Math.min(1, h), 0, TAU); c.fill(); } }
  }
}
function ridge(x, k) { let y = 0, f = .0016 * (1 + k * .5), a = 1; for (let o = 0; o < 5; o++) { y += a * Math.sin(x * f + o * 1.7 + k * 3.1) + a * .5 * Math.sin(x * f * 2.3 + o); f *= 2.1; a *= .48; } return y; }
function drawMountains(c, t, inkC) {
  const a = ss(203.5, 207.5, t) * (1 - ss(244.36, 247.5, t)); if (a < .01) return;
  for (let k = 2; k >= 0; k--) {
    const scroll = (t - 202.9) * (14 + 16 * (2 - k)), base = HY - 20 - k * 6, hgt = 110 + k * 50;
    c.beginPath(); c.moveTo(-20, HY);
    for (let x = -20; x <= W + 20; x += 6) c.lineTo(x, base - hgt * (.55 + .45 * ridge(x + scroll + k * 900, k)) * (.6 + .4 * Math.sin((x + scroll) * .0007 + k)));
    c.lineTo(W + 20, HY); c.closePath();
    c.fillStyle = rgba(inkC, a * (.05 + .025 * (2 - k))); c.fill();
    c.strokeStyle = rgba(inkC, a * (.16 + .08 * (2 - k))); c.lineWidth = 1.1; c.stroke();
  }
}
function drawKiss(c, t, st, sunC, silvC) {
  const a = ss(270.6, 272.5, t); if (a < .01) return;
  const { cy, r } = sunDescent(t), half = Math.sqrt(Math.max(0, r * r - (HY - cy) ** 2)) + 30 * a;
  const g = c.createLinearGradient(1380 - half - 200, 0, 1380 + half + 200, 0);
  g.addColorStop(0, rgba(sunC, 0)); g.addColorStop(.5, rgba(sunC, .9 * a)); g.addColorStop(1, rgba(sunC, 0));
  c.save(); c.shadowColor = rgba(sunC, .8 * a); c.shadowBlur = 24 * scale * dpr; c.strokeStyle = g; c.lineWidth = 3; c.beginPath(); c.moveTo(1380 - half - 200, HY); c.lineTo(1380 + half + 200, HY); c.stroke(); c.restore();
  for (let i = 0; i < 46; i++) { const y = HY + 10 + i * 7 + 3 * Math.sin(t * 2 + i), w = (90 - i * 1.4) * (.6 + .4 * Math.sin(t * 3.1 + i * 1.7)) * a; if (w <= 0) continue; c.strokeStyle = rgba(i % 2 ? silvC : sunC, .55 * a * (1 - i / 46)); c.lineWidth = 1.6; c.beginPath(); c.moveTo(1380 - w + 12 * Math.sin(t * 1.3 + i), y); c.lineTo(1380 + w + 12 * Math.sin(t * 1.3 + i), y); c.stroke(); }
}
function vtext(c, str, x, y, size, colr, a, font, gap = 1.22) {
  c.font = `${size}px ${font}`; c.fillStyle = rgba(colr, a); c.textAlign = 'center'; c.textBaseline = 'middle';
  [...str].forEach((ch, i) => { if (ch === '，') { c.fillText('，', x + size * .3, y + i * size * gap - size * .25); } else c.fillText(ch, x, y + i * size * gap); });
}
function seal(c, x, y, s, a, text = '圆满') {
  c.save(); c.globalAlpha = a; c.fillStyle = '#b8352a'; c.translate(x, y); c.rotate(-.03);
  c.beginPath(); c.roundRect ? c.roundRect(-s / 2, -s / 2, s, s, s * .08) : c.rect(-s / 2, -s / 2, s, s); c.fill();
  c.fillStyle = '#f4ead8'; c.font = `${s * .36}px "Ma Shan Zheng","STKaiti","KaiTi",serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(text[0], s * .19, -s * .2); c.fillText(text[1], s * .19, s * .2); c.fillText('印', -s * .2, 0);
  c.restore();
}
const SERIF = '"Noto Serif SC","Songti SC","SimSun",serif', BRUSH = '"Ma Shan Zheng","STKaiti","KaiTi",serif';
function drawText(c, t, st) {
  const tc = mixC([58, 52, 48], [222, 226, 240], st.night);
  for (const [t0, t1, cols, src] of TEXT) {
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
  const ta = (1 - ss(5.2, 6.3, t)) * ss(.4, 1.6, t);
  if (ta > .01) { vtext(c, '落日亲吻银光海', 470, 200, 74, [43, 40, 44], ta, BRUSH, 1.08); seal(c, 400, 760, 62, ta * .95); vtext(c, '圆满版', 400, 220, 22, [90, 80, 70], ta * .8, SERIF, 1.4); }
  const fa = ss(273.2, 276, t);
  if (fa > .01) { vtext(c, '落日亲吻银光海', 470, 200, 74, [43, 40, 44], fa, BRUSH, 1.08); seal(c, 400, 760, 62, fa * .95); vtext(c, '圆满版', 400, 220, 22, [90, 80, 70], fa * .8, SERIF, 1.4); }
}
const flashes = [[35.764, .25], [58.621, .18], [84.336, .55], [150.76, .25], [179.715, .6], [201.24, .35]];

function render(t) {
  t = clamp(t, 0, DUR + 30);
  const st = stateAt(Math.min(t, DUR)), nk = st.night;
  const inkC = mixC(INK, INKN, nk), sunC = mixC(SUN, SUNN, nk), goldC = mixC(GOLD, GOLDN, nk), silvC = mixC(SILV, SILVN, nk);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0e0d0c'; ctx.fillRect(0, 0, cv.width, cv.height);
  const k = scale * dpr;
  ctx.setTransform(1, 0, 0, 1, ox * dpr, oy * dpr);
  ctx.drawImage(paper, 0, 0);
  if (nk > .001) { ctx.globalAlpha = nk; ctx.drawImage(night, 0, 0); ctx.globalAlpha = 1; }
  ctx.setTransform(k, 0, 0, k, ox * dpr, oy * dpr);
  if (st.warm > .01) { ctx.fillStyle = rgba([255, 170, 110], .07 * st.warm * (1 - nk)); ctx.fillRect(0, 0, W, H); }
  if (st.dim > .01) { ctx.fillStyle = rgba([60, 50, 40], .22 * st.dim); ctx.fillRect(0, 0, W, H); }
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  // 相机
  const cz = st.cam.z; ctx.translate(W / 2 + st.cam.x, H / 2 + st.cam.y); ctx.scale(cz, cz); ctx.translate(-W / 2, -H / 2);
  ctx.globalAlpha = st.fade;
  if (nk > .01) for (let i = 0; i < STARS.length; i++) { const s = STARS[i]; if (s.y > st.hy - 10) continue; const tw = .55 + .45 * Math.sin(t * (1 + s.s) + s.ph); ctx.fillStyle = rgba([235, 238, 255], nk * tw * (.3 + .3 * s.s)); ctx.beginPath(); ctx.arc(s.x, s.y, s.s * .8, 0, TAU); ctx.fill(); }
  drawMountains(ctx, t, inkC);
  drawGlow(ctx, st, sunC);
  drawChurchRays(ctx, t, sunC);
  drawDisc(ctx, st, sunC, nk);
  // 水面倒影：离屏绘制镜像，再按水平条带错位贴回
  const pw = reflC.width, ph = reflC.height;
  rctx.setTransform(1, 0, 0, 1, 0, 0); rctx.clearRect(0, 0, pw, ph);
  rctx.setTransform(k, 0, 0, k, 0, 0);
  rctx.translate(W / 2 + st.cam.x, H / 2 + st.cam.y); rctx.scale(cz, cz); rctx.translate(-W / 2, -H / 2);
  rctx.transform(1, 0, 0, -.62, 0, 1.62 * st.hy);
  rctx.save(); rctx.beginPath(); rctx.rect(-400, -400, W + 800, st.hy + 400); rctx.clip();
  drawGlow(rctx, st, sunC); drawDisc(rctx, st, sunC, nk);
  brush(rctx, st.sun, sunC, 1); brush(rctx, st.ink, inkC, 1);
  rctx.restore();
  const hyPx = ((st.hy - H / 2) * cz + H / 2 + st.cam.y) * k;
  const band = Math.max(2, Math.round(3 * k));
  ctx.save(); ctx.setTransform(1, 0, 0, 1, ox * dpr, oy * dpr);
  for (let y = Math.max(0, Math.floor(hyPx)); y < ph; y += band) {
    const depth = (y - hyPx) / (ph - hyPx + 1);
    const dx = (Math.sin(y * .045 / k + t * 2.2) * 5 + Math.sin(y * .11 / k - t * 3.1) * 2.5) * (.3 + depth * 1.6) * k;
    ctx.globalAlpha = st.refl * st.fade * (1 - depth) ** 1.3;
    ctx.drawImage(reflC, 0, y, pw, band, dx, y, pw, band);
  }
  ctx.restore();
  ctx.globalAlpha = st.fade;
  drawLayers(ctx, st, t, inkC);
  drawRipples(ctx, t, inkC, sunC, goldC, silvC);
  drawSparks(ctx, t, silvC, sunC, st.hy);
  echo(ctx, st.ink, inkC, st.echoI, goldC);
  echo(ctx, st.sun, sunC, st.echoS, goldC);
  brush(ctx, st.ink, inkC, 1, nk * .8, goldC);
  brush(ctx, st.sun, sunC, 1, .25 + nk * .7, goldC);
  if (st.tips > .01) for (const [L, cc] of [[st.sun, sunC], [st.ink, inkC]]) { const q = L.p[Math.ceil(L.b * (N - 1))]; ctx.fillStyle = rgba(cc, st.tips * L.o); ctx.beginPath(); ctx.arc(q[0], q[1], 4.2, 0, TAU); ctx.fill(); }
  drawNodes(ctx, t, st, goldC);
  drawFire(ctx, t, sunC, inkC, goldC);
  drawWedding(ctx, t, st, goldC, sunC);
  drawKiss(ctx, t, st, sunC, silvC);
  ctx.restore();
  ctx.globalAlpha = 1;
  let fl = 0; for (const [ft, fa] of flashes) { const d = t - ft; if (d >= 0 && d < 3) fl += fa * Math.exp(-d / .4); }
  if (fl > .005) { ctx.fillStyle = rgba(mixC([255, 236, 210], [255, 250, 235], nk), fl); ctx.fillRect(0, 0, W, H); }
  drawText(ctx, t, st);
}
window.__render = render; window.__state = stateAt;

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
  } else { el.currentTime = at; const pr = el.play(); if (pr) pr.catch(() => say('浏览器拦截了声音，请按空格重新播放')); elT = { mt: at, pt: performance.now() }; }
  playing = true; $('pp').textContent = '❚❚';
}
function pause() {
  if (!playing) return; pausedAt = clamp(now(), 0, DUR); playing = false; $('pp').textContent = '▶';
  if (buf && src) { src.onended = null; try { src.stop(); } catch (e) { } src = null; } else if (el) el.pause();
}
function toggle() { if (playing) pause(); else play(pausedAt >= DUR - .1 ? 0 : pausedAt); }
function seek(t) { if (playing) play(t); else { pausedAt = clamp(t, 0, DUR); lastT = -1; } }
let toastT = 0; function say(s) { toast.textContent = s; toast.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => toast.classList.remove('on'), 1200); }

async function load() {
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 48000 });
  } catch (e) { actx = new (window.AudioContext || window.webkitAudioContext)(); }
  try {
    const res = await fetch('audio.mp4'); if (!res.ok) throw new Error(res.status);
    const total = +res.headers.get('Content-Length') || 0, reader = res.body.getReader(), parts = []; let got = 0;
    for (; ;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; go.textContent = total ? `载入中 ${Math.round(got / total * 100)}%` : `载入中 ${(got / 1048576).toFixed(1)} MB`; }
    const ab = new Uint8Array(got); let o = 0; for (const p of parts) { ab.set(p, o); o += p.length; }
    go.textContent = '解码中';
    buf = await new Promise((ok, no) => { const r = actx.decodeAudioData(ab.buffer, ok, no); if (r && r.then) r.then(ok, no); });
    // 若解码器保留了 AAC 编码器起始帧（约 2112 采样），时间零点后移
    const frames = buf.length * 48000 / buf.sampleRate, extra = frames - S.valid_frames;
    lead = extra > 1800 ? 2112 / 48000 : 0;
  } catch (e) {
    buf = null; el = new Audio('audio.mp4'); el.preload = 'auto';
    await new Promise(r => { el.addEventListener('canplaythrough', r, { once: true }); el.addEventListener('error', r, { once: true }); setTimeout(r, 4000); });
  }
  go.disabled = false; go.textContent = '播 放';
}
// iPhone / iPad 静音模式下 Web Audio 默认无声：声明媒体播放会话，并用一段静音 <audio> 打开播放通道
const SILENT = 'data:audio/wav;base64,UklGRmQGAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YUAGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
function useElement() {
  if (src) { src.onended = null; try { src.stop(); } catch (e) { } src = null; }
  buf = null; el = new Audio('audio.mp4'); el.preload = 'auto'; el.playsInline = true;
}
go.addEventListener('click', async () => {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { }
  try { const u = new Audio(SILENT); u.playsInline = true; u.play().catch(() => { }); } catch (e) { }
  if (actx && buf) {
    try { await Promise.race([actx.resume(), new Promise(r => setTimeout(r, 800))]); } catch (e) { }
    if (actx.state !== 'running') useElement();
  }
  gate.classList.add('gone'); document.body.classList.add('started'); play(0); wake();
  setTimeout(() => {
    if (buf && actx.state !== 'running') { const at = now(); useElement(); play(at); say('已切换为普通音频播放'); }
    else if (el && el.paused && playing) say('浏览器拦截了声音，请按空格重新播放');
  }, 1200);
});
// 任何一次点击或按键都顺手唤醒音频引擎
const unlock = () => { try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { } if (actx && actx.state !== 'running') actx.resume().catch(() => { }); };
addEventListener('pointerdown', unlock, true); addEventListener('keydown', unlock, true);
$('pp').addEventListener('click', toggle);
$('fs').addEventListener('click', () => { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); } catch (e) { } });
$('track').addEventListener('click', e => { const r = e.currentTarget.getBoundingClientRect(); seek((e.clientX - r.left) / r.width * DUR); });
addEventListener('keydown', e => {
  if (!gate.classList.contains('gone')) return;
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
requestAnimationFrame(frame);
load();
}
