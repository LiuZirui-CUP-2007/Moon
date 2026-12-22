import { BLEND, CUT, bar, clamp, soft, ss } from './timeline.js';
import { CL, CR, RR, R_IN, R_OUT, WELL, dive } from './path.js';
import { derrickScene } from './scenes/derrick.js';
import { coreScene } from './scenes/core.js';
import { solarScene } from './scenes/solar.js';
import { windScene } from './scenes/wind.js';
import { seaScene } from './scenes/sea.js';
import { riverScene } from './scenes/river.js';
import { starsScene } from './scenes/stars.js';
import { earthScene } from './scenes/earth.js';
import { cityScene } from './scenes/city.js';
import { formScene } from './scenes/form.js';
import { sealScene } from './scenes/seal.js';
import { buildLine } from './line.js';
import { buildCaptions } from './captions.js';
export async function buildFilm(E, A, progress = async () => { }) {
  const S = {}, defs = [['derrick', derrickScene, CUT.rig], ['core', coreScene, CUT.core], ['solar', solarScene, CUT.solar], ['wind', windScene, CUT.wind], ['sea', seaScene, CUT.storm], ['river', riverScene, CUT.utube], ['stars', starsScene, CUT.stars], ['earth', earthScene, CUT.earth], ['city', cityScene, CUT.city], ['form', formScene, CUT.form], ['seal', sealScene, CUT.seal]];
  for (const [k, f] of defs) { S[k] = await f(E, A); await progress(k); }
  E.overlay = buildLine(E, A, T => S.seal.camera(T));
  E.captions = buildCaptions();
  E.blend = { map: A.pathd, cl: CL, cr: CR, rr: RR, rIn: R_IN, rOut: R_OUT };
  const at = (i, t) => ({ s: S[defs[i][0]], T: t - defs[i][2], name: defs[i][0] });
  const layersAt = t => {
    for (const [c, a, b, shape] of BLEND) if (t > c - a && t < c + b) { const i = defs.findIndex(d => d[2] === c); return [at(i - 1, t), { ...at(i, t), k: (t - c + a) / (a + b), shape, ...(shape === 'well' ? { hole: WELL * .985 / dive(t), on: ss(c - a, c - a + .42, t) } : {}) }]; }
    let i = defs.length - 1; while (i && defs[i][2] > t) i--; return [at(i, t)];
  };
  const grade = (t, hold) => {
    const g = { bloom: .115, streak: .10, ca: .009, vig: .55, grain: .035, expo: 1, fade: ss(-.12, .30, t), flash: 0, satu: 1.06, flashCol: [1, .58, .24] };
    const w = (a, b, f = .15) => ss(a - f, a, t) * (1 - ss(b - f, b, t));
    // every change of world lands on a downbeat: the picture swells a little into it and settles again, it never flashes
    for (const [c, k, d] of [[bar(1), .22, 5], [CUT.bore, .22, 5], [CUT.pipe, .30, 6], [CUT.pump, .16, 5], [CUT.turbine, .24, 5], [CUT.wind, .14, 5], [CUT.storm, .22, 5], [CUT.stacks, .20, 5], [CUT.utube, .26, 5], [CUT.stars, .22, 5], [CUT.earth, .26, 4], [CUT.city, .22, 5]]) if (t > c - .2 && t < c + 1.5) g.expo *= 1 + .5 * k * (t < c ? ss(c - .2, c, t) : (1 + (t - c) * d) * Math.exp(-(t - c) * d));
    // the hit: the thick line turns to metal in place, on a swell rather than a flash
    const x = t - CUT.seal, hit = x < -.16 ? 0 : x < 0 ? ss(-.16, 0, x) : (1 + x * 7) * Math.exp(-x * 7), on = ss(-.14, .46, x); g.expo *= 1 + .75 * hit; g.flash = .05 * hit;
    g.bloom += .05 * soft(t) * w(CUT.pipe, CUT.city); g.satu += .06 * on; g.ca += .003 * on + .05 * hit; g.grain -= .013 * on; g.vig -= .15 * on;
    if (!hold) g.fade *= 1 - ss(29.5, 30.65, t); // the player keeps the lock-up on screen, exports fade out
    return g;
  };
  return { S, layersAt, grade, duration: CUT.end };
}
