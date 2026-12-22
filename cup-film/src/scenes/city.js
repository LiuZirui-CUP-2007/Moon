import * as THREE from 'three';
import { BAR, BEAT, bar, key, ss, sss, lerp, clamp, KICKS } from '../timeline.js';
import { V3, rng, studio, basic, glow, lathe, mergeGeometries } from '../lib.js';
export const SCALE = 100; const TAU = Math.PI * 2;
// CPU-side copy of the baked distance field: r = emblem sdf, g = ring/letter sdf, b = path parameter
export function fieldSampler(tex) {
  const im = tex.image, c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data, n = c.width;
  return (X, Y) => { const i = Math.floor((X / 1.25 + 1) * .5 * n), j = Math.floor((1 - (Y / 1.25 + 1) * .5) * n); if (i < 0 || j < 0 || i >= n || j >= n) return [-1, -1, 0]; const k = (j * n + i) * 4; return [(d[k] - 127.5) / 127.5 / 8, (d[k + 1] - 127.5) / 127.5 / 8, d[k + 2] / 255]; };
}
export function toShapes(list) { return list.map(cs => { const s = new THREE.Shape(cs[0].map(p => new THREE.Vector2(p[0], p[1]))); for (const h of cs.slice(1)) s.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], p[1])))); return s; }); }
export const ringShape = ([a, b]) => { const s = new THREE.Shape(); s.absarc(0, 0, a, 0, TAU, false); const h = new THREE.Path(); h.absarc(0, 0, b, 0, TAU, true); s.holes.push(h); return s; };
const ONF = `uniform float uS,uS2,uKill,uFar;float onf(float s){float d=s<1.5?uS-s:uS2-(s-2.);float w=s<1.5?.012:.03;return smoothstep(0.,w,d)*(1.+2.6*exp(-max(d,0.)*(s<1.5?34.:16.)))*uKill;}`;

