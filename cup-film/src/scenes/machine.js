import * as THREE from 'three';
import { BAR, BEAT, bar, key, ss, sss, lerp, KICKS } from '../timeline.js';
import { V3, studio, dataTex, basic, glow, lathe, mergeGeometries, toCreasedNormals, rng, extrude } from '../lib.js';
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

export function machineScene(E) {
  const scene = new THREE.Scene(), gears = new THREE.Group(), turb = new THREE.Group(); scene.add(gears, turb); scene.fog = new THREE.FogExp2(0x030406, .045);
  scene.environment = studio(E, [[0, 9, 2, 10, 2.2, 14, 12.5, 11], [-9, 1.5, 4, 1.1, 9, 16, 10.5, 5.5], [9, 2, 3, .8, 10, 5, 9, 15], [0, -8, 5, 9, 1, 2.4, 1.3, .5], [-6, 7, 7, 2.4, 1.2, 5, 4.6, 4], [6, -2, -8, 1, 7, 4, 6, 9], [7, 4.5, 7, .5, 5, 7, 4.4, 2]], [.006, .009, .014]);
  const envT = scene.environment, envG = studio(E, [[0, 9, 3, 12, 4, 3.6, 3.3, 3.0], [-9, 1.5, 4, 2.2, 9, 4.6, 2.9, 1.4], [9, 2, 3, 1.6, 10, 1.5, 2.7, 4.8], [0, -8, 5, 9, 1.6, 1.4, .8, .3], [-6, 6, 8, 4, 2, 1.8, 1.6, 1.4], [6, -2, -8, 2, 7, 2, 3, 4.6], [7, 4.5, 7, 1, 6, 2.6, 1.7, .8], [0, -1, 12, 14, 2.4, .32, .36, .44]], [.012, .016, .024]);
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
  const chain = []; const speed = { v: 0 };
  const add = (g, x, y, z, par, phi) => { if (par) { const a = par.userData, b = g.userData, d = a.R + b.R; g.position.set(par.position.x + Math.cos(phi) * d, par.position.y + Math.sin(phi) * d, par.position.z + (z ?? 0)); g.userData.par = par; g.userData.phi = phi; } else { g.position.set(x, y, z); g.userData.w = 1; } gears.add(g); chain.push(g); return g; };
  const mod = .16; // front train
  const A = add(gear(36, mod, .42, steel, goldS, 'spoke', 6), -36 * mod / 2, 0, 0); const B = add(gear(36, mod, .42, gold, chrome, 'spoke', 6), 0, 0, 0, A, 0);
  const C = add(gear(16, mod, .5, dark, goldS, 'round', 5), 0, 0, 0, A, 1.98); const D = add(gear(16, mod, .5, bronze, chrome, 'round', 5), 0, 0, 0, B, 1.16);
  add(gear(14, mod, .5, gold, chrome, 'round', 5), 0, 0, 0, A, -2.2); add(gear(20, mod, .46, dark, goldS, 'spoke', 5), 0, 0, 0, B, -1.05);
  // deeper, larger trains
  const F = add(gear(64, .2, .6, dark, plain, 'spoke', 8), -1.2, 2.2, -2.3); F.userData.w = -.45; add(gear(30, .2, .6, bronze, goldS, 'spoke', 6), 0, 0, 0, F, -.62); add(gear(24, .2, .6, steel, goldS, 'round', 6), 0, 0, 0, F, 2.75);
  const H = add(gear(90, .24, .7, plain, dark, 'spoke', 10), 3.5, -3, -5.2); H.userData.w = .22; add(gear(40, .24, .7, dark, goldS, 'spoke', 6), 0, 0, 0, H, 2.1);
  // front pinion hanging close to lens
  const J = add(gear(18, .22, .5, dark, goldS, 'round', 5), 5.4, 3.1, 2.4); J.userData.w = -1.4;
  // shafts
  for (const g of chain) { const s = new THREE.Mesh(new THREE.CylinderGeometry(g.userData.R * .10, g.userData.R * .10, 12, 48), chrome); s.rotation.x = Math.PI / 2; s.position.copy(g.position); s.position.z -= 6; s.receiveShadow = true; gears.add(s); }

  // ---- twin turbines
  const bladeGeo = (r0, r1, c0, c1, tw0, tw1, nR = 16, nC = 10) => {
    const pos = [], uv = [], idx = []; for (let side = 0; side < 2; side++) for (let i = 0; i <= nR; i++) for (let j = 0; j <= nC; j++) { const f = i / nR, c = j / nC, r = lerp(r0, r1, f), ch = lerp(c0, c1, Math.sin(f * 1.5) ** .8), tw = lerp(tw0, tw1, f), camber = Math.sin(c * Math.PI) * .10 * ch, th = .045 * Math.sqrt(Math.max(0, 1 - (2 * c - 1) ** 2)) * (1 - f * .55) * (side ? 1 : -1); const x = (c - .5) * ch, y = camber + th; const sweep = f * f * .22; const tx = x * Math.cos(tw) - y * Math.sin(tw) + sweep, tz = -(x * Math.sin(tw) + y * Math.cos(tw)); const a = tx / r; pos.push(Math.cos(a) * r, Math.sin(a) * r, tz); uv.push(f, c); }
    const W = nC + 1, S = (nR + 1) * W; for (let side = 0; side < 2; side++) for (let i = 0; i < nR; i++) for (let j = 0; j < nC; j++) { const a = side * S + i * W + j, b = a + 1, c = a + W, d = c + 1; side ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  const bladeMat = new THREE.MeshPhysicalMaterial({ color: 0x9aa4b2, metalness: 1, roughness: .20, side: THREE.DoubleSide }), statMat = new THREE.MeshPhysicalMaterial({ color: 0x5b4632, metalness: 1, roughness: .32, side: THREE.DoubleSide });
  const fans = [], cores = [];
  const heat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { t: { value: 0 }, k: { value: 0 } }, vertexShader: `varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `varying vec2 p;uniform float t,k;void main(){float r=length(p),a=atan(p.y,p.x);float s=.5+.5*sin(a*9.-t*14.+r*7.);float s2=.5+.5*sin(a*23.+t*21.);float ring=smoothstep(.25,.75,r)*smoothstep(1.78,1.3,r);vec3 c=mix(vec3(1.,.20,.03),vec3(1.,.62,.22),s*s2+k*.4);gl_FragColor=vec4(c*ring*(.35+2.4*s*s2)*(.25+k*k*14.),1.);}` });
  for (const sx of [-1, 1]) {
    const T = new THREE.Group(); T.position.set(sx * 2.32, 0, 0); turb.add(T);
    const cowl = lathe([[1.80, -2.6], [1.78, -.6], [1.80, .25], [1.86, .52], [1.98, .66], [2.12, .62], [2.22, .46], [2.27, .2], [2.29, -.2], [2.29, -.55], [2.24, -.6], [2.24, -.8], [2.29, -.85], [2.29, -1.5], [2.22, -1.56], [2.22, -1.8], [2.28, -1.86], [2.2, -2.6]], 200, .45); cowl.rotateX(Math.PI / 2); T.add(new THREE.Mesh(cowl, new THREE.MeshPhysicalMaterial({ color: 0x6d7683, metalness: 1, roughness: .17, side: THREE.DoubleSide })));
    const lip = lathe([[1.86, .52], [1.9, .60], [1.98, .675], [2.06, .68], [2.13, .63]], 200); lip.rotateX(Math.PI / 2); lip.translate(0, 0, .012); T.add(new THREE.Mesh(lip, goldS));
    const fan = new THREE.Group(); const bg = mergeGeometries(Array.from({ length: 24 }, (_, i) => { const g = bladeGeo(.40, 1.755, .30, .62, .55, 1.12); g.rotateZ(i * TAU / 24); return g; })); fan.add(new THREE.Mesh(bg, bladeMat));
    const sp = lathe([[0, .78], [.10, .74], [.22, .60], [.33, .38], [.41, .10], [.44, -.12], [.44, -.5]], 96); sp.rotateX(Math.PI / 2); fan.add(new THREE.Mesh(sp, new THREE.MeshPhysicalMaterial({ color: 0x1b1f26, metalness: 1, roughness: .22 })));
    { // spiral mark
      const pts = []; for (let i = 0; i <= 60; i++) { const f = i / 60, a = f * 7, r = .05 + .34 * f; pts.push(V3(Math.cos(a) * r, Math.sin(a) * r, .775 - 1.25 * r * r * 2.1 - .1 * r + .012)); } fan.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, .016, 8), goldS));
    }
    T.add(fan); fans.push([fan, sx]);
    const st = new THREE.Group(); const sg = mergeGeometries(Array.from({ length: 36 }, (_, i) => { const g = bladeGeo(.45, 1.78, .22, .30, -.35, -.55, 6, 6); g.rotateZ(i * TAU / 36); return g; })); const sm = new THREE.Mesh(sg, statMat); sm.position.z = -.75; st.add(sm); T.add(st);
    const c = new THREE.Mesh(new THREE.RingGeometry(.3, 1.78, 96, 1), heat); c.position.z = -1.25; T.add(c); cores.push(c);
    const bolts = mergeGeometries(Array.from({ length: 40 }, (_, i) => { const b = new THREE.CylinderGeometry(.032, .034, .05, 6); const a = i * TAU / 40; b.rotateX(Math.PI / 2); b.translate(Math.cos(a) * 2.255, Math.sin(a) * 2.255, .33); return b; })); T.add(new THREE.Mesh(bolts, goldS));
    // feed pipes around the casing
    const pr = rng(sx + 9); for (let i = 0; i < 9; i++) { const a = lerp(.25, Math.PI - .25, i / 8) + (sx > 0 ? 0 : 0), r = 2.42 + (i % 3) * .13; const pts = [V3(Math.cos(a) * r, Math.sin(a) * r, .1), V3(Math.cos(a) * (r + .05), Math.sin(a) * (r + .05), -.9), V3(Math.cos(a + .2) * (r + .5), Math.sin(a + .2) * (r + .5), -1.8), V3(Math.cos(a + .25) * (r + 2.6), Math.sin(a + .25) * (r + 2.6), -2.6)]; T.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, .05 + pr() * .035, 12), i % 3 ? plain : goldS)); }
  }
  // hall ribs behind the turbines
  { const ribs = []; for (let i = 0; i < 9; i++) { const g = lathe([[5.6, -.1], [5.6, .1], [6.1, .1], [6.1, -.1]], 6, .1); g.rotateX(Math.PI / 2); g.translate(0, 0, 4 - i * 2.2); ribs.push(g); } turb.add(new THREE.Mesh(mergeGeometries(ribs), plain));
    const strips = []; for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(.05, 2.6, .05); g.translate(s * 5.2, 1.2, 4 - i * 2.2); strips.push(g); } turb.add(new THREE.Mesh(mergeGeometries(strips), basic(5, 3.1, 1.4))); }
  turb.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });

  const key1 = new THREE.SpotLight(0xffd9a8, 900, 40, .55, .5, 2); key1.position.set(-6, 9, 9); key1.castShadow = true; key1.shadow.mapSize.set(2048, 2048); key1.shadow.bias = -.0004; key1.shadow.normalBias = .02; key1.shadow.camera.near = 3; key1.shadow.camera.far = 32; scene.add(key1, key1.target);
  const rim = new THREE.SpotLight(0x78b4ff, 700, 40, .6, .8, 2); rim.position.set(9, 3, -3); rim.target.position.set(0, 0, 0); scene.add(rim, rim.target);
  const orbL = new THREE.PointLight(0xffa040, 30, 12, 2), orb = new THREE.Mesh(new THREE.SphereGeometry(.055, 24, 16), basic(60, 34, 12)), halo = glow(1.7, [3.2, 1.7, .55]); scene.add(orbL, orb, halo);
  const heatL = [-1, 1].map(s => { const l = new THREE.PointLight(0xff6a20, 0, 9, 2); l.position.set(s * 2.32, 0, -.9); turb.add(l); return l; });
  const T1 = BAR;
  // kick-stepped rotation: gears surge on each kick
  const surge = t => { let a = t * .55; for (const k of KICKS) if (k < t) a += .16 * (1 - Math.exp(-(t - k) * 9)); return a; };
  const op = T => { const x = lerp(-3.6, .15, ss(-.1, T1, T)); return V3(x, .12 + Math.sin(T * 5) * .10, .62 + .25 * Math.sin(T * 3.2)); };
  return {
    name: 'machine', scene, ao: 1.1, bg: 0x010204,
    update(T, t) {
      const g = T < T1; gears.visible = g; turb.visible = !g; const a = surge(t);
      for (const q of chain) { const u = q.userData; u.th = u.par ? u.phi + Math.PI + Math.PI / u.N + (u.phi - u.par.userData.th) * u.par.userData.N / u.N : a * u.w; q.rotation.z = u.th; }
      const sp = 9 * T + 14 * Math.pow(Math.max(0, T - T1), 2); for (const [f, s] of fans) f.rotation.z = sp * s * -1;
      const k = ss(T1, 2 * T1, T); heat.uniforms.t.value = t; heat.uniforms.k.value = k; for (const l of heatL) l.intensity = 12 + 260 * k * k;
      const o = g ? op(T) : V3(Math.sin(T * 3) * .5 * (1 - k), .3 * (1 - k) + .05, lerp(4.2, .9, sss(T1, 2 * T1, T))); orb.position.copy(o); orbL.position.copy(o); orbL.intensity = g ? 7 : 40; halo.position.copy(o);
      key1.intensity = g ? 300 : 700; key1.position.set(g ? -5 : -4, 8, g ? 8 : 10); rim.intensity = g ? 420 : 500; scene.environment = g ? envG : envT; scene.environmentIntensity = g ? .8 : .8;
    },
    camera(T) {
      if (T < T1) { const o = op(T); const f = T / T1; return { pos: V3(key([[-.1, -4.3], [.55, -1.7], [T1, 0]], T), key([[-.1, -.75], [.6, .55], [T1, .1]], T), key([[-.1, 2.1], [.6, 3.0], [T1, 8.6]], T)), tar: V3(key([[-.1, -3.0], [.55, -.7], [T1, 0]], T), key([[-.1, .25], [T1, 0]], T), 0), fov: 40, roll: lerp(-.30, 0, ss(0, T1, T)), focus: key([[-.1, 2.1], [.6, 2.9], [T1, 8.6]], T), aper: lerp(.030, .012, f), near: .1, far: 60, lim: .8 }; }
      const u = T - T1, z = key([[0, 9.6], [.55, 8.0], [1.05, 5.2], [BAR + .02, 1.1]], u), x = key([[0, 0], [.75, 0], [1.1, -.9], [BAR, -2.28]], u); return { pos: V3(x, lerp(.55, .02, ss(0, 1.2, u)), z), tar: V3(lerp(0, -2.32, ss(.55, 1.2, u)), 0, -2), fov: lerp(42, 66, ss(.6, BAR, u)), roll: ss(.5, BAR, u) * .9, focus: z, aper: .008, near: .1, far: 60, lim: .8 };
    }
  };
}
