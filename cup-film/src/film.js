import { CUT, bar, kick, ss } from './timeline.js';
import { dropScene } from './scenes/drop.js';
import { tunnelScene } from './scenes/tunnel.js';
import { pumpScene, turbineScene } from './scenes/machine.js';
import { fireScene } from './scenes/fire.js';
import { stormScene } from './scenes/storm.js';
import { stacksScene } from './scenes/stacks.js';
import { utubeScene } from './scenes/utube.js';
import { starsScene } from './scenes/stars.js';
import { earthScene } from './scenes/earth.js';
import { cityScene } from './scenes/city.js';
import { formScene } from './scenes/form.js';
import { sealScene } from './scenes/seal.js';
import { buildLine } from './line.js';
export async function buildFilm(E, A, progress = async () => { }) {
  const S = {}, defs = [['drop', dropScene, CUT.drop], ['tunnel', tunnelScene, CUT.bore], ['pump', pumpScene, CUT.pump], ['turbine', turbineScene, CUT.turbine], ['fire', fireScene, CUT.fire], ['storm', stormScene, CUT.storm], ['stacks', stacksScene, CUT.stacks], ['utube', utubeScene, CUT.utube], ['stars', starsScene, CUT.stars], ['earth', earthScene, CUT.earth], ['city', cityScene, CUT.city], ['form', formScene, CUT.form], ['seal', sealScene, CUT.seal]];
  for (const [k, f] of defs) { S[k] = await f(E, A); await progress(k); }
  E.overlay = buildLine(E, A);
  const clips = defs.map(([k, , a], i) => [k, a, defs[i + 1]?.[2] ?? 99]);
  const layersAt = t => {
    const L = []; for (const [k, a, b, fin = 0] of clips) if (t >= a - fin && t < b) L.push({ s: S[k], T: t - a, k: fin ? ss(a - fin, a, t) : 1, name: k });
    if (!L.length) { const c = clips[clips.length - 1]; L.push({ s: S[c[0]], T: t - c[1], k: 1, name: c[0] }); } return L;
  };
  const grade = (t, hold) => {
    const g = { bloom: .115, streak: .10, ca: .009, vig: .55, grain: .035, expo: 1, fade: ss(0, .35, t), flash: 0, satu: 1.06, flashCol: [1, .58, .24] };
    const w = (a, b, f = .15) => ss(a - f, a, t) * (1 - ss(b - f, b, t));
    g.satu += .22 * w(CUT.fire, CUT.storm, .01);
    // hits: every cut lands on a downbeat; mostly an exposure kick, with a very short warm veil on top
    for (const [c, k, d] of [[bar(1), .25, 9], [CUT.bore, .5, 9], [CUT.pipe, .5, 10], [CUT.pump, .8, 9], [CUT.turbine, .6, 11], [CUT.fire, 1.1, 9], [CUT.storm, .7, 9], [CUT.stacks, .6, 10], [CUT.utube, .7, 9], [CUT.stars, .5, 10], [CUT.earth, .7, 8], [CUT.city, .5, 12], [CUT.seal, 4, 9]]) if (t >= c && t < c + 1.5) { g.flash += (c === CUT.seal ? k * 1.1 : k * .22) * Math.exp(-(t - c) * d * 2.6); g.expo *= 1 + Math.min(k, 1.5) * 2.2 * Math.exp(-(t - c) * d); }
    for (const [c, d, k] of [[CUT.earth, .16, 1.6]]) if (t < c && t > c - d) { const r = 1 - (c - t) / d; g.expo *= 1 + k * r * r; }
    g.bloom += .05 * kick(t) * w(CUT.pipe, CUT.city); if (t > CUT.seal) { g.satu = 1.12; g.ca = .012 + .10 * Math.exp(-(t - CUT.seal) * 5); g.grain = .022; g.vig = .4; }
    if (!hold) g.fade *= 1 - ss(29.2, 30.6, t); // the player keeps the lock-up on screen, exports fade out
    return g;
  };
  return { S, layersAt, grade, duration: CUT.end };
}
