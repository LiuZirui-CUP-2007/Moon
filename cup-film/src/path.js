// The emblem line. Everything here lives in "seal space": origin at the emblem's centre, outer ring radius 1, plane z = 0.
// The line and one continuous camera are shared by the whole film; the worlds behind them change and are built to fit.
import * as THREE from 'three';
import S from '../assets/strokes.json';
import { BAR, BEAT, CUT, bar, key, ss, sss, clamp, lerp } from './timeline.js';
export const CL = [-.1922, .0483], CR = [.1931, .0125], RR = .2475; // the two curves' true circles
const TAU = Math.PI * 2, circle = (r, a0, d = 1) => Array.from({ length: 721 }, (_, i) => { const a = a0 - d * i / 720 * TAU; return [Math.cos(a) * r, Math.sin(a) * r]; });
export const R_IN = .7243, R_OUT = .9822;
// each stroke is drawn between two musical moments, always while something in the shot has the same shape
export const STROKES = {
  larc: [bar(1) + .06, bar(4) - BEAT * .75, S.larc], rarc: [bar(4), bar(5) + BAR * .75, S.rarc],
  hookL: [bar(6), bar(7) + BAR * .5, S.hookL], hookU: [bar(6) + BEAT * .5, bar(7) + BAR * .62, S.hookU],
  lleg: [bar(7) + 2 * BEAT, bar(8) + 3 * BEAT, S.lleg], rleg: [bar(7) + 2 * BEAT, bar(8) + 3 * BEAT, S.rleg], base: [bar(9), bar(10) - .10, S.base],
  inner: [bar(10), bar(10) + BAR * .92, circle(R_IN, Math.PI / 2, -1)], outer: [bar(11), bar(12) + 2 * BEAT, circle(R_OUT, -Math.PI / 2)]
};
// progress leaps on each beat and coasts in between
const step = (x, m) => { const b = Math.floor(x), f = x - b; return b + lerp(f, 1 - (1 - f) ** 3, m); }, surge = k => k === 'rarc' ? .16 : .62; // a boat draws that one, and boats do not leap
for (const k in STROKES) { const s = STROKES[k], [a, b, p] = s; s.beats = (b - a) / BEAT; const L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); s.len = L.at(-1); s.cum = L.map(x => x / s.len); }
export const progress = (k, t) => { const [a, b] = STROKES[k], n = STROKES[k].beats, x = clamp((t - a) / (b - a)); return x >= 1 ? 1 : step(x * n, surge(k)) / step(n, surge(k)); };
export const pointAt = (k, u) => { const s = STROKES[k], p = s[2], c = s.cum; let i = 1; while (i < c.length - 1 && c[i] < u) i++; const f = clamp((u - c[i - 1]) / Math.max(1e-9, c[i] - c[i - 1])); return [lerp(p[i - 1][0], p[i][0], f), lerp(p[i - 1][1], p[i][1], f)]; };
// when does the pen reach parameter u?  (inverse of progress, by bisection)
export const timeAt = (k, u) => { const [a, b] = STROKES[k]; if (u <= 0) return a; if (u >= 1) return b; let lo = a, hi = b; for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; progress(k, m) < u ? lo = m : hi = m; } return (lo + hi) / 2; };
export const heads = t => { const h = []; for (const k in STROKES) { const [a, b] = STROKES[k]; if (t >= a && t < b) h.push([...pointAt(k, progress(k, t)), k]); } return h; };
// one position for scene lighting; glides when the pen lifts between strokes
export const headLight = (t, out = new THREE.Vector3()) => { const at = t => { const h = heads(t); if (h.length) return [h.reduce((s, p) => s + p[0], 0) / h.length, h.reduce((s, p) => s + p[1], 0) / h.length]; let best = null; for (const k in STROKES) if (STROKES[k][1] <= t && (!best || STROKES[k][1] >= STROKES[best][1])) best = k; return best ? pointAt(best, 1) : pointAt('larc', 0); }; let x = 0, y = 0; for (let i = 0; i < 5; i++) { const p = at(t - i * .03); x += p[0] / 5; y += p[1] / 5; } return out.set(x, y, 0); };

