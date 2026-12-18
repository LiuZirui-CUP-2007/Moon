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
function inkB(t) { const u = t - 6.45; return [5 + 2.7 * u, .05 + .95 * ecgC(t), 12 + 3.2 * Math.sin(.38 * u) + .15 * u]; }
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
const WC = [NX, 5.2, zJ(144.76) + 10];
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
    const e = wedHeads(172.289), k = E(P(t, 172.29, deepT[0] - .05));
    return { ink: bez(e.ink, add(WC, [-6, 9, -4]), NP, k), sun: bez(e.sun, add(WC, [6, 9, 4]), NP, k) };
  }
  let j = bs(deepT, t); j = clamp(j, 0, 7);
  const u = E(P(t, deepT[j], MER_END[j])), a = j % 2 ? PI * (1 - u) : PI * u;
  return { ink: meridian(j, a, 0), sun: meridian(j, a, 1) };
}
// 婚礼物件（戒指、缠绕、浑天仪）整体缓慢旋转；鼓点时轻微胀缩
function wedYaw(t) { const x = Math.max(0, t - 146); return .17 * (x - (1 - Math.exp(-x))) + .12 * Math.max(0, t - 179.7) ** 1.3 * .3; }
function sW(t) {
  const h = wedHeads(t), az = -.55 + .045 * (t - 145), back = ss(172.3, 178, t), dist = lerp(15, 27, back) - 3 * ss(190, 201, t);
  const night = ss(174, 179.3, t) * (1 - ss(201.3, 203.4, t));
  return st0({ ink: h.ink, sun: h.sun, cam: { p: add(WC, [dist * Math.sin(az), 2.6 + 5 * back, -dist * Math.cos(az)]), q: add(WC, [0, -.3 + 1.5 * back, 0]) }, so: { c: [NX, 5 - 2 * back, WC[2] + 150], r: 8, o: .9 * (1 - night) }, night, warm: .4 * (1 - night), tl: 64, fog: 200 });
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
  return st0({ ink: pr.ink, sun: pr.sun, cam: { p: add(m, [-9 * Math.sin(yw), 2.2 + .8 * Math.sin(.07 * u), -9 * Math.cos(yw)]), q: add(m, [0, .9, 10]) }, so: { c: [m[0] + 6, lerp(16, 5.5, E(k)), m[2] + 170], r: 9, d: .5, o: .95 }, warm: lerp(.2, .7, k), night: 1 - ss(201.3, 203.4, t), tl: 40 });
}
// S/T 回望：回到开头的构图——墨线贴海前行，主旋律的每个音在两线上同时跳动；橙线再描一次太阳
const RT = pairR(248.36), X0 = RT.ink[0], Z0 = RT.ink[2];
const sunObjT = t => ({ c: [X0 + 2.6 * clamp(t - 248.36, 0, 22.72) + 6, lerp(9, 3.6, E(P(t, 248.36, 271.08))) - 3.6 * E(P(t, 271.08, 276.2)), Z0 + 72], r: 7, d: .5 + .25 * ss(266, 272, t), o: .95 });
function inkT(t) { const u = t - 248.36; return [X0 + 2.6 * u, .05 + .75 * ecgMel(t), Z0 + 3 * Math.sin(.35 * u)]; }
function sunT(t) { const so = sunObjT(t), u = t - 248.36; return sunOnCircle(so, PI / 2 - TAU * u / 11.36, 1 - .08 * P(u, 0, 22) + .05 * ecgMel(t)); }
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
  let sun = bez(sunT(271.08), [lerp(so.c[0], KP[0], .5), so.c[1] + 2, lerp(so.c[2], KP[2], .55)], KP, k);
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
function mixS(A, B, k) {
  if (Array.isArray(B)) return B.map((v, i) => lerp(A[i], v, k));
  if (typeof B === 'number') return lerp(A, B, k);
  const o = {}; for (const key in B) o[key] = A[key] === undefined ? B[key] : mixS(A[key], B[key], k); return o;
}
function stateAt(t) {
  t = clamp(t, 0, DUR);
  const i = Math.max(0, bs(SECTt, t)), [t0, d, fn] = SECT[i], cur = fn(t);
  if (i > 0 && d > 0 && t < t0 + d) return mixS(SECT[i - 1][2](t), cur, E((t - t0) / d));
  return cur;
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

// 婚礼物件的刚体变换（按笔迹的“书写时刻”τ 选择）
function wedXform(t) {
  const yaw = wedYaw(t), tilt = .16 * Math.sin(.13 * t), sc = 1 + .035 * drums(t);
  return p => { let v = sub(p, WC); v = rotY(v, yaw); v = rotX(v, tilt); return add(WC, mul(v, sc)); };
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
const RIPt = RIP.map(r => r.t), RINGt = RINGS.map(r => r.t);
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

// ---------- 渲染 ----------
const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
let scale = 1, ox = 0, oy = 0, dpr = 1, paper, night;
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
}
const INK = [40, 37, 42], INKN = [214, 222, 240], SUN = [200, 72, 44], SUNN = [246, 150, 98], GOLD = [198, 152, 74], GOLDN = [240, 206, 130], SILV = [150, 162, 184], SILVN = [220, 230, 250];
const mixC = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${clamp(a)})`;

// 相机
let CAM = null;
function setCam(p, q, roll) {
  const f = nrm(sub(q, p)), r = nrm(cross(UP, f)), u = cross(f, r);
  CAM = { p, f, r, u, cr: Math.cos(roll), sr: Math.sin(roll) };
}
const proj = (w, out) => {
  const dx = w[0] - CAM.p[0], dy = w[1] - CAM.p[1], dz = w[2] - CAM.p[2];
  const z = dx * CAM.f[0] + dy * CAM.f[1] + dz * CAM.f[2]; if (z < .25) return null;
  const x = dx * CAM.r[0] + dy * CAM.r[1] + dz * CAM.r[2], y = dx * CAM.u[0] + dy * CAM.u[1] + dz * CAM.u[2];
  const X = x * CAM.cr + y * CAM.sr, Y = -x * CAM.sr + y * CAM.cr;
  out = out || [0, 0, 0]; out[0] = W / 2 + F * X / z; out[1] = H / 2 - F * Y / z; out[2] = z; return out;
};
const projDir = d => { const z = dot(d, CAM.f); if (z < .02) return null; const x = dot(d, CAM.r), y = dot(d, CAM.u); const X = x * CAM.cr + y * CAM.sr, Y = -x * CAM.sr + y * CAM.cr; return [W / 2 + F * X / z, H / 2 - F * Y / z]; };

// 笔迹：按书写时刻取样、投影，按线宽与透明度分桶后一次描完
const BK = new Map();
// 橙线描在太阳上的部分随太阳一起移动（太阳在无穷远处，跟随镜头）
const ATT = [[0, 35.042], [248.36, 1e9]];
const attEnd = tau => { for (const [a, b] of ATT) if (tau >= a && tau < b) return b; return 0; };
function trail(A, t, tl, colr, wW, oMul, startTau, refl, fog, xf, att, minPx = 1.1) {
  BK.clear();
  const i1 = Math.floor(t * RATE), i0 = Math.max(Math.ceil(startTau * RATE), Math.floor((t - tl) * RATE), 0);
  let prev = null, prevKey = -1, px = 0, py = 0, cnt = 0;
  const q = [0, 0, 0], tmp = [0, 0, 0];
  for (let i = i0; i <= i1 + 1; i++) {
    let w;
    if (i === i1 + 1) w = at3(A, t); else w = [A[i * 3], A[i * 3 + 1], A[i * 3 + 2]];
    const tau = i === i1 + 1 ? t : i / RATE;
    if (xf) { const k = wedW(tau); if (k > 0) w = lv(w, xf(w), k); }
    if (att) { const e = attEnd(tau); if (e) { const c1 = at3(SCN, Math.min(t, e)), c0 = at3(SCN, tau); w = [w[0] + c1[0] - c0[0], w[1] + c1[1] - c0[1], w[2] + c1[2] - c0[2]]; } }
    let hf = 1;
    if (refl) { if (w[1] < .03) { prev = null; continue; } hf = Math.exp(-w[1] / 1.6); w = [w[0] + .06 * Math.sin(w[2] * 2.3 + t * 2), -w[1], w[2]]; }
    const s = proj(w, q);
    if (!s) { prev = null; continue; }
    if (prev && Math.abs(s[0] - px) + Math.abs(s[1] - py) < .7 && i <= i1) continue;
    const age = t - tau, fa = (1 - ss(tl - 8, tl, age)) * clamp(1.3 - s[2] / fog) * oMul * hf;
    let wpx = wW * F / s[2]; let a = fa;
    if (wpx < minPx) { a *= Math.max(.55, (wpx / minPx) ** .4); wpx = minPx; }
    if (wpx > 7) wpx = 7;
    if (prev && a > .01 && (Math.max(s[0], px) > -50 && Math.min(s[0], px) < W + 50 && Math.max(s[1], py) > -50 && Math.min(s[1], py) < H + 50)) {
      const key = Math.round(wpx * 4) * 32 + Math.round(a * 24);
      let b = BK.get(key); if (!b) { b = { p: new Path2D(), last: -2 }; BK.set(key, b); }
      if (b.last !== cnt - 1) b.p.moveTo(px, py);
      b.p.lineTo(s[0], s[1]); b.last = cnt;
    }
    prev = true; px = s[0]; py = s[1]; cnt++;
  }
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [key, b] of BK) { ctx.lineWidth = (key >> 5) / 4; ctx.strokeStyle = rgba(colr, (key & 31) / 24); ctx.stroke(b.p); }
}
function ring3(c, e1, e2, R, n = 72) { const pts = []; for (let i = 0; i <= n; i++) { const a = i / n * TAU; pts.push(add(c, add(mul(e1, R * Math.cos(a)), mul(e2, R * Math.sin(a))))); } return pts; }
function poly3(pts, colr, a, wW, minW = .5) {
  ctx.beginPath(); let on = false, zs = 0, n = 0;
  for (const p of pts) { const s = proj(p); if (!s) { on = false; continue; } if (!on) ctx.moveTo(s[0], s[1]); else ctx.lineTo(s[0], s[1]); on = true; zs += s[2]; n++; }
  if (!n) return; ctx.lineWidth = Math.max(minW, Math.min(5, wW * F / (zs / n))); ctx.strokeStyle = rgba(colr, a); ctx.stroke();
}
function horizonPts() {
  const pts = []; const yaw = Math.atan2(CAM.f[0], CAM.f[2]);
  for (let i = -40; i <= 40; i++) { const a = yaw + i * .05, d = [Math.sin(a), 0, Math.cos(a)]; const s = projDir(d); if (s) pts.push(s); }
  return pts;
}
function render(t) {
  t = clamp(t, 0, DUR + 30); const tt = Math.min(t, DUR);
  const st = stateAt(tt), nk = st.night;
  setCam(at3(CP, tt), at3(CQ, tt), st.roll);
  const inkC = mixC(INK, INKN, nk), sunC = mixC(SUN, SUNN, nk), goldC = mixC(GOLD, GOLDN, nk), silvC = mixC(SILV, SILVN, nk);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#0e0d0c'; ctx.fillRect(0, 0, cv.width, cv.height);
  const k = scale * dpr;
  ctx.setTransform(1, 0, 0, 1, ox * dpr, oy * dpr); ctx.drawImage(paper, 0, 0);
  if (nk > .001) { ctx.globalAlpha = nk; ctx.drawImage(night, 0, 0); ctx.globalAlpha = 1; }
  ctx.setTransform(k, 0, 0, k, ox * dpr, oy * dpr);
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  if (st.warm > .01) { ctx.fillStyle = rgba([255, 170, 110], .07 * st.warm * (1 - nk)); ctx.fillRect(0, 0, W, H); }
  { const dk = 4 * nk * (1 - nk); if (dk > .01) { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, rgba([92, 70, 120], .45 * dk)); g.addColorStop(.55, rgba([226, 120, 92], .38 * dk)); g.addColorStop(1, rgba([70, 60, 100], .3 * dk)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); } }
  // 星空
  if (nk > .01) for (const s of STARS) { const q = projDir(s.d); if (!q || q[0] < -5 || q[0] > W + 5 || q[1] < -5 || q[1] > H + 5) continue; const tw = .55 + .45 * Math.sin(t * (1 + s.s) + s.ph); ctx.fillStyle = rgba([235, 238, 255], nk * tw * (.3 + .3 * s.s)); ctx.beginPath(); ctx.arc(q[0], q[1], s.s * .8, 0, TAU); ctx.fill(); }
  // 海平线（无穷远）
  const hz = horizonPts();
  // 太阳：光晕、日轮（被海面遮住下半）、海面上的光路
  const so = st.so, sc = proj(so.c);
  if (sc && so.o > .01) {
    const R = F * so.r * (so.d || 1) / sc[2];
    const g = ctx.createRadialGradient(sc[0], sc[1], R * .6, sc[0], sc[1], R * 6);
    g.addColorStop(0, rgba(mixC(sunC, [255, 200, 140], .4), .28 * so.o * (.6 + st.warm * .5))); g.addColorStop(.4, rgba(sunC, .08 * so.o)); g.addColorStop(1, rgba(sunC, 0));
    ctx.fillStyle = g; ctx.fillRect(sc[0] - R * 6, sc[1] - R * 6, R * 12, R * 12);
    ctx.save();
    if (hz.length > 1) { ctx.beginPath(); ctx.moveTo(hz[0][0], -2000); for (const p of hz) ctx.lineTo(p[0], p[1]); ctx.lineTo(hz[hz.length - 1][0], -2000); ctx.closePath(); ctx.clip(); }
    const g2 = ctx.createRadialGradient(sc[0] - R * .3, sc[1] - R * .3, R * .1, sc[0], sc[1], R);
    g2.addColorStop(0, rgba(mixC(sunC, [255, 214, 176], .35), so.o)); g2.addColorStop(.8, rgba(sunC, so.o * .92)); g2.addColorStop(1, rgba(sunC, so.o * .6));
    ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(sc[0], sc[1], R, 0, TAU); ctx.fill();
    ctx.restore();
    // 海面光路：从脚下延伸到太阳下方
    const base = [so.c[0], 0, so.c[2]], dir = sub(base, [CAM.p[0], 0, CAM.p[2]]), dl = len(dir);
    for (let i = 0; i < 70; i++) {
      const u = (i + .5) / 70, wp = add([CAM.p[0], 0, CAM.p[2]], mul(dir, .08 + .92 * u ** .6));
      const side = nrm(cross(UP, nrm(dir))), half = so.r * (.25 + .9 * u) * (.6 + .4 * Math.sin(t * 2.6 + i * 1.7));
      const a = proj(add(wp, mul(side, -half))), b = proj(add(wp, mul(side, half)));
      if (!a || !b) continue;
      ctx.strokeStyle = rgba(i % 3 ? sunC : silvC, so.o * .45 * (.3 + .7 * u) * (.5 + .5 * Math.sin(t * 3.3 + i))); ctx.lineWidth = Math.max(.6, 2.2 * u);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
  }
  if (hz.length > 1) { ctx.strokeStyle = rgba(inkC, .28); ctx.lineWidth = 1; ctx.beginPath(); hz.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); }
  // 海面：随相机流动的世界坐标水纹
  {
    const cz = CAM.p[2], cx = CAM.p[0], fz = CAM.f[2], fx = CAM.f[0];
    const sp = 2.6, base = Math.floor((cz - 60) / sp);
    for (let j = 0; j < 90; j++) {
      const z = (base + j) * sp; const pts = [];
      for (let i = 0; i <= 26; i++) { const x = cx - 80 + i * 160 / 26; pts.push([x, .03 * Math.sin(x * .7 + z * 1.3 + t * 1.6), z]); }
      const mid = [cx, 0, z], s = proj(mid); const d = s ? s[2] : Math.hypot(z - cz, 0);
      const a = .15 * clamp(1.2 - d / 120) * clamp((d - 1.5) / 6) * st.sea * (1 - .4 * nk);
      if (a > .01) poly3(pts, inkC, a, .012, .5);
    }
  }
  // 远山（余生段）
  {
    const a = ss(204, 208, t) * (1 - ss(244.4, 247.5, t));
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
  // 银光
  {
    const i1 = bs(SPKt, t);
    for (let i = i1; i >= 0; i--) {
      const s = SPK[i], d = t - s.t; if (d > 4) break; if (d > s.life) continue;
      const q = proj(s.p); if (!q) continue;
      const kk = d / s.life, a = (d < .04 ? d / .04 : 1) * (1 - kk) ** 1.6, sz = Math.min(14, s.s * F / q[2] * .12 * (1 + 1.5 * (1 - kk)));
      const colr = s.c === 's' ? sunC : silvC;
      ctx.fillStyle = rgba(colr, a); ctx.beginPath(); ctx.arc(q[0], q[1], Math.max(.8, sz * .35), 0, TAU); ctx.fill();
      ctx.strokeStyle = rgba(colr, a * .6); ctx.lineWidth = .9; ctx.beginPath(); ctx.moveTo(q[0] - sz * 1.8, q[1]); ctx.lineTo(q[0] + sz * 1.8, q[1]); ctx.moveTo(q[0], q[1] - sz * .8); ctx.lineTo(q[0], q[1] + sz * .8); ctx.stroke();
    }
  }
  const xf = (t > 144.5 && t < 205) ? wedXform(t) : null;
  const fade = 1 - .55 * E(P(t, 275.76, 277.76));
  // 倒影
  trail(HI, tt, st.tl, inkC, .022, .22 * fade, 0, true, st.fog, xf);
  trail(HS, tt, st.tl, sunC, .022, .24 * fade, 3.0, true, st.fog, xf, true);
  // 教堂的光束
  {
    const a = ss(58.6, 61, t) * (1 - ss(79.5, 81, t)) * Math.min(1, amp('合唱', t) * 2 + .25);
    if (a > .01) for (let i = 0; i < 26; i++) { const u = i / 25, end = [NX - 3 + 6 * u, 0, ZR - 6 - 22 * hash(i + 40)]; const s0 = proj(add(ROSE, [(u - .5) * 2, 0, 0])), s1 = proj(end); if (!s0 || !s1) continue; const sh = .5 + .5 * Math.sin(t * 1.7 + i * 2.1); const g = ctx.createLinearGradient(s0[0], s0[1], s1[0], s1[1]); g.addColorStop(0, rgba(sunC, .16 * a * sh)); g.addColorStop(1, rgba(sunC, 0)); ctx.strokeStyle = g; ctx.lineWidth = 1 + 3 * sh; ctx.beginPath(); ctx.moveTo(s0[0], s0[1]); ctx.lineTo(s1[0], s1[1]); ctx.stroke(); }
  }
  // 主笔迹
  ctx.save(); ctx.shadowColor = rgba(sunC, .5 + .4 * nk); ctx.shadowBlur = (6 + 10 * nk) * scale * dpr;
  trail(HS, tt, st.tl, sunC, .024, fade, 3.0, false, st.fog, xf, true, 1.6);
  ctx.restore();
  if (nk > .05) { ctx.save(); ctx.shadowColor = rgba(INKN, .6 * nk); ctx.shadowBlur = 10 * nk * scale * dpr; }
  trail(HI, tt, st.tl, inkC, .022, fade, 0, false, st.fog, xf);
  if (nk > .05) ctx.restore();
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
  // 礼花
  if (t > 79.9 && t < 88) fireBeats.forEach((tb, j) => {
    const d = t - tb; if (d < 0 || d > 2.8) return;
    const c = BURST[Math.min(j, 5)], n = 22 + j * 5, Rb = 3 + j * .7;
    for (let i = 0; i < n; i++) {
      const th = Math.acos(1 - 2 * hash(i + j * 50)), ph = TAU * hash(i * 7 + j), dir = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
      const kk = EO(clamp(d / .9)), fa = (1 - clamp((d - .5) / 2.3)) ** 1.5, r1 = Rb * kk, r0 = Rb * clamp((d - .35) / 1.6) ** .7, sag = .5 * d * d;
      const a = proj(add(c, add(mul(dir, r0), [0, -sag * r0 / Rb, 0]))), b = proj(add(c, add(mul(dir, r1), [0, -sag, 0])));
      if (!a || !b) continue;
      ctx.strokeStyle = rgba(i % 3 === 0 ? inkC : i % 3 === 1 ? sunC : goldC, .85 * fa); ctx.lineWidth = Math.max(.6, Math.min(3, .05 * F / b[2]));
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      if (d > .4) { ctx.fillStyle = rgba(goldC, .7 * fa); ctx.beginPath(); ctx.arc(b[0], b[1], Math.max(1, .06 * F / b[2]), 0, TAU); ctx.fill(); }
    }
  });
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
  // 笔尖：像穿线的针
  for (const [A, colr, st0t] of [[HI, inkC, 0], [HS, sunC, 3.0]]) {
    if (t < st0t + .2 || t > 276.5) continue;
    let h = at3(A, tt), h0 = at3(A, tt - .06); if (xf) { const k1 = wedW(tt); h = lv(h, xf(h), k1); h0 = lv(h0, xf(h0), k1); }
    const dir = sub(h, h0), dl = len(dir); if (dl < 1e-4) continue;
    const tip = add(h, mul(dir, .5 / dl)), a = proj(h), b = proj(tip); if (!a || !b) continue;
    const g = ctx.createLinearGradient(a[0], a[1], b[0], b[1]); g.addColorStop(0, rgba([150, 150, 156], .9)); g.addColorStop(1, rgba([200, 200, 206], .1));
    ctx.strokeStyle = g; ctx.lineWidth = Math.max(.8, Math.min(3, .028 * F / a[2])); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    ctx.fillStyle = rgba(colr, .95); ctx.beginPath(); ctx.arc(a[0], a[1], Math.max(1.2, Math.min(4, .03 * F / a[2])), 0, TAU); ctx.fill();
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
  if (e.target.tagName === 'TEXTAREA' || $('lyp').classList.contains('on')) return;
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
  c.font = `${size}px ${font}`; c.fillStyle = rgba(colr, a); c.textAlign = 'center'; c.textBaseline = 'middle';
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
    vtext(c, s, x0 - 56 * shift, y0, sz, tc, alpha * .92, SERIF, 1.3);
    // 这一句正在唱：红点沿着字往下走
    if (t >= a && t < b) { const k = P(t, a, b); c.fillStyle = rgba(SUN, .85 * alpha); c.beginPath(); c.arc(x0 + sz * .82, y0 + k * (s.length - 1) * sz * 1.3, 2.6, 0, TAU); c.fill(); }
  }
}
function drawTitle(c, a) {
  vtext(c, '落日亲吻银光海', 470, 200, 74, [43, 40, 44], a, BRUSH, 1.08); seal(c, 400, 760, 62, a * .95); vtext(c, '圆满版', 400, 220, 22, [90, 80, 70], a * .8, SERIF, 1.4);
}
function drawText(c, t, st) {
  const tc = mixC([58, 52, 48], [222, 226, 240], st.night);
  if (LYR.length) { drawLyrics(c, t, tc); drawPoems(c, t, tc, POEM_GAPS); }
  else drawPoems(c, t, tc, TEXT);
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
