// The emblem line. Everything here lives in "seal space": origin at the emblem's centre, outer ring radius 1, plane z = 0.
// The line and one continuous camera are shared by the whole film; the worlds behind them change and are built to fit.
import * as THREE from 'three';
import S from '../assets/strokes.json';
import { BAR, BEAT, CUT, bar, key, ss, sss, clamp, lerp, kick } from './timeline.js';
export const CL = [-.1922, .0483], CR = [.1931, .0125], RR = .2475; // the two curves' true circles
const TAU = Math.PI * 2, circle = (r, a0, d = 1) => Array.from({ length: 721 }, (_, i) => { const a = a0 - d * i / 720 * TAU; return [Math.cos(a) * r, Math.sin(a) * r]; });
export const R_IN = .7243, R_OUT = .9822;
// each stroke is drawn between two musical moments, always while something in the shot has the same shape
export const STROKES = {
  larc: [bar(1) + .06, bar(3), S.larc], rarc: [bar(3), bar(5) + BAR * .62, S.rarc],
  hookL: [bar(6), bar(7) + BAR * .5, S.hookL], hookU: [bar(6) + BEAT * .5, bar(7) + BAR * .62, S.hookU],
  lleg: [bar(8) + BEAT, bar(9) - .08, S.lleg], rleg: [bar(8) + BEAT, bar(9) - .08, S.rleg], base: [bar(9) + .12, bar(10) - .10, S.base],
  inner: [bar(10), bar(10) + BAR * .92, circle(R_IN, Math.PI / 2, -1)], outer: [bar(11), bar(12) + BAR * .8, circle(R_OUT, -Math.PI / 2)]
};
// progress leaps on each beat and coasts in between
const step = x => { const b = Math.floor(x), f = x - b; return b + lerp(f, 1 - (1 - f) ** 3, .62); };
for (const k in STROKES) { const s = STROKES[k], [a, b, p] = s; s.beats = (b - a) / BEAT; const L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); s.len = L.at(-1); s.cum = L.map(x => x / s.len); }
export const progress = (k, t) => { const [a, b] = STROKES[k], n = STROKES[k].beats, x = clamp((t - a) / (b - a)); return x >= 1 ? 1 : step(x * n) / step(n); };
export const pointAt = (k, u) => { const s = STROKES[k], p = s[2], c = s.cum; let i = 1; while (i < c.length - 1 && c[i] < u) i++; const f = clamp((u - c[i - 1]) / Math.max(1e-9, c[i] - c[i - 1])); return [lerp(p[i - 1][0], p[i][0], f), lerp(p[i - 1][1], p[i][1], f)]; };
// when does the pen reach parameter u?  (inverse of progress, by bisection)
export const timeAt = (k, u) => { const [a, b] = STROKES[k]; if (u <= 0) return a; if (u >= 1) return b; let lo = a, hi = b; for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; progress(k, m) < u ? lo = m : hi = m; } return (lo + hi) / 2; };
export const heads = t => { const h = []; for (const k in STROKES) { const [a, b] = STROKES[k]; if (t >= a && t < b) h.push([...pointAt(k, progress(k, t)), k]); } return h; };
// one position for scene lighting; glides when the pen lifts between strokes
export const headLight = (t, out = new THREE.Vector3()) => { const at = t => { const h = heads(t); if (h.length) return [h.reduce((s, p) => s + p[0], 0) / h.length, h.reduce((s, p) => s + p[1], 0) / h.length]; let best = null; for (const k in STROKES) if (STROKES[k][1] <= t && (!best || STROKES[k][1] >= STROKES[best][1])) best = k; return best ? pointAt(best, 1) : pointAt('larc', 0); }; let x = 0, y = 0; for (let i = 0; i < 5; i++) { const p = at(t - i * .03); x += p[0] / 5; y += p[1] / 5; } return out.set(x, y, 0); };

// ---------- the camera: one move from the first drop to the finished emblem, always centred
export const FOV = 40; const TF = Math.tan(FOV * Math.PI / 360);
const HH = [[0, 1.12], [.75, .98], [bar(1), .80], [bar(3), .735], [bar(6), .72], [bar(7), .80], [bar(8), 1.08], [bar(8) + BAR * .6, 1.14], [bar(9) + .3, 1.05], [bar(10), .99], [bar(11), 1.04], [bar(11) + BAR * .6, 1.115], [bar(13), 1.13], [bar(14) - .2, 1.0], [bar(14) + BEAT, 1.13], [bar(15), 1.13]];
const PIT = [[0, .15], [bar(1), .17], [bar(2) - .05, .06], [bar(3), .012], [bar(4), -.006], [bar(5), -.035], [bar(6), .0], [bar(7), .03], [bar(8), -.02], [bar(9), .02], [bar(10), 0], [bar(13) - .35, 0], [bar(13), -.05], [bar(14) - .35, -.86], [bar(14) + BEAT, 0], [bar(15), 0]];
const YAW = [[0, -.05], [bar(1), .03], [bar(2), .022], [bar(3), -.02], [bar(4), .02], [bar(4) + .75, .08], [bar(5), .055], [bar(5) + .8, -.08], [bar(6), .0], [bar(6) + .8, .05], [bar(7), -.05], [bar(8), .02], [bar(9) - .05, -.015], [bar(9) + .9, -.06], [bar(10), 0], [bar(13) - .35, 0], [bar(13), .015], [bar(14) - .35, .24], [bar(14) + BEAT, 0], [bar(15), 0]];
// how far the time-stop orbit may swing in each world: [yaw, up, down], in radians, so nobody ends up inside a wall or under the floor
const CAPS = [[CUT.bore, [1.2, .9, .11]], [CUT.pump, [.085, .045, .045]], [CUT.wind, [1.05, .8, .8]], [CUT.storm, [.9, .7, .7]], [CUT.stacks, [1, .9, .9]], [CUT.utube, [1.4, .9, .12]], [CUT.stars, [.9, .7, .7]], [CUT.earth, [.6, .35, .05]], [CUT.city, [9, 1.3, 1.3]], [CUT.form, [1.2, .8, .42]], [99, [1.05, .8, .8]]];
export function rig(t) {
  const d = key(HH, t) * (1 - .016 * kick(t, 7) * (t > bar(2) && t < CUT.form)) / TF, p = key(PIT, t), y = key(YAW, t);
  return { pos: new THREE.Vector3(Math.sin(y) * Math.cos(p) * d, Math.sin(p) * d, Math.cos(y) * Math.cos(p) * d), tar: new THREE.Vector3(0, 0, 0), up: new THREE.Vector3(0, 1, 0), fov: FOV, dist: d, near: .05, far: 40, lim: 1, caps: CAPS.find(c => t < c[0])[1] };
}
// put the shared camera into a scene's own units.  frame = { K: units per seal unit, o: seal-space point at the scene's origin, flat: true when the emblem lies on the ground }
export function framed(frame, start, extra = {}) {
  const { K = 1, o = [0, 0, 0], flat = false } = frame, m = v => flat ? new THREE.Vector3(v.x, v.z, -v.y) : v;
  return T => { const c = rig(start + T), O = new THREE.Vector3(...o), e = typeof extra === 'function' ? extra(T, c) : extra; c.pos = m(c.pos.sub(O).multiplyScalar(K)); c.tar = m(c.tar.sub(O).multiplyScalar(K)); c.up = m(c.up); c.near = .05 * K; c.far = 60 * K; c.focus = c.dist * K; return Object.assign(c, e); };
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