// ---------- the camera.  It only ever travels along one straight line: the axis through the emblem's centre.  Over the solar plant, the river and the
// city that is a plain vertical climb, in front of the turbines and the platform a plain step backwards.  It never turns, tilts, rolls or follows
// the beat, and it never changes direction: from the first stroke to the finished emblem it is a single slow retreat.
export const FOV = 40; const TF = Math.tan(FOV * Math.PI / 360), H0 = .74;
const T_IN = 1.85, HH = [[T_IN, H0], [bar(4), .757], [bar(6), .80], [bar(7), .885], [bar(8), 1.0], [bar(9), 1.055], [bar(10), 1.08], [bar(11), 1.10], [bar(13), 1.12], [bar(15), 1.13]].map(([t, h]) => [t, Math.log(h)]);
// how far the time-stop orbit may swing in each world: [yaw, up, down], in radians, so nobody ends up inside a wall or under the floor
const CAPS = [[CUT.bore, [1.2, .9, .11]], [CUT.pump, [.085, .045, .045]], [CUT.wind, [.75, .70, .60]], [CUT.storm, [.9, .7, .7]], [CUT.stacks, [.95, .50, .035]], [CUT.utube, [.9, .45, .045]], [CUT.stars, [.24, .18, .18]], [CUT.earth, [.6, .35, .05]], [CUT.city, [9, 1.3, 1.3]], [CUT.form, [1.2, .8, .42]], [99, [1.05, .8, .8]]];
// the opening is one crane move in two straight parts: level flight over the dunes at a constant height, with the one light held on the centre line, then a plumb drop
// onto it, through the crown of the derrick to its rotary table.  The flight is timed by the angle at which the light is seen, so it sweeps under the lens evenly.
const DEG = Math.PI / 180, ZF = 98;
function opening(t) {
  const b = lerp(8.4, 90, sss(-.05, 1.42, t)) * DEG, z = Math.exp(lerp(Math.log(ZF), Math.log(H0 / TF), sss(.78, T_IN, t))), y = -z / Math.tan(b), p = -b + 14.6 * DEG * (1 - ss(.1, 1.3, t)), s = Math.sin(p), c = Math.cos(p), L = Math.hypot(y, z), dir = new THREE.Vector3(0, c, s), pos = new THREE.Vector3(0, y, z);
  return { pos, tar: pos.clone().addScaledVector(dir, L), up: new THREE.Vector3(0, -s, c), fov: FOV + 13 * (1 - sss(.8, T_IN, t)), dist: L, near: .05, far: 40, lim: 1, caps: t < .6 ? [.5, .14, .015] : [.12, .08, .02] };
}
// then the fall goes on through the open table: how far above the drill floor the camera still is, 1 = where it hovers, 0 = level with the hole
export const WELL = .22, dive = t => Math.max(1e-3, 1 - clamp((t - 1.88) / (CUT.bore + .05 - 1.88)) ** 2.5);
// over the city, and only there, the lens leaves its axis: it leans over until the towers stand up, swings once around the emblem so that they
// slide past each other, takes the two heavy beats like a blow, and is back on the axis before the lights go out
const LEAN = [[CUT.city - .05, 0], [CUT.city + 1.05, 1.02], [CUT.city + 1.55, .97], [CUT.form + .02, 0]], SWING = [[CUT.city - .05, 0], [CUT.city + .70, .36], [CUT.city + 1.75, -.24], [CUT.form + .02, 0]], NEAR = [[CUT.city, 0], [CUT.city + 1.2, -.13], [CUT.form + .02, 0]];
const blow = (t, b) => { const x = t - b; return x < 0 ? 0 : (1 - Math.exp(-x * 60)) * Math.exp(-x * 7.5); };
export function rig(t) {
  if (t < T_IN) return opening(t);
  const d = Math.exp(key(HH, t)) / TF;
  if (t > LEAN[0][0] && t < CUT.form + .02) {
    const p = key(LEAN, t), y = key(SWING, t), r = d * Math.exp(key(NEAR, t)), s = blow(t, bar(13)) + .8 * blow(t, bar(14)), j = (f, q) => Math.sin(t * f + q) * s;
    const pos = new THREE.Vector3(Math.sin(y) * Math.sin(p), -Math.sin(p) * Math.cos(y), Math.cos(p)).multiplyScalar(r), tar = new THREE.Vector3(.016 * j(47, 0), .020 * j(61, 1), 0), up = new THREE.Vector3(-Math.sin(y) * Math.cos(p), Math.cos(p) * Math.cos(y), Math.sin(p));
    return { pos: pos.add(new THREE.Vector3(.020 * j(53, 2), .016 * j(43, 4), .014 * j(67, 3))), tar, up, roll: .010 * j(39, 5), fov: FOV, dist: r, near: .05, far: 40, lim: 1, caps: [9, .9, Math.max(.03, 1.2 - p)], fl: new THREE.Vector3(0, 0, 1), fh: .66 }; // fl, fh: stay above the roofs
  }
  return { pos: new THREE.Vector3(0, 0, d), tar: new THREE.Vector3(0, 0, 0), up: new THREE.Vector3(0, 1, 0), fov: FOV, dist: d, near: .05, far: 40, lim: 1, caps: CAPS.find(c => t < c[0])[1] };
}
// put the shared camera into a scene's own units.  frame = { K: units per seal unit, o: seal-space point at the scene's origin, flat: true when the emblem lies on the ground }
export function framed(frame, start, extra = {}) {
  const { K = 1, o = [0, 0, 0], flat = false } = frame, m = v => flat ? new THREE.Vector3(v.x, v.z, -v.y) : v;
  return T => { const c = rig(start + T), O = new THREE.Vector3(...o), e = typeof extra === 'function' ? extra(T, c) : extra; c.pos = m(c.pos.sub(O).multiplyScalar(K)); c.tar = m(c.tar.sub(O).multiplyScalar(K)); c.up = m(c.up); if (c.fl) { c.fl = m(c.fl); c.fh *= K; } c.near *= K; c.far = 60 * K; c.focus = c.dist * K; return Object.assign(c, e); };
}
export const toFrame = ({ K = 1, o = [0, 0, 0] }, p, out = new THREE.Vector3()) => out.set((p.x - o[0]) * K, (p.y - o[1]) * K, ((p.z ?? 0) - o[2]) * K);
// closed outline of the two circles fused together (what the first two strokes trace), notch rounded by k
export function fig8(r, n = 360, k = .05) {
  const smin = (a, b) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; }, c = [(CL[0] + CR[0]) / 2, (CL[1] + CR[1]) / 2], P = [];
  for (let i = 0; i < n; i++) { const a = i / n * TAU, dx = Math.cos(a), dy = Math.sin(a); let lo = 0, hi = 3; for (let j = 0; j < 28; j++) { const m = (lo + hi) / 2, x = c[0] + dx * m, y = c[1] + dy * m; smin(Math.hypot(x - CL[0], y - CL[1]), Math.hypot(x - CR[0], y - CR[1])) < r ? lo = m : hi = m; } P.push([c[0] + dx * lo, c[1] + dy * lo]); }
  return P;
}
// surface through concentric outlines: profile = [[outward, z], ...].  Each ring is the true outline at that distance, so nothing folds over in the notch.
export function shell8(prof, K = 1, n = 360) {
  const L = prof.map(([o]) => fig8(RR + o, n, .05 + Math.max(0, o) * .6)), m = prof.length, pos = [], v = (i, j) => [L[j % m][i % n][0] * K, L[j % m][i % n][1] * K, prof[j % m][1] * K];
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = v(i, j), b = v(i + 1, j), c = v(i, j + 1), d = v(i + 1, j + 1); pos.push(...a, ...b, ...c, ...b, ...d, ...c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g;
}
