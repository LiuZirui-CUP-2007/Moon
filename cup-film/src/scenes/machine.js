import * as THREE from 'three';
import { BAR, CUT, ss, lerp, kick, KICKS } from '../timeline.js';
import { CL, CR, RR, framed, toFrame, headLight, fig8, shell8 } from '../path.js';
import { V3, studio, dataTex, basic, lathe, mergeGeometries, toCreasedNormals, rng, extrude } from '../lib.js';
const TAU = Math.PI * 2;

export function gearShape(N, mod, holes = 'spoke', spokes = 6, hubR) {
  const R = N * mod / 2, ro = R + mod * .92, ri = R - mod * 1.12, s = new THREE.Shape(), step = TAU / N; const P = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];
  for (let i = 0; i < N; i++) { const a = i * step; const pts = [[ri, -.36], [ri + mod * .25, -.285], [R, -.245], [ro - mod * .12, -.135], [ro, -.10], [ro, .10], [ro - mod * .12, .135], [R, .245], [ri + mod * .25, .285], [ri, .36]]; pts.forEach(([r, f], j) => { const [x, y] = P(r, a + f * step); i === 0 && j === 0 ? s.moveTo(x, y) : s.lineTo(x, y); }); }
  s.closePath(); hubR = hubR ?? R * .24; const rim = ri - mod * 1.3;
  if (holes === 'spoke') for (let k = 0; k < spokes; k++) { // windows with rounded corners
    const w = TAU / spokes, a0 = k * w + .16 * w, a1 = (k + 1) * w - .16 * w, r0 = hubR * 1.35, r1 = rim; const h = new THREE.Path(); const n = 22; const am = (a0 + a1) / 2, half0 = (a1 - a0) / 2; const pts = [];
    for (let i = 0; i <= n; i++) pts.push(P(r1, a0 + (a1 - a0) * i / n)); for (let i = 0; i <= n; i++) { const f = 1 - i / n; pts.push(P(r0, am - half0 * .55 + half0 * 1.1 * f)); }
    // chaikin twice for soft corners
    let q = pts; for (let c = 0; c < 2; c++) { const o = []; q.forEach((p, i) => { const b = q[(i + 1) % q.length]; o.push([p[0] * .75 + b[0] * .25, p[1] * .75 + b[1] * .25], [p[0] * .25 + b[0] * .75, p[1] * .25 + b[1] * .75]); }); q = o; }
    q.forEach((p, i) => i ? h.lineTo(...p) : h.moveTo(...p)); h.closePath(); s.holes.push(h);
  } else if (holes === 'round') for (let k = 0; k < spokes; k++) { const h = new THREE.Path(); const a = k * TAU / spokes, c = (hubR + rim) / 2; h.absarc(Math.cos(a) * c, Math.sin(a) * c, (rim - hubR) * .33, 0, TAU, true); s.holes.push(h); }
  const c = new THREE.Path(); c.absarc(0, 0, hubR * .45, 0, TAU, true); s.holes.push(c); return { s, R, ro, ri, rim, hubR };
}
function faceUV(g, R) { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / R * .5 + .5, p.getY(i) / R * .5 + .5); return g; }
const wash = g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g.index ? g.toNonIndexed() : g; };

