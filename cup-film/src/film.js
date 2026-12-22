import { CUT, bar, kick, ss, clamp, lerp } from './timeline.js';
import { dropScene } from './scenes/drop.js';
import { tunnelScene } from './scenes/tunnel.js';
import { machineScene } from './scenes/machine.js';
import { fireScene } from './scenes/fire.js';
import { earthScene } from './scenes/earth.js';
import { cityScene } from './scenes/city.js';
import { sealScene } from './scenes/seal.js';
export async function buildFilm(E, A, progress = async () => { }) {
  const S = {}; const defs = [['drop', dropScene], ['tunnel', tunnelScene], ['machine', machineScene], ['fire', fireScene], ['earth', earthScene], ['city', cityScene], ['seal', sealScene]];
  for (const [k, f] of defs) { S[k] = await f(E, A); await progress(k); }
  const clips = [['drop', CUT.drop, CUT.strata], ['tunnel', CUT.strata, CUT.machine], ['machine', CUT.machine, CUT.fire], ['fire', CUT.fire, CUT.earth], ['earth', CUT.earth, CUT.city], ['city', CUT.city, CUT.seal], ['seal', CUT.seal, 99]].filter(c => S[c[0]]);
  const layersAt = t => {
    const L = []; for (const [k, a, b, fin = 0] of clips) if (t >= a - fin && t < b) L.push({ s: S[k], T: t - a, k: fin ? ss(a - fin, a, t) : 1, name: k });
    if (!L.length) { const c = clips[clips.length - 1]; L.push({ s: S[c[0]], T: t - c[1], k: 1, name: c[0] }); } return L;
  };
  const grade = (t, hold) => {
    const g = { bloom: .115, streak: .10, ca: .02, vig: .55, grain: .035, expo: 1, fade: ss(0, .35, t), flash: 0, satu: 1.06, flashCol: [1, .58, .24] };
    const w = (a, b, f = .15) => ss(a - f, a, t) * (1 - ss(b - f, b, t));
    g.satu += .30 * w(CUT.fire, CUT.earth, .01); g.expo *= 1 + .12 * w(CUT.city, CUT.seal, .01);
    // hits: every cut lands on a downbeat; mostly an exposure kick, with a very short warm veil on top
    for (const [c, k, d] of [[bar(1), .25, 9], [CUT.strata, .5, 9], [CUT.pipe, .5, 10], [CUT.machine, 1.1, 9], [CUT.turbine, .5, 11], [CUT.fire, 1.2, 8], [CUT.earth, 2.2, 5], [CUT.city, .4, 14], [CUT.seal, 4, 9]]) if (t >= c && t < c + 1.5) { g.flash += k * 1.1 * Math.exp(-(t - c) * d * 2.6); g.expo *= 1 + Math.min(k, 1.5) * 2.4 * Math.exp(-(t - c) * d); }
    // run-ups: over-expose into the cut instead of laying a grey veil over the picture
    for (const [c, d, k] of [[CUT.city, .26, 5], [CUT.machine, .22, 4]]) if (t < c && t > c - d) { const r = 1 - (c - t) / d; g.expo *= 1 + k * r * r; g.flash += 1.3 * r ** 5; }
    g.bloom += .05 * kick(t) * w(CUT.pipe, CUT.city); if (t > CUT.seal) { g.satu = 1.12; g.ca = .012 + .10 * Math.exp(-(t - CUT.seal) * 5); g.grain = .022; g.vig = .4; }
    if (!hold) g.fade *= 1 - ss(29.2, 30.6, t); // the player keeps the lock-up on screen, exports fade out
    return g;
  };
  return { S, layersAt, grade, duration: CUT.end };
}
