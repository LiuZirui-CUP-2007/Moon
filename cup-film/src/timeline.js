// Film time = BGM time - 1.084 s. Bars are 1.42016 s (169 BPM, 4 beats).
export const BAR = 1.42016, BEAT = BAR / 4, D0 = 0.08;
export const bar = k => D0 + BAR * k;
const RAW = [1.511,1.876,2.235,2.579,2.940,3.296,3.647,4.007,4.350,4.712,5.074,5.421,5.777,6.141,6.671,6.849,7.206,7.553,7.912,8.276,8.618,8.975,9.342,9.683,10.049,10.405,10.760,11.109,11.467,11.823,12.163,12.532,12.886,13.240,13.592,13.947,14.299,14.657,15.011,15.364,15.722,16.080,16.435,16.790,17.321,17.498,18.030,18.199,18.566,18.918,19.277,19.631,19.980,20.340,20.691,21.042,21.407,21.762,22.118,22.461,23.007,23.168,23.712,23.893,24.423,24.603,25.311,25.845,26.020,26.742,27.264,27.447,28.153,28.695,28.858];
export const KICKS = RAW.map(x => x - 1.084);
export const CUT = { rig: 0, bore: bar(2), core: bar(2), pipe: bar(3), pump: bar(4), tide: bar(4), turbine: bar(5), wind: bar(6), storm: bar(7), stacks: bar(8), utube: bar(9), stars: bar(10), earth: bar(11), city: bar(13), form: bar(14) + BEAT, seal: bar(15), lock: bar(17), end: 30.7 };
// a beat: 90 ms of attack, then a decay, so nothing ever jumps from one frame to the next
const ATK = .09;
export const kick = (t, decay = 9) => { let v = 0; for (const k of KICKS) { const d = t - k; if (d < -ATK) break; if (d < 1) { const x = d / ATK + 1; v = Math.max(v, d < 0 ? x * x * (3 - 2 * x) : Math.exp(-d * decay)); } } return v; };
// the same beat as the pictures feel it: a slow breath of light.  Only the pen keeps the sharp rhythm, so the frame as a whole never flickers
export const soft = (t, decay = 5) => { let v = 0; for (const k of KICKS) { const d = t - k; if (d < -.17) break; if (d < 1) { const x = d / .17 + 1; v = Math.max(v, d < 0 ? x * x * (3 - 2 * x) : Math.exp(-d * Math.min(decay, 6))); } } return v * .36; };
// how many beats have begun; anything that moves house on the beat must do it while it is dark
export const beatNo = t => KICKS.filter(k => k - .17 <= t).length;
// how one world gives way to the next: [cut, seconds before, seconds after, shape the new world opens from]
export const BLEND = [[CUT.bore, 1.04, .05, 'well'], [CUT.tide, .30, .40, 'eight'], [CUT.wind, .30, .42, 'eight'], [CUT.storm, .30, .44, 'eight'], [CUT.stacks, .30, .42, 'strokes'], [CUT.utube, .30, .42, 'strokes'], [CUT.stars, .30, .46, 'inner'], [CUT.earth, .32, .46, 'outer'], [CUT.city, .32, .44, 'strokes'], [CUT.form, .20, .20, 'fade'], [CUT.seal, .14, .46, 'strokes']];
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const sss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * x * (x * (x * 6 - 15) + 10); };
export const outExp = x => x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
// smooth keyframes: [[t, v], ...] (Catmull-Rom through values, v = number | array)
export function key(ks, t) {
  const n = ks.length; if (t <= ks[0][0]) return ks[0][1]; if (t >= ks[n - 1][0]) return ks[n - 1][1];
  let i = 0; while (t > ks[i + 1][0]) i++;
  const [t0, a] = ks[i], [t1, b] = ks[i + 1], p = ks[Math.max(0, i - 1)], q = ks[Math.min(n - 1, i + 2)], h = t1 - t0, x = (t - t0) / h;
  const f = (a, b, p, q) => {
    const m0 = i === 0 ? 0 : (b - p) / (t1 - (ks[i - 1][0])) * h, m1 = i + 2 >= n ? 0 : (q - a) / (ks[i + 2][0] - t0) * h, x2 = x * x, x3 = x2 * x;
    return (2 * x3 - 3 * x2 + 1) * a + (x3 - 2 * x2 + x) * m0 + (-2 * x3 + 3 * x2) * b + (x3 - x2) * m1;
  };
  return Array.isArray(a) ? a.map((_, j) => f(a[j], b[j], p[1][j], q[1][j])) : f(a, b, p[1], q[1]);
}