// kick-stepped rotation: everything surges on each kick
const surge = t => { let a = t * .55; for (const k of KICKS) if (k < t) a += .16 * (1 - Math.exp(-(t - k) * 9)); return a; };
function kit() {
  // concentric brushing: anisotropy direction (tangential) + radial roughness grain
  const R = rng(5), ringN = Array.from({ length: 512 }, () => R());
  const aniso = dataTex(256, 256, (u, v) => { const x = u - .5, y = v - .5, r = Math.hypot(x, y) + 1e-5; return [-y / r * .5 + .5, x / r * .5 + .5, 1, 1]; }, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
  const rough = dataTex(1024, 1024, (u, v) => { const r = Math.hypot(u - .5, v - .5) * 2 * 511; const i = Math.floor(r), f = r - i, n = ringN[i & 511] * (1 - f) + ringN[(i + 1) & 511] * f; const g = .55 + .45 * n; return [1, g, 1, 1]; });
  const metal = (c, r, an = .75, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, metalness: 1, roughness: r, anisotropy: an, anisotropyMap: an ? aniso : null, roughnessMap: rough, envMapIntensity: 1, ...o });
  const steel = metal(0x8f98a5, .34), dark = metal(0x2b3038, .36, .7), gold = metal(0xd9953c, .30), bronze = metal(0x8a5424, .34), chrome = new THREE.MeshPhysicalMaterial({ color: 0xc9d2de, metalness: 1, roughness: .09 }), plain = new THREE.MeshPhysicalMaterial({ color: 0x363c46, metalness: 1, roughness: .30 }), goldS = new THREE.MeshPhysicalMaterial({ color: 0xe2a048, metalness: 1, roughness: .16 });

  function gear(N, mod, th, mat, rimMat, holes, spokes) {
    const G = new THREE.Group(), q = gearShape(N, mod, holes, spokes);
    let g = extrude(q.s, { depth: th, bevelEnabled: true, bevelThickness: mod * .13, bevelSize: mod * .11, bevelOffset: -mod * .11, bevelSegments: 3, curveSegments: 40 }, .55); g.translate(0, 0, -th / 2); g = faceUV(g, q.ro); G.add(new THREE.Mesh(g, mat));
    const z = th / 2 + mod * .13, parts = [], rim = q.rim, h = q.hubR;
    // raised rim band, hub collar, bolts, engraved ring
    const ring = (r0, r1, hh, b = .02) => { const pr = [[r0, 0]], cx = (r0 + r1) / 2, hw = (r1 - r0) / 2; for (let i = 0; i <= 10; i++) { const a = Math.PI * (1 - i / 10); pr.push([cx + Math.cos(a) * hw, hh * .35 + Math.sin(a) * hh * .65]); } pr.push([r1, 0]); const l = lathe(pr, 160, .7); l.rotateX(Math.PI / 2); l.translate(0, 0, z - .001); return l; };
    parts.push(ring(rim + mod * .10, q.ri - mod * .18, mod * .16, mod * .06), ring(h * .92, h * 1.12, mod * .28, mod * .08), ring(h * .36, h * .62, mod * .75, mod * .1));
    const cap = lathe([[0, mod * .95], [h * .26, mod * .92], [h * .34, mod * .8], [h * .36, 0]], 64); cap.rotateX(Math.PI / 2); cap.translate(0, 0, z); parts.push(cap);
    for (const [cnt, r, s] of [[8, h * .78, mod * .26], [Math.max(8, spokes * 2), (rim + q.ri) / 2, mod * .17]]) for (let i = 0; i < cnt; i++) { const b = new THREE.CylinderGeometry(s, s * 1.06, s * 1.1, 6); b.rotateX(Math.PI / 2); const a = (i + .5) * TAU / cnt; b.translate(Math.cos(a) * r, Math.sin(a) * r, z + s * .45 + mod * .12); parts.push(toCreasedNormals(b.toNonIndexed(), .3)); }
    const m = mergeGeometries(parts.map(p => wash(faceUV(p, q.ro)))); G.add(new THREE.Mesh(m, rimMat)); G.userData = { N, R: q.R, mod }; G.traverse(o => { o.castShadow = o.receiveShadow = true; }); return G;
  }
  return { steel, dark, gold, bronze, chrome, plain, goldS, gear };
}
// Two gears of the emblem's own radius, one behind the other, driven by a shared pinion in the notch.
export function pumpScene(E) {
  const mod = .16, N = 36, K = N * mod / 2 / RR, frame = { K }, scene = new THREE.Scene(), gears = new THREE.Group(), h = V3(0, 0, 0), { steel, dark, gold, bronze, chrome, plain, goldS, gear } = kit(); scene.add(gears); scene.fog = new THREE.FogExp2(0x030406, .021);
  scene.environment = studio(E, [[0, 9, 3, 12, 4, 3.6, 3.3, 3.0], [-9, 1.5, 4, 2.2, 9, 4.6, 2.9, 1.4], [9, 2, 3, 1.6, 10, 1.5, 2.7, 4.8], [0, -8, 5, 9, 1.6, 1.4, .8, .3], [-6, 6, 8, 4, 2, 1.8, 1.6, 1.4], [6, -2, -8, 2, 7, 2, 3, 4.6], [7, 4.5, 7, 1, 6, 2.6, 1.7, .8], [0, -1, 12, 14, 2.4, .32, .36, .44]], [.012, .016, .024]); scene.environmentIntensity = .85;
  const chain = [], add = (g, x, y, z, par, phi) => { if (par) { const a = par.userData, b = g.userData, d = a.R + b.R; g.position.set(par.position.x + Math.cos(phi) * d, par.position.y + Math.sin(phi) * d, z ?? par.position.z); g.userData.par = par; g.userData.phi = phi; } else { g.position.set(x, y, z); g.userData.w = 1; } gears.add(g); chain.push(g); return g; };
  const A = add(gear(N, mod, .42, steel, goldS, 'spoke', 6), CL[0] * K, CL[1] * K, -.23);
  const NP = 16, reach = (N + NP) * mod / 2, half = Math.hypot(CR[0] - CL[0], CR[1] - CL[1]) * K / 2, tilt = Math.atan2(CR[1] - CL[1], CR[0] - CL[0]), lift = Math.acos(half / reach);
  const P1 = add(gear(NP, mod, 1.1, dark, goldS, 'round', 5), 0, 0, -.42, A, tilt + lift), B = add(gear(N, mod, .42, gold, chrome, 'spoke', 6), 0, 0, -.86, P1, tilt - lift);
  add(gear(20, mod, .46, bronze, chrome, 'spoke', 5), 0, 0, -.23, A, -2.0); add(gear(28, mod, .46, dark, goldS, 'spoke', 6), 0, 0, -.23, A, 2.78); add(gear(24, mod, .46, steel, goldS, 'spoke', 5), 0, 0, -.86, B, -1.12); add(gear(30, mod, .46, bronze, goldS, 'spoke', 6), 0, 0, -.86, B, .36);
  // deeper, larger trains fill the hall
  const F = add(gear(64, .2, .6, dark, plain, 'spoke', 8), -8.4, 3.8, -3.4); F.userData.w = -.45; add(gear(30, .2, .6, bronze, goldS, 'spoke', 6), 0, 0, -3.4, F, .32); add(gear(24, .2, .6, steel, goldS, 'round', 6), 0, 0, -3.4, F, -1.35);
  const H = add(gear(90, .24, .7, plain, dark, 'spoke', 10), 9.6, -4.4, -6.4); H.userData.w = .22; add(gear(40, .24, .7, dark, goldS, 'spoke', 6), 0, 0, -6.4, H, 2.1); add(gear(48, .24, .7, bronze, plain, 'spoke', 8), 0, 0, -6.4, H, 3.0);
  const J = add(gear(22, .3, .6, dark, goldS, 'round', 5), 13.6, 7.6, 2.4); J.userData.w = -1.1; const J2 = add(gear(26, .3, .6, dark, goldS, 'spoke', 5), -14.2, -7.9, 2.4); J2.userData.w = .9;
  for (const g of chain) { const s = new THREE.Mesh(new THREE.CylinderGeometry(g.userData.R * .10, g.userData.R * .10, 12, 48), dark); s.rotation.x = Math.PI / 2; s.position.copy(g.position); s.position.z -= 6.3; s.receiveShadow = true; gears.add(s); }
  const key1 = new THREE.SpotLight(0xffd9a8, 2100, 0, .75, .5, 2); key1.position.set(-13, 15, 19); key1.castShadow = true; key1.shadow.mapSize.set(2048, 2048); key1.shadow.bias = -.0004; key1.shadow.normalBias = .02; key1.shadow.camera.near = 6; key1.shadow.camera.far = 60; scene.add(key1, key1.target);
  const rim = new THREE.SpotLight(0x78b4ff, 2600, 0, .8, .8, 2); rim.position.set(20, 7, 4); scene.add(rim, rim.target); const orbL = new THREE.PointLight(0xffa040, 55, 16, 2); scene.add(orbL);
  return {
    name: 'pump', scene, ao: 1.1, bg: 0x010204, camera: framed(frame, CUT.pump, { aper: .012 }),
    update(T, t) { const a = -surge(t); for (const q of chain) { const u = q.userData; u.th = u.par ? u.phi + Math.PI + Math.PI / u.N + (u.phi - u.par.userData.th) * u.par.userData.N / u.N : a * u.w; q.rotation.z = u.th; } toFrame(frame, headLight(t, h), orbL.position); orbL.position.z = 1.3; }
  };
}
// A twin-intake machine whose lip is the outline of the two circles.
export function turbineScene(E) {
  const K = 2 / RR, frame = { K }, scene = new THREE.Scene(), turb = new THREE.Group(), h = V3(0, 0, 0), { chrome, plain, goldS } = kit(); scene.add(turb); scene.fog = new THREE.FogExp2(0x030406, .028);
  scene.environment = studio(E, [[0, 9, 2, 10, 2.2, 14, 12.5, 11], [-9, 1.5, 4, 1.1, 9, 16, 10.5, 5.5], [9, 2, 3, .8, 10, 5, 9, 15], [0, -8, 5, 9, 1, 2.4, 1.3, .5], [-6, 7, 7, 2.4, 1.2, 5, 4.6, 4], [6, -2, -8, 1, 7, 4, 6, 9], [7, 4.5, 7, .5, 5, 7, 4.4, 2]], [.006, .009, .014]); scene.environmentIntensity = .8;
  // ---- twin turbines
  const bladeGeo = (r0, r1, c0, c1, tw0, tw1, nR = 16, nC = 10) => {
    const pos = [], uv = [], idx = []; for (let side = 0; side < 2; side++) for (let i = 0; i <= nR; i++) for (let j = 0; j <= nC; j++) { const f = i / nR, c = j / nC, r = lerp(r0, r1, f), ch = lerp(c0, c1, Math.sin(f * 1.5) ** .8), tw = lerp(tw0, tw1, f), camber = Math.sin(c * Math.PI) * .10 * ch, th = .045 * Math.sqrt(Math.max(0, 1 - (2 * c - 1) ** 2)) * (1 - f * .55) * (side ? 1 : -1); const x = (c - .5) * ch, y = camber + th; const sweep = f * f * .22; const tx = x * Math.cos(tw) - y * Math.sin(tw) + sweep, tz = -(x * Math.sin(tw) + y * Math.cos(tw)); const a = tx / r; pos.push(Math.cos(a) * r, Math.sin(a) * r, tz); uv.push(f, c); }
    const W = nC + 1, S = (nR + 1) * W; for (let side = 0; side < 2; side++) for (let i = 0; i < nR; i++) for (let j = 0; j < nC; j++) { const a = side * S + i * W + j, b = a + 1, c = a + W, d = c + 1; side ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  const bladeMat = new THREE.MeshPhysicalMaterial({ color: 0x9aa4b2, metalness: 1, roughness: .20, side: THREE.DoubleSide }), statMat = new THREE.MeshPhysicalMaterial({ color: 0x5b4632, metalness: 1, roughness: .32, side: THREE.DoubleSide });
  const fans = [], cores = [];
  const heat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { t: { value: 0 }, k: { value: 0 } }, vertexShader: `varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `varying vec2 p;uniform float t,k;void main(){float r=length(p),a=atan(p.y,p.x);float s=.5+.5*sin(a*9.-t*14.+r*7.);float s2=.5+.5*sin(a*23.+t*21.);float ring=smoothstep(.25,.75,r)*smoothstep(1.78,1.3,r);vec3 c=mix(vec3(1.,.20,.03),vec3(1.,.62,.22),s*s2+k*.4);gl_FragColor=vec4(c*ring*(.35+2.4*s*s2)*(.25+k*k*14.),1.);}` });
  // the bell-mouth: one profile swept around the fused outline; its golden crest carries the line
  const O = fig8(RR), Z0 = .68, off = pr => pr.map(([r, z]) => [(r - 2) / K, (z - Z0) / K]), body = (pr, m, c = .5) => { const o = new THREE.Mesh(toCreasedNormals(shell8(off(pr), K), c), m); turb.add(o); return o; };
  body([[1.565, -2.4], [1.565, -.5], [1.60, -.12], [1.70, .26], [1.83, .54], [1.95, .665], [2.04, .67], [2.16, .60], [2.25, .44], [2.30, .2], [2.32, -.2], [2.32, -.55], [2.25, -.6], [2.25, -.8], [2.32, -.85], [2.32, -1.5], [2.25, -1.56], [2.25, -1.8], [2.31, -1.86], [2.2, -2.4]], new THREE.MeshPhysicalMaterial({ color: 0x6d7683, metalness: 1, roughness: .17, side: THREE.DoubleSide }));
  // the bulkhead steps away from the lip in offsets of the same outline, with a lamp in every groove
  body([[2.30, -1.5], [2.62, -1.5], [2.66, -1.42], [3.5, -1.42], [3.56, -1.5], [3.56, -1.86], [3.78, -1.86], [3.78, -1.5], [3.84, -1.42], [5.3, -1.55], [5.4, -1.65], [5.4, -2.1], [5.7, -2.1], [5.7, -1.7], [5.8, -1.6], [8.2, -1.95], [8.3, -2.05], [8.3, -2.6], [8.7, -2.6], [8.7, -2.1], [8.8, -2.0], [16, -2.9], [16, -3.4], [2.30, -3.4]], new THREE.MeshPhysicalMaterial({ color: 0x3a424e, metalness: .9, roughness: .50, side: THREE.DoubleSide }), .35);
  const led = basic(5, 2.7, .95); for (const [r, z] of [[3.67, -1.80], [5.55, -2.04], [8.5, -2.54]]) body([[r - .05, z], [r - .05, z + .05], [r + .05, z + .05], [r + .05, z]], led);
  body([[1.915, .62], [1.94, .69], [2.0, .715], [2.06, .69], [2.085, .62]], goldS, 1);
  { const P = O.map((p, i) => { const a = O[(i + O.length - 1) % O.length], b = O[(i + 1) % O.length], x = b[1] - a[1], y = a[0] - b[0], l = Math.hypot(x, y); return [p[0] * K, p[1] * K, x / l, y / l]; });
    const bolts = [], pr = rng(8); for (let i = 0; i < 360; i += 6) { const [x, y, nx, ny] = P[i], b = new THREE.CylinderGeometry(.032, .034, .05, 6); b.rotateX(Math.PI / 2); b.translate(x + nx * .285, y + ny * .285, .30 - Z0); bolts.push(b); for (const [d, z, s] of [[.95, -1.42, 2.1], [1.32, -1.42, 2.1], [2.9, -1.50, 2.8]]) if (i % 12 === 0 || d < 2) { const c = new THREE.CylinderGeometry(.034 * s, .036 * s, .06 * s, 6); c.rotateX(Math.PI / 2); c.translate(x + nx * d, y + ny * d, z - Z0 + .03); bolts.push(c); } } turb.add(new THREE.Mesh(mergeGeometries(bolts), goldS));
    for (let i = 0; i < 360; i += 9) { const [x, y, nx, ny] = P[i], r = .45 + (i / 9 % 3) * .13, q = (d, z) => V3(x + nx * d, y + ny * d, z - Z0); turb.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([q(.33, -1.2), q(r + .08, -1.05), q(r + .55, -.62), q(r + 1.05, -.62), q(r + 1.5, -1.1), q(r + 1.7, -2.4)]), 48, .05 + pr() * .045, 12), i / 9 % 3 ? plain : goldS)); } }
  for (const sx of [-1, 1]) {
    const T = new THREE.Group(), c0 = sx < 0 ? CL : CR; T.position.set(c0[0] * K, c0[1] * K, -Z0 - .25); T.scale.setScalar(.875); turb.add(T);
    const fan = new THREE.Group(); const bg = mergeGeometries(Array.from({ length: 24 }, (_, i) => { const g = bladeGeo(.40, 1.755, .30, .62, .55, 1.12); g.rotateZ(i * TAU / 24); return g; })); fan.add(new THREE.Mesh(bg, bladeMat));
    const sp = lathe([[0, .78], [.10, .74], [.22, .60], [.33, .38], [.41, .10], [.44, -.12], [.44, -.5]], 96); sp.rotateX(Math.PI / 2); fan.add(new THREE.Mesh(sp, new THREE.MeshPhysicalMaterial({ color: 0x1b1f26, metalness: 1, roughness: .22 })));
    { // spiral mark
      const pts = []; for (let i = 0; i <= 60; i++) { const f = i / 60, a = f * 7, r = .05 + .34 * f; pts.push(V3(Math.cos(a) * r, Math.sin(a) * r, .775 - 1.25 * r * r * 2.1 - .1 * r + .012)); } fan.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, .016, 8), goldS));
    }
    T.add(fan); fans.push([fan, sx]);
    const st = new THREE.Group(); const sg = mergeGeometries(Array.from({ length: 36 }, (_, i) => { const g = bladeGeo(.45, 1.78, .22, .30, -.35, -.55, 6, 6); g.rotateZ(i * TAU / 36); return g; })); const sm = new THREE.Mesh(sg, statMat); sm.position.z = -.75; st.add(sm); T.add(st);
    const c = new THREE.Mesh(new THREE.RingGeometry(.3, 1.78, 96, 1), heat); c.position.z = -1.25; T.add(c); cores.push(c);
  }
  // hall ribs behind the turbines
  { const ribs = []; for (let i = 0; i < 9; i++) { const g = lathe([[12, -.2], [12, .2], [13.2, .2], [13.2, -.2]], 6, .1); g.rotateX(Math.PI / 2); g.translate(0, 0, 3 - i * 3.4); ribs.push(g); } turb.add(new THREE.Mesh(mergeGeometries(ribs), plain));
    const strips = []; for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(.09, 5.4, .09); g.translate(s * 11, 1.6, 3 - i * 3.4); strips.push(g); } turb.add(new THREE.Mesh(mergeGeometries(strips), basic(5, 3.1, 1.4))); }
  turb.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });

  { const w = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.MeshStandardMaterial({ color: 0x0b0e13, metalness: .8, roughness: .45 })); w.position.z = -9; turb.add(w); }
  const key1 = new THREE.SpotLight(0xffd9a8, 2600, 0, .6, .5, 2); key1.position.set(-9, 13, 17); key1.castShadow = true; key1.shadow.mapSize.set(2048, 2048); key1.shadow.bias = -.0004; key1.shadow.normalBias = .02; key1.shadow.camera.near = 5; key1.shadow.camera.far = 50; scene.add(key1, key1.target);
  const rim = new THREE.SpotLight(0x78b4ff, 620, 0, .7, .8, 2); rim.position.set(19, 9, 8); scene.add(rim, rim.target); const orbL = new THREE.PointLight(0xffa040, 38, 12, 2); scene.add(orbL);
  const heatL = [CL, CR].map(c => { const l = new THREE.PointLight(0xff6a20, 0, 9, 2); l.position.set(c[0] * K, c[1] * K, -1.7); turb.add(l); return l; });
  return {
    name: 'turbine', scene, ao: 1.1, bg: 0x010204, camera: framed(frame, CUT.turbine, { aper: .010 }),
    update(T, t) { const sp = 7 * T + 11 * T * T, k = ss(.1, BAR, T); for (const [f, s] of fans) f.rotation.z = sp * s * -1; heat.uniforms.t.value = t; heat.uniforms.k.value = k; for (const l of heatL) l.intensity = 12 + 220 * k * k; led.color.setRGB(5, 2.7, .95).multiplyScalar(.35 + 1.5 * kick(t, 7)); toFrame(frame, headLight(t, h), orbL.position); orbL.position.z = 1.2; }
  };
}
