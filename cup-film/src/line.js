// The always-centred line of light, plus the lettering it leaves behind.
import * as THREE from 'three';
import { STROKES, timeAt, pointAt, heads, rig } from './path.js';
import { BEAT, CUT, ss, kick, soft } from './timeline.js';
import { rng, glow, mergeGeometries } from './lib.js';
import { sparks } from './sparks.js';
import { toShapes, ringShape } from './plant.js';
// width of the line in the last second: it swells on each of the three beats before the hit
const swell = t => { let g = 0; for (let i = 0; i < 3; i++) g += [.20, .30, .50][i] * (1 - Math.exp(-Math.max(0, t - CUT.form - i * BEAT) * (i === 2 ? 11 : 13))); return Math.min(1, g / .985); };
export function buildLine(E, A, sealCam) {
  const scene = new THREE.Scene(), U = { t: { value: 0 }, px: { value: .001 }, k: { value: 1 }, grow: { value: 0 }, pul: { value: 0 }, dim: { value: 1 }, al: { value: 1 } };
  const HW = .075; // half-width of the ribbon that carries core + halo
  const pos = [], q = [], b0 = [], idx = [];
  for (const k in STROKES) {
    const n = k === 'outer' || k === 'inner' ? 560 : 220, base = pos.length / 3; let L = 0, last = null; const t0 = timeAt(k, 0), late = HW / STROKES[k].len * (timeAt(k, 1) - t0);
    for (let i = 0; i <= n; i++) {
      const u = i / n, p = pointAt(k, u), a = pointAt(k, Math.max(0, u - .004)), b = pointAt(k, Math.min(1, u + .004)), open = n < 500; let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const l = Math.hypot(nx, ny); nx /= l; ny /= l; if (last) L += Math.hypot(p[0] - last[0], p[1] - last[1]); last = p; const tt = timeAt(k, u);
      const put = (d, w, e = 0) => { for (const s of [-1, 1]) { pos.push(p[0] + nx * HW * s + ny * d, p[1] + ny * HW * s - nx * d, 0); q.push(s, tt + e * late, L + e * HW, w); b0.push(t0); } const o = pos.length / 3 - 4; if (o >= base) idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); };
      if (open && i === 0) put(-HW, HW); put(0, 0); if (open && i === n) put(HW, HW, 1); // a strip past each end carries the round cap
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(q, 4)); g.setAttribute('b', new THREE.Float32BufferAttribute(b0, 1)); g.setIndex(idx);
  const pre = { transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  // MAX blending would lose the halo where strokes meet, so halo and core are separate passes over the same ribbon
  const mk = core => new THREE.Mesh(g, new THREE.ShaderMaterial({ ...pre, uniforms: U, vertexShader: `attribute vec4 q;attribute float b;varying vec4 v;varying float b0;void main(){v=q;b0=b;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec4 v;varying float b0;uniform float t,px,k,grow,pul,dim;void main(){float a=t-v.y;if(t<b0||a<-.35)discard;
      // ahead of the pen: how far away it still is, so that both the line and its light end round
      float sp=length(vec2(dFdx(v.z),dFdy(v.z)))/max(length(vec2(dFdx(v.y),dFdy(v.y))),1e-7),ah=max(-a,0.)*sp,fa=smoothstep(-.35,-.05,a);a=max(a,0.);float d=length(vec2(v.x*${HW.toFixed(4)},max(v.w,ah)));float hot=exp(-a*3.2),w=max(px*1.35,.0021)*(1.+.9*hot+.35*pul)+grow;
      float run=pow(.5+.5*cos(v.z*5.2-t*8.85),24.);
      ${core ? `float c=smoothstep(w+px*.9,w-px*.9,d);vec3 col=mix(vec3(1.,.84,.58),vec3(1.,.93,.80),hot)*(1.55+5.*hot+.9*pul+1.1*run)*dim;c*=fa;gl_FragColor=vec4(col*c*k,c*k);`
        : `float e=max(d-w,0.);float s=smoothstep(${HW.toFixed(4)},.03,d)*fa;float h=(exp(-e*95.)*.30+exp(-e*34.)*.075)*s;vec3 col=vec3(1.,.50,.15)*h*(.85+3.2*hot+.9*pul+1.2*run)*dim;gl_FragColor=vec4(col*k,min(.62*exp(-e*120.)*s,1.)*k);`}}` }));
  const halo = mk(false), core = mk(true); halo.renderOrder = 0; core.renderOrder = 1; for (const m of [halo, core]) { m.frustumCulled = false; scene.add(m); }

  // ring lettering and the year: each glyph ignites as the outer stroke passes it
  const parts = [], outer = STROKES.outer, sweepT = (x, y) => { let a = -Math.PI / 2 - Math.atan2(y, x); a = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2); return timeAt('outer', a / (Math.PI * 2)); };
  const glyph = (list, tt) => { const sg = new THREE.ShapeGeometry(toShapes(list), 10), h = sg.index ? sg.toNonIndexed() : sg; h.deleteAttribute('uv'); h.deleteAttribute('normal'); h.setAttribute('tt', new THREE.BufferAttribute(new Float32Array(h.attributes.position.count).fill(tt), 1)); parts.push(h); };
  const mid = list => { let x = 0, y = 0, n = 0; for (const c of list) for (const p of c[0]) { x += p[0]; y += p[1]; n++; } return [x / n, y / n]; };
  for (const l of [...A.seal.en, ...A.seal.cn]) glyph(l.s, sweepT(...mid(l.s)) + .03);
  [...A.seal.year].map(s => [mid([s])[0], s]).sort((a, b) => a[0] - b[0]).forEach(([, s], i) => glyph([s], outer[1] + .02 + i * .045));
  const text = new THREE.Mesh(mergeGeometries(parts), new THREE.ShaderMaterial({ ...pre, uniforms: U, vertexShader: `attribute float tt;varying float a;uniform float t;void main(){a=t-tt;gl_Position=a<0.?vec4(2.,2.,2.,1.):projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `varying float a;uniform float pul,dim,al;void main(){float hot=exp(-a*4.5),o=smoothstep(0.,.05,a);gl_FragColor=vec4(mix(vec3(1.,.80,.52),vec3(1.,.95,.86),hot)*(1.15+5.5*hot+.5*pul)*dim*o,o)*al;}` })); text.frustumCulled = false; text.renderOrder = 2; scene.add(text);

  // the finished logo, uncovered from the line outwards: every point waits for the stroke to grow as far as it
  const D = { value: 0 }, fillMat = new THREE.ShaderMaterial({ ...pre, uniforms: { ...U, g: D, tP: { value: A.pathd } }, vertexShader: `attribute float rc;varying vec2 p;varying float c;void main(){p=position.xy;c=rc;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 p;varying float c;uniform float g,px,pul,al;uniform sampler2D tP;void main(){float d;if(c>.0)d=abs(length(p)-c)*4.6;else{float r=texture2D(tP,p/1.5+.5).r;d=r*r*.6;}float w=g*.112;float a=smoothstep(w+px*1.4,w-px*1.4,d)*step(.0001,g);if(a<.003)discard;float rim=exp(-max(w-d,0.)*70.)*(1.-g*.9);gl_FragColor=vec4((mix(vec3(1.,.66,.27),vec3(1.,.88,.64),rim)*(1.25+2.8*rim+1.5*pul))*a,a)*al;}` });
  const fp = []; for (const [sh, c] of [[toShapes(A.seal.emblem), 0], ...A.seal.rings.map(q => [[ringShape(q)], (q[0] + q[1]) / 2])]) { const sg = new THREE.ShapeGeometry(sh, c ? 256 : 12), h = sg.index ? sg.toNonIndexed() : sg; h.deleteAttribute('uv'); h.deleteAttribute('normal'); h.setAttribute('rc', new THREE.BufferAttribute(new Float32Array(h.attributes.position.count).fill(c), 1)); fp.push(h); }
  const fill = new THREE.Mesh(mergeGeometries(fp), fillMat); fill.frustumCulled = false; fill.renderOrder = 1.5; scene.add(fill);

  // pen tips, and the sparks they throw
  const tips = [0, 1].map(() => { const a = glow(.34, [3.4, 1.9, .66]); a.material.depthTest = false; a.renderOrder = 4; scene.add(a); return a; });
  const N = 5200, R = rng(12), ks = Object.keys(STROKES), tot = ks.reduce((s, k) => s + STROKES[k].len, 0);
  const sp = sparks(N, `float u=t-b.w;float life=.25+a.z*a.z*.95;if(u<0.||u>life)return vec4(0.);vec3 d=vec3(a.x-.5,a.y-.42,b.x-.35);d=normalize(d)*(.16+.75*a.w*a.w);vec3 p=vec3(b.y,b.z,.004)+d*(1.-exp(-4.*u))/4.+vec3(0.,-.16*u*u,0.);col=mix(vec3(1.,.80,.50),vec3(1.,.40,.09),clamp(u*2.6,0.,1.))*(11.*exp(-u*4.2));size=.35+a.w*.75;return vec4(p,smoothstep(life,life*.35,u));`, { width: .0026, streak: .02, seed: 6, maxLen: .3, depthTest: false });
  { const b = sp.geometry.attributes.b.array; for (let i = 0; i < N; i++) { let x = R() * tot, k = ks[0]; for (const j of ks) { if (x < STROKES[j].len) { k = j; break; } x -= STROKES[j].len; } const f = x / STROKES[k].len, p = pointAt(k, f); b[i * 4 + 1] = p[0]; b[i * 4 + 2] = p[1]; b[i * 4 + 3] = k === 'rarc' ? 1e3 : timeAt(k, f); } } sp.renderOrder = 3; scene.add(sp);
  // light adds colour but never coverage, or the sprites would punch dark squares into the picture
  for (const o of [...tips, sp]) Object.assign(o.material, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  return {
    scene, U, camera: t => { if (t < CUT.seal) return rig(t); const c = sealCam(t - CUT.seal); c.dist = c.pos.distanceTo(c.tar); return c; }, // it rides along until the metal has taken over
    update(t, eng) {
      if (t < STROKES.larc[0] || t >= CUT.seal + .42) return false; const c = this.camera(t);
      U.al.value = (1 - ss(.02, .42, t - CUT.seal)); U.t.value = t; U.px.value = 2 * Math.tan(c.fov * Math.PI / 360) * c.dist / eng.h; U.pul.value = soft(t, 6);
      // over the city the line steps back a little, then the world goes out and it is alone
      const city = ss(CUT.city, CUT.city + .4, t) * (1 - ss(CUT.form - .3, CUT.form, t)), g = swell(t); D.value = g; fill.visible = g > 0; U.dim.value = 1 - .25 * city; U.k.value = 1 - ss(.55, .95, g); U.grow.value = .010 * g; sp.material.uniforms.t.value = t;
      const h = heads(t); tips.forEach((o, i) => { o.visible = !!h[i]; if (h[i]) { o.position.set(h[i][0], h[i][1], .002); o.material.uniforms.k.value = h[i][2] === 'rarc' ? .10 : 1 + .5 * kick(t, 9); } }); return true;
    }
  };
}