export function cityScene(E, A) {
  const scene = new THREE.Scene(), F = fieldSampler(A.field), R = rng(77); const fogC = new THREE.Color(.0055, .0105, .019);
  scene.fog = new THREE.FogExp2(fogC, .0062);
  scene.environment = studio(E, [[0, 9, 0, 14, 14, .16, .24, .42], [-9, 2, 0, 12, 1.2, 1.5, .8, .35], [9, 1, 2, 12, .8, .9, .5, .25], [0, 1, -9, 14, .7, .5, .55, .7]], [.01, .016, .03]);
  const U = { uS: { value: 0 }, uS2: { value: 0 }, uKill: { value: 1 }, uTm: { value: 0 }, uOrb: { value: V3(0, 0, 0) }, uPul: { value: 0 }, uFar: { value: 0 }, uFog: { value: .0062 }, tF: { value: A.field } };
  // ---- light path
  const P = A.seal.path.map(p => V3(p[0] * SCALE, 0, -p[1] * SCALE)), curve = new THREE.CatmullRomCurve3(P, false, 'centripetal'); curve.arcLengthDivisions = 2000; curve.getLengths();
  const at = s => { const e = s < 0 ? curve.getPointAt(0).addScaledVector(curve.getTangentAt(0), s * 400) : curve.getPointAt(Math.min(1, s)); return e; };
  const pathDist = (x, z) => { let m = 1e9, k = 0; for (let i = 0; i < P.length; i++) { const d = (P[i].x - x) ** 2 + (P[i].z - z) ** 2; if (d < m) { m = d; k = i; } } return [Math.sqrt(m), k]; };
  const tanAt = k => { const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)]; return Math.atan2(b.x - a.x, b.z - a.z); };

  // ---- materials: standard PBR + procedural windows + warm flood light from below
  const mat = (color, rough, metal, win = 0) => { const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    m.customProgramCacheKey = () => 'plant' + win; // three keys its cache on source text, which hides `win`
    m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec2 iS;varying vec2 vI;varying vec3 vL;varying vec3 vN2;varying float vWy;`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvI=iS;vN2=normal;vec3 sc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vL=position*sc;vWy=(instanceMatrix*vec4(position,1.)).y;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vI;varying vec3 vL;varying vec3 vN2;varying float vWy;${ONF}\nfloat hh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float on=onf(vI.x);float up=1.-abs(vN2.y);on*=1.+uFar*5.5;vec3 warm=mix(vec3(1.,.44,.12),vec3(1.,.62,.30),vI.y);if(fract(vI.y*13.7)>.86)warm=vec3(.45,.80,1.);
        totalEmissiveRadiance+=mix(diffuseColor.rgb,vec3(.34,.25,.16),uFar)*mix(warm,vec3(1.,.50,.16),uFar)*on*(up*(1.5*exp(-vWy*.42)+.20)+.22*(1.-up));
        ${win ? `{vec2 g=vec2(abs(vN2.x)>.5?vL.z:vL.x,vL.y)*${win.toFixed(2)};vec2 id=floor(g),f=fract(g);float lit=step(.52,hh(id+floor(vI.y*991.)));float a=smoothstep(.10,.20,f.x)*smoothstep(.90,.80,f.x)*smoothstep(.18,.28,f.y)*smoothstep(.82,.72,f.y);float w=fwidth(g.x)+fwidth(g.y);a=mix(a,.28,smoothstep(.25,1.1,w));lit=mix(lit,.48,smoothstep(.4,1.4,w));totalEmissiveRadiance+=warm*a*lit*on*up*(1.3+2.2*hh(id*1.7+vI.y));}` : ''}`); };
    return m; };
  const steel = mat(0x8b95a3, .42, .75), white = mat(0xb9bec6, .5, .35), conc = mat(0x4b525c, .8, .1, 1.35), rust = mat(0x7d5a3c, .55, .6), glass = mat(0x3a4350, .35, .4, 1.9);
  // ---- unit geometries (base at y=0)
  const nn = g => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q; };
  const cyl = (r0, r1, h, y, s = 18) => { const g = new THREE.CylinderGeometry(r1, r0, h, s); g.translate(0, y + h / 2, 0); return nn(g); }, box = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y + h / 2, z); return nn(g); };
  const tower = (() => { const p = [cyl(.5, .5, .55, 0), cyl(.5, .36, .06, .55), cyl(.36, .36, .33, .61), cyl(.36, .05, .06, .94)]; for (let i = 0; i < 7; i++) { const y = .1 + i * .125; const r = y > .56 ? .52 : .68; p.push(cyl(r, r, .006, y, 20)); for (let k = 0; k < 10; k++) { const a = k * TAU / 10; p.push(box(.018, .022, .018, Math.cos(a) * r * .97, y, Math.sin(a) * r * .97)); } p.push(cyl(r * .99, r * .99, .002, y + .022, 20)); } p.push(box(.06, .97, .06, .58, 0, 0)); for (let i = 0; i < 24; i++) p.push(box(.05, .003, .14, .64, i * .04, 0)); const g = new THREE.CylinderGeometry(.07, .07, .95, 8); g.translate(-.6, .475, .1); p.push(nn(g)); return mergeGeometries(p); })();
  const tank = (() => { const p = [cyl(1, 1, .8, 0, 40), cyl(1.02, 1.02, .03, .78, 40), cyl(1, .1, .12, .81, 40)]; for (let i = 0; i < 3; i++) p.push(cyl(1.012, 1.012, .015, .2 + i * .2, 40)); for (let i = 0; i < 18; i++) { const a = i / 18 * 1.6; p.push(box(.12, .012, .06, Math.cos(a) * 1.06, i / 18 * .8, Math.sin(a) * 1.06)); } for (let k = 0; k < 20; k++) { const a = k * TAU / 20; p.push(box(.012, .07, .012, Math.cos(a) * .99, .81, Math.sin(a) * .99)); } return mergeGeometries(p); })();
  const sphere = (() => { const s = new THREE.SphereGeometry(1, 28, 18); s.translate(0, 1.35, 0); const p = [nn(s), cyl(1.015, 1.015, .04, 1.33, 28)]; for (let k = 0; k < 8; k++) { const a = k * TAU / 8; p.push(cyl(.05, .05, 1.3, 0, 6).translate(Math.cos(a) * .95, 0, Math.sin(a) * .95)); } p.push(cyl(.35, .35, .03, 2.34, 12)); return mergeGeometries(p); })();
  const frame = (() => { const p = []; for (const x of [-.5, 0, .5]) for (const z of [-.5, .5]) p.push(box(.035, 1, .035, x, 0, z)); for (let i = 1; i <= 5; i++) { const y = i / 5; for (const z of [-.5, .5]) p.push(box(1.03, .016, .03, 0, y - .016, z)); for (const x of [-.5, 0, .5]) p.push(box(.03, .016, 1.03, x, y - .016, 0)); if (i < 5) p.push(box(.96, .006, .96, 0, y - .01, 0)); p.push(box(.28, .10, .3, (i % 2 ? .2 : -.24), y - .19, (i % 3 - 1) * .2)); const h = new THREE.CylinderGeometry(.09, .09, .8, 10); h.rotateZ(Math.PI / 2); h.translate(0, y - .1, i % 2 ? -.24 : .25); p.push(nn(h)); } return mergeGeometries(p); })();
  const rack = (() => { const p = []; for (let i = 0; i < 3; i++) { const z = (i - 1) * .4; p.push(box(.05, 1, .012, -.45, 0, z), box(.05, 1, .012, .45, 0, z), box(1, .05, .014, 0, .62, z), box(1, .05, .014, 0, .95, z)); } for (const [y, n] of [[.71, 6], [1.04, 5]]) for (let k = 0; k < n; k++) { const r = .045 + (k % 3) * .014, g = new THREE.CylinderGeometry(r, r, 1.0, 8); g.rotateX(Math.PI / 2); g.translate(-.38 + k * .76 / (n - 1), y + r * .5, 0); p.push(nn(g)); } return mergeGeometries(p); })();
  const stack = (() => mergeGeometries([cyl(.5, .28, 1, 0, 20), cyl(.42, .42, .012, .5, 20), cyl(.36, .36, .012, .8, 20), cyl(.33, .33, .012, .97, 20)]))();
  const bld = nn((() => { const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, .5, 0); return g; })());
  const sets = { tower: [tower, steel, []], tank: [tank, white, []], sphere: [sphere, white, []], frame: [frame, rust, []], rack: [rack, steel, []], stack: [stack, conc, []], bld: [bld, conc, []], letter: [bld, glass, []] };
  const lamps = []; // x,y,z, r,g,b, size, s
  const WARM = [1, .50, .15], NEUT = [1, .74, .42], COOL = [.55, .82, 1], RED = [1, .06, .02], lamp = (x, y, z, c, size, s, k = 1) => lamps.push(x, y, z, c[0] * k, c[1] * k, c[2] * k, size, s);
  const put = (k, x, z, ry, sx, sy, sz, s) => sets[k][2].push([x, z, ry, sx, sy, sz, s, R()]);
  // ---- fill the emblem with plant
  const used = new Map(), cell = 3, kx = (x, z) => Math.floor(x / cell) + ',' + Math.floor(z / cell);
  const free = (x, z, r) => { for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const [a, b, c] of used.get(kx(x + i * cell, z + j * cell)) ?? []) if (Math.hypot(a - x, b - z) < r + c) return false; return true; }, take = (x, z, r) => { const k = kx(x, z); used.has(k) || used.set(k, []); used.get(k).push([x, z, r]); };
  const tryPut = (n, r, road, f) => { for (let i = 0; i < n; i++) { const X = (R() * 2 - 1) * .53, Y = -.56 + R() * 1.14; const [e] = F(X, Y); if (e * SCALE < r * .92 + .35) continue; const x = X * SCALE, z = -Y * SCALE, [pd, k] = pathDist(x, z); if (pd < road + r || !free(x, z, r)) continue; take(x, z, r); f(x, z, tanAt(k), k / P.length, pd); } };
  tryPut(900, 2.5, 2.4, (x, z, a, s) => { const r = 2.1 + R() * .4; put(R() < .72 ? 'tank' : 'sphere', x, z, R() * TAU, r * .95, r * (.85 + R() * .3), r * .95, s); for (let i = 0; i < 14; i++) { const q = i * TAU / 14; lamp(x + Math.cos(q) * r, r * .98, z + Math.sin(q) * r, NEUT, .20, s, .8); } });
  tryPut(1500, 1.45, 2.2, (x, z, a, s) => { const w = 2.2 + R() * .5, h = 3.4 + R() * 3.6; put('frame', x, z, a, w, h, w, s); for (let i = 1; i <= 5; i++) for (const q of [-.5, .5]) for (const v of [-.5, .5]) lamp(x + (q * Math.cos(a) + v * Math.sin(a)) * w, h * i / 5 - .35, z + (-q * Math.sin(a) + v * Math.cos(a)) * w, R() < .2 ? COOL : NEUT, .22, s, 1.1); });
  tryPut(3500, .95, 2.2, (x, z, a, s) => { const r = 1.0 + R() * .55, h = 6.5 + R() * R() * 11; put('tower', x, z, R() * TAU, r, h, r, s); for (let i = 0; i < 7; i++) { const y = (.1 + i * .125) * h + .1, rr = r * (i > 3 ? .55 : .7); for (let k = 0; k < 3; k++) { const q = k * TAU / 3 + i; lamp(x + Math.cos(q) * rr, y, z + Math.sin(q) * rr, NEUT, .20, s, 1.2); } } lamp(x, h + .25, z, RED, .34, s, 2.2); });
  tryPut(260, .8, 2.6, (x, z, a, s) => { const h = 17 + R() * 7; put('stack', x, z, 0, 1.5, h, 1.5, s); for (const f of [.5, .8, .985]) for (let k = 0; k < 4; k++) lamp(x + Math.cos(k * 1.57) * .6, h * f, z + Math.sin(k * 1.57) * .6, RED, .32, s, 2); if (flames.length < 7 && R() < .55) flames.push([x, h, z, s]); });
  tryPut(9000, .52, 1.75, (x, z, a, s) => { const w = .6 + R() * .5; put('bld', x, z, a, w, .7 + R() * R() * 2.6, w * (1 + R()), s); if (R() < .5) lamp(x, 1.1 + R() * 1.4, z, R() < .15 ? COOL : WARM, .17, s, .9); });
  // pipe racks + street lamps down the avenue
  for (let i = 0; i < 400; i += 1) { const s = i / 400, p = at(s), t = curve.getTangentAt(s), a = Math.atan2(t.x, t.z), nx = t.z, nz = -t.x; const on = (q) => F(q.x / SCALE, -q.z / SCALE)[0] > .004; if (i % 3 === 0) for (const d of [-1.95, 1.95]) { const q = V3(p.x + nx * d, 0, p.z + nz * d); if (on(q) && d > 0) put('rack', q.x, q.z, a, .85, 1.35, 3.2, s); } for (const d of [-1.25, 1.25]) { const q = V3(p.x + nx * d, .42, p.z + nz * d); if (on(q)) { lamp(q.x, .95, q.z, WARM, .17, s, 1.5); } } }
  // quay lamps along every emblem outline
  for (const c of A.seal.emblem) for (const loop of c) for (let i = 0; i < loop.length; i++) { const a = loop[i], b = loop[(i + 1) % loop.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) * SCALE, n = Math.max(1, Math.round(L / .55)); for (let k = 0; k < n; k++) { const f = k / n, x = lerp(a[0], b[0], f) * SCALE, z = -lerp(a[1], b[1], f) * SCALE; lamp(x, .75, z, WARM, .19, pathDist(x, z)[1] / P.length, 1.5); } }
  // ---- rings and lettering: city blocks
  const cw = (X, Y) => { let a = Math.atan2(-X, -Y); if (a < 0) a += TAU; return a / TAU; }; // 0 at 6 o'clock, clockwise
  const blocks = (step, lo, hi, test, sFn, k = 'letter') => { for (let X = -1.02; X < 1.02; X += step) for (let Y = -1.02; Y < 1.02; Y += step) { const r = Math.hypot(X, Y); if (r < .70 || r > 1.01) continue; const g = F(X, Y)[1]; if (!test(r, g)) continue; const s = sFn(X, Y), w = step * SCALE * .80, h = lo + (hi - lo) * R() ** 1.7; put(k, X * SCALE, -Y * SCALE, 0, w, h, w, s); lamp(X * SCALE, h + .15, -Y * SCALE, R() < .12 ? COOL : NEUT, .30, s, 1.25); if (R() < .5) lamp((X + step * .5) * SCALE, .8, -Y * SCALE, WARM, .24, s, 1.2); } };
  const bottomS = (X, Y) => { const a = Math.atan2(X, -Y); return 2 + .20 + .42 * clamp((a + .95) / 1.9); };
  blocks(.0098, 1.6, 4.6, (r, g) => r > .752 && r < .952 && g > .0026, (X, Y) => (Y < -.42 && Math.abs(Math.atan2(X, -Y)) < 1.0 ? bottomS(X, Y) : 2 + cw(X, Y) * .8));
  for (const c of A.seal.year) for (const loop of c.slice(0, 1)) { let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const [x, y] of loop) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } for (let X = x0; X < x1; X += .0062) for (let Y = y0; Y < y1; Y += .0062) if (F(X, Y)[1] > .0006) { const s = 2.72 + X, h = .8 + R() * 1.2; put('letter', X * SCALE, -Y * SCALE, 0, .5, h, .5, s); lamp(X * SCALE, h + .1, -Y * SCALE, NEUT, .24, s, 1.3); } }
  for (const [ro, ri] of A.seal.rings) { const c = (ro + ri) / 2, w = (ro - ri) * SCALE, n = Math.round(TAU * c * SCALE / 1.15); for (let i = 0; i < n; i++) { const a = i / n * TAU, X = Math.cos(a), Y = Math.sin(a), s = 2 + cw(X, Y) * .85; const rows = w > 3 ? [-.30, .30] : [0]; for (const q of rows) { const r = (c + q * (ro - ri)) * SCALE, h = .7 + R() * R() * 2.2; put('bld', X * r, -Y * r, a, w > 3 ? .95 : 1.1, h, .8, s); lamp(X * r, h + .12, -Y * r, R() < .1 ? COOL : NEUT, .26, s, 1.0); } for (const r of [ro, ri]) lamp(X * r * SCALE, .7, -Y * r * SCALE, WARM, .24, s, 1.6); if (w > 3) lamp(X * c * SCALE, .75, -Y * c * SCALE, [1, .85, .6], .24, s, 1.5); } }
  // ---- instancing
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), Yax = V3(0, 1, 0); let inst = 0;
  for (const k in sets) { const [g, m, L] = sets[k]; if (!L.length) continue; const gg = g.clone(); const I = new THREE.InstancedMesh(gg, m, L.length), is = new Float32Array(L.length * 2); L.forEach(([x, z, ry, sx, sy, sz, s, sd], i) => { I.setMatrixAt(i, m4.compose(V3(x, .55, z), q4.setFromAxisAngle(Yax, ry), V3(sx, sy, sz))); is[i * 2] = s; is[i * 2 + 1] = sd; }); gg.setAttribute('iS', new THREE.InstancedBufferAttribute(is, 2)); I.frustumCulled = false; scene.add(I); inst += L.length; }
  // ---- platforms (reclaimed land) with painted avenue
  const slabMat = new THREE.MeshStandardMaterial({ color: 0x20242b, roughness: .82, metalness: .15 });
  slabMat.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;varying vec3 vN2;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;vN2=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;varying vec3 vN2;uniform sampler2D tF;uniform vec3 uOrb;${ONF}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      vec2 fu=vec2(vW.x,-vW.z)/125.*.5+.5;vec3 fd=texture(tF,fu).rgb;float e=(fd.r*2.-1.)*12.5;float s0=e>-.6?fd.b:2.;float on=onf(e>-.6?s0:2.+fract(atan(-vW.x,vW.z)/6.2831853+1.)*.82);
      on*=1.+uFar*9.;float n=fract(sin(dot(floor(vW.xz*1.7),vec2(12.99,78.23)))*43758.5);totalEmissiveRadiance+=vec3(1.,.44,.12)*on*(.020+.05*n*n+.16*exp(-max(e,0.)*1.6)*step(-.6,e));
      if(vN2.z<.5)totalEmissiveRadiance+=vec3(1.,.42,.10)*on*.30*smoothstep(-.6,.6,vW.y);`); };
  const flat = (sh, d) => { const g = new THREE.ExtrudeGeometry(sh, { depth: d / SCALE, bevelEnabled: false, curveSegments: 180 }); g.scale(SCALE, SCALE, SCALE); return g.index ? g.toNonIndexed() : g; };
  const sl = new THREE.Mesh(mergeGeometries([flat(toShapes(A.seal.emblem), 1.15), flat(A.seal.rings.map(ringShape), 1.15), flat(toShapes([...A.seal.en, ...A.seal.cn].flatMap(l => l.s)), 1.05), flat(toShapes(A.seal.year), 1.05)]), slabMat); sl.rotation.x = -Math.PI / 2; sl.position.y = -.6; scene.add(sl);
  // ---- sea
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { ...U, tN: { value: E.noise }, fc: { value: fogC } }, vertexShader: `varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: `precision highp sampler3D;varying vec3 w;uniform sampler2D tF;uniform sampler3D tN;uniform float uTm,uFog;uniform vec3 uOrb,fc;${ONF}
    float ns(vec3 p){vec3 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return texture(tN,(i+f+.5)/32.).x;}
    vec3 land(vec2 p){vec2 u=vec2(p.x,-p.y)/125.*.5+.5;if(any(greaterThan(abs(u-.5),vec2(.499))))return vec3(0.);vec3 f=texture(tF,u).rgb;float e=(f.r*2.-1.)*12.5,o=(f.g*2.-1.)*12.5;float a=onf(f.b)*(exp(min(e,0.)*.85)+.35*exp(min(e,0.)*.28))*step(-12.3,e);float th=fract(atan(-p.x,p.y)/6.2831853+1.);float b=onf(2.+th*.82)*(exp(min(o,0.)*1.1)*.8+.25*exp(min(o,0.)*.4))*step(-12.3,o);return vec3(1.,.42,.10)*(a+b);}
    void main(){vec3 v=normalize(w-cameraPosition);float d=length(w-cameraPosition);float lod=clamp(d/120.,0.,1.);vec2 p=w.xz;float t=uTm;
      vec2 g=vec2(ns(vec3(p*.55,t*.9))-ns(vec3(p*.55+vec2(.6,0.),t*.9)),ns(vec3(p*.55,t*.9))-ns(vec3(p*.55+vec2(0.,.6),t*.9)))*1.2+vec2(ns(vec3(p*1.9+t*.4,t*1.4))-.5,ns(vec3(p*1.9+31.,t*1.4))-.5)*.5*(1.-lod);
      g*=1.-.8*uFar;vec3 n=normalize(vec3(g.x*.32,1.,g.y*.32));vec3 r=reflect(v,n);r.y=abs(r.y);float F=.02+.98*pow(1.-max(dot(n,-v),0.),5.);
      vec3 sky=mix(vec3(.030,.040,.062),vec3(.004,.009,.020),pow(clamp(r.y,0.,1.),.4));vec2 q=p+r.xz/max(r.y,.12)*2.2+n.xz*5.;vec3 L=land(q)*.55+land(p+n.xz*9.)*.45;
      vec3 c=vec3(.0008,.0022,.0040)+sky*F*.9+L*(.10+.55*F+.10*uFar)*mix(.35+1.3*smoothstep(.35,.75,ns(vec3(p*.8,t*.7))),.9,uFar);
      vec3 od=uOrb-w;c+=vec3(1.,.48,.14)*uKill*(1.6/(6.+dot(od,od)))*(.25+3.*pow(max(dot(normalize(od),r),0.),24.));
      float f=1.-exp(-d*d*uFog*uFog);gl_FragColor=vec4(mix(c,fc,f*.92),1.);}` })); sea.position.y = -.35; scene.add(sea);
  // ---- sky dome
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: `varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`, fragmentShader: `varying vec3 d;void main(){vec3 n=normalize(d);float h=max(n.y,0.);vec3 c=mix(vec3(.0055,.0105,.019)+vec3(.030,.018,.010)*exp(-h*9.),vec3(.0012,.0026,.0065),smoothstep(0.,.5,h));vec3 q=n*170.;vec3 i=floor(q);float r=fract(sin(dot(i,vec3(12.98,78.23,37.71)))*43758.54);float s=step(.9965,r)*smoothstep(.32,.0,length(fract(q)-.5));c+=vec3(.7,.8,1.)*s*.35*smoothstep(.05,.3,h);gl_FragColor=vec4(c,1.);}` })); sky.frustumCulled = false; scene.add(sky);
  // ---- lamps
  { const n = lamps.length / 8, g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), c = new Float32Array(n * 4), s = new Float32Array(n); for (let i = 0; i < n; i++) { p.set([lamps[i * 8], lamps[i * 8 + 1] + .5, lamps[i * 8 + 2]], i * 3); c.set([lamps[i * 8 + 3], lamps[i * 8 + 4], lamps[i * 8 + 5], lamps[i * 8 + 6]], i * 4); s[i] = lamps[i * 8 + 7]; } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('c', new THREE.BufferAttribute(c, 4)); g.setAttribute('s', new THREE.BufferAttribute(s, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U, h: { value: 1080 } }, vertexShader: `attribute vec4 c;attribute float s;uniform float h,uTm,uPul;varying vec3 k;${ONF}
      void main(){vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;float on=onf(s);if(on<.002){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;return;}float z=-v.z;float px=c.w*2.0*h*projectionMatrix[1][1]*.5/z;float mn=h/1080.*mix(1.7,2.5+1.1*uPul,uFar);float P=max(px,mn);float e=min(1.,px*px/(mn*mn));float tw=.86+.14*sin(uTm*9.+position.x*7.3+position.z*3.1);gl_PointSize=min(P,64.);float far=smoothstep(60.,260.,z);k=c.rgb*on*tw*6.5*max(e,mix(.0,.62,far))*(1.+1.1*uPul)*mix(vec3(1.),vec3(1.25,.92,.55),uFar);}`,
      fragmentShader: `varying vec3 k;void main(){float r=length(gl_PointCoord-.5)*2.;float f=max(0.,1.-r);gl_FragColor=vec4(k*(f*f*1.1+.7*smoothstep(.45,.1,r)),1.);}` });
    const L = new THREE.Points(g, m); L.frustumCulled = false; L.onBeforeRender = r => { const t = r.getRenderTarget(); m.uniforms.h.value = t ? t.height : 1080; }; scene.add(L); E.stats = { lamps: n, inst }; }
  // ---- flare flames
  const fl = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U, vertexShader: `attribute vec2 iS;varying vec2 u;varying float o;${ONF}void main(){u=uv*2.-1.;o=onf(iS.x);vec4 c=viewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);vec3 up=(viewMatrix*vec4(0.,1.,0.,0.)).xyz;c.xyz+=up*(u.y+.85)*2.6+vec3(1.,0.,0.)*u.x*1.5;gl_Position=projectionMatrix*c;}`, fragmentShader: `varying vec2 u;varying float o;uniform float uTm;void main(){float y=u.y*.5+.5;float w=sin(y*7.-uTm*15.)*.10*y+sin(y*15.-uTm*27.)*.05*y;float d=abs(u.x+w)/(.36*(1.-y)*smoothstep(-.05,.25,y)+.02);float f=smoothstep(1.,.0,d)*smoothstep(1.,.55,y);gl_FragColor=vec4(mix(vec3(1.,.28,.04),vec3(1.,.72,.36),f*f)*f*9.*min(o,1.5),1.);}` }), Math.max(1, flames.length));
  { const is = new Float32Array(flames.length * 2); flames.forEach(([x, h, z, s], i) => { fl.setMatrixAt(i, m4.makeTranslation(x, h + .55, z)); is[i * 2] = s; }); fl.geometry.setAttribute('iS', new THREE.InstancedBufferAttribute(is, 2)); fl.frustumCulled = false; scene.add(fl); }
  // ---- moon + orb
  scene.add(new THREE.HemisphereLight(0x35507c, 0x05070a, .55)); const moon = new THREE.DirectionalLight(0x86a8dc, .55); moon.position.set(-50, 60, -80); scene.add(moon);
  const orbL = new THREE.PointLight(0xffa148, 900, 46, 1.7), orb = new THREE.Mesh(new THREE.SphereGeometry(.34, 24, 16), basic(46, 27, 10)), halo = glow(9, [2.6, 1.35, .42]); scene.add(orbL, orb, halo);
  // comet tail as a ribbon that follows the path
  const TN = 60, tg = new THREE.BufferGeometry(), tp = new Float32Array(TN * 6), tk = new Float32Array(TN * 4), ti = []; for (let i = 0; i < TN; i++) { tk.set([i / (TN - 1), -1, i / (TN - 1), 1], i * 4); if (i < TN - 1) ti.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); } tg.setAttribute('position', new THREE.BufferAttribute(tp, 3)); tg.setAttribute('k', new THREE.BufferAttribute(tk, 2)); tg.setIndex(ti);
  const tail = new THREE.Mesh(tg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: U, vertexShader: `attribute vec2 k;varying vec2 q;void main(){q=k;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `varying vec2 q;uniform float uKill;void main(){float f=1.-abs(q.y);gl_FragColor=vec4(vec3(1.,.48,.13)*pow(1.-q.x,2.2)*(f*f*7.+pow(f,8.)*14.)*uKill,1.);}` })); tail.frustumCulled = false; scene.add(tail);

  // ---- choreography (T from bar 10)
  const sOf = T => key([[-.2, -.10], [0, -.045], [BAR, .20], [2 * BAR, .425], [2.55 * BAR, .555], [3.2 * BAR, .80], [3.85 * BAR, 1.0]], T);
  const hop = s => { const f = clamp((s - .435) / .105); return Math.sin(f * Math.PI) * 9; };
  const orbP = s => { const p = at(s); p.y = 1.9 + hop(s); return p; };
  const chase = T => { const s = sOf(T), L = .040, p = at(s - L).multiplyScalar(.5).add(at(s - L * .72).multiplyScalar(.5)); const h = key([[0, 9.5], [.6, 5.6], [BAR * 1.2, 4.6], [BAR * 2, 6.2], [BAR * 2.6, 13]], T); p.y = h; return p; };
  const top = T => { const k = clamp((T - 2.0 * BAR) / (4.78 * BAR - 2.0 * BAR)); const e = lerp(sss(0, 1, k), 1 - (1 - k) ** 2.6, .5); const H = Math.exp(lerp(Math.log(9), Math.log(304), e)) + 7 * ss(4.0 * BAR, 5 * BAR, T); return [e, H]; };
  return {
    name: 'city', scene, ao: 0, bg: 0x02040a, far: 1000, chaseEnd: 4.35 * BAR,
    update(T, t) {
      const s = sOf(T), p = orbP(s); U.uS.value = s; U.uS2.value = key([[3.25 * BAR, -.02], [4.55 * BAR, .92]], T); U.uTm.value = t; let k = 0; for (const q of KICKS) if (q <= t) k = Math.exp(-(t - q) * 9); U.uPul.value = k * ss(3.5 * BAR, 4.2 * BAR, T);
      const kill = T > 5 * BAR - .17 ? 0 : 1; U.uKill.value = kill * (1 + .9 * ss(5 * BAR - .55, 5 * BAR - .18, T)); U.uOrb.value.copy(p);
      const gone = s >= .999 ? Math.exp(-(T - 3.85 * BAR) * 4) : 1; orb.position.copy(p); halo.position.copy(p); orbL.position.copy(p).y += .8; orbL.intensity = 900 * gone; orb.visible = gone > .05 && kill > 0; halo.material.uniforms.k.value = gone * kill;
      const fk = ss(2.4 * BAR, 4.0 * BAR, T); U.uFar.value = fk; U.uFog.value = scene.fog.density = lerp(.0062, .0008, fk); const side = V3(0, 0, 0); for (let i = 0; i < TN; i++) { const f = i / (TN - 1), q = orbP(s - f * .055), u = at(s - f * .055 - .002).sub(at(s - f * .055 + .002)); side.set(-u.z, 0, u.x).normalize().multiplyScalar(.34 * (1 - f * .8)); tp.set([q.x - side.x, q.y, q.z - side.z, q.x + side.x, q.y, q.z + side.z], i * 6); } tg.attributes.position.needsUpdate = true; tail.visible = gone > .02;
    },
    camera(T) {
      const s = sOf(T), a = chase(T), look = at(s + .012); look.y = 1.6 + hop(s) * .7; const [e, H] = top(T); const k = ss(2.0 * BAR, 3.7 * BAR, T);
      const pos = a.clone().lerp(V3(0, 0, .5), sss(0, 1, k)); pos.y = lerp(a.y, H, ss(2.0 * BAR, 2.75 * BAR, T)); const tar = look.lerp(V3(0, 0, 0), sss(0, 1, k)); const up = V3(0, 1, 0).lerp(V3(0, 0, -1), ss(2.05 * BAR, 3.1 * BAR, T)).normalize();
      const c0 = at(s - .02), c1 = at(s), c2 = at(s + .02), bend = clamp((c1.x - c0.x) * (c2.z - c1.z) - (c1.z - c0.z) * (c2.x - c1.x), -20, 20) / 20;
      return { pos, tar, up, fov: lerp(74, 40, ss(2.0 * BAR, 4.2 * BAR, T)), roll: bend * .24 * (1 - k), focus: a.distanceTo(orbP(s)), aper: .006 * (1 - k), near: .3, far: 1500, minY: 2.5, lim: .9 };
    }
  };
}
const flames = [];
