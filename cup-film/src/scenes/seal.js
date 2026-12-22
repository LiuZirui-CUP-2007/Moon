import * as THREE from 'three';
import { BAR, BEAT, bar, key, CUT, rise, ss, sss, lerp, clamp, outExp } from '../timeline.js';
import { V3, rng, studio, basic, glow, lathe, canvasTex, mergeGeometries, toCreasedNormals, slab } from '../lib.js';
import { toShapes } from '../plant.js';
import { sparks } from '../sparks.js';
import { rig } from '../path.js';
import { tex } from '../assets.js';
import tagline from '../../assets/tagline.json'; import bevel from '../../assets/bevel.jpg'; import bevelw from '../../assets/bevelw.jpg';
const TAU = Math.PI * 2, LK = CUT.lock - CUT.seal, W1 = LK + 3.1; // the move to the lock-up, and the moment all the lettering is there
export const HH = 2.78, OX = 3.03, WX = 4.23, WY = .31, WS = 5.67 / 2;
export async function sealScene(E, A) {
  const mip = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 16 }, [nB, nW] = await Promise.all([tex(bevel, mip), tex(bevelw, mip)]);
  const scene = new THREE.Scene(), S = A.seal;
  scene.environment = studio(E, [[0, 9, 3, 13, 2.0, 11, 9.6, 8], [-10, 2, 3, 1.4, 9, 13, 8.6, 4.2], [10, 1, 4, .8, 11, 4, 6.4, 10], [0, -9, 4, 9, 1.2, 3, 1.5, .6], [-3.5, 5, 9, 3.2, .9, 4.4, 3.9, 3.2], [5, -3.5, 9, 4, .45, 3.0, 2.0, 1.0], [0, 3.2, 12, 16, 3.6, 1.9, 1.55, 1.05], [0, -.6, 12, 16, 2.6, .55, .40, .24], [-5.5, 0, 11, 1.0, 9, 4.2, 3.4, 2.3], [0, -4, 11, 16, 3, .20, .13, .08]], [.010, .010, .013], .015);
  const gold = new THREE.MeshPhysicalMaterial({ color: 0xf0ab48, metalness: 1, roughness: .20, clearcoat: .6, clearcoatRoughness: .08 });
  const seal = new THREE.Group(); scene.add(seal);
  const mesh = (g, m, z = 0, p = seal) => { const o = new THREE.Mesh(g, m); o.position.z = z; o.castShadow = o.receiveShadow = true; p.add(o); return o; };
  const goldN = gold.clone(); goldN.normalMap = nB; goldN.normalScale.set(1, 1);
  const relief = (sh, d, z = 0) => { const [c, w] = slab(sh, d); mesh(c, goldN, z); mesh(w, gold, z); };
  relief(toShapes(S.emblem), .105); relief(toShapes([...S.en, ...S.cn].flatMap(l => l.s)), .032); relief(toShapes(S.year), .03);
  const ring = (ro, ri, h) => { const p = [[ri, -.02]], c = (ro + ri) / 2, w = (ro - ri) / 2; for (let i = 0; i <= 14; i++) { const a = Math.PI * (1 - i / 14), n = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** .55, m = Math.sin(a) ** .55; p.push([c + n * w, h * .25 + m * h * .75]); } p.push([ro, -.02]); const g = lathe(p, 360, .8); g.rotateX(Math.PI / 2); return g; };
  mesh(ring(...S.rings[0], .075), gold); mesh(ring(...S.rings[1], .05), gold);
  // reeded edge and back
  { const n = 300, p = []; const sh = new THREE.Shape(); for (let i = 0; i < n * 4; i++) { const a = i / (n * 4) * TAU, r = .999 - ((i & 3) < 2 ? .008 : 0); i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); } mesh(toCreasedNormals(new THREE.ExtrudeGeometry(sh, { depth: .11, bevelEnabled: true, bevelSize: .005, bevelThickness: .01, bevelSegments: 2 }), .4), gold, -.13); }
  // crimson lacquer with engraved guilloche
  const gui = canvasTex(2048, 2048, (g, w) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, w); g.translate(w / 2, w / 2); g.lineWidth = 2.2; for (let k = 0; k < 54; k++) { g.strokeStyle = k % 2 ? 'rgba(255,255,255,.55)' : 'rgba(0,0,0,.55)'; g.beginPath(); for (let i = 0; i <= 1440; i++) { const a = i / 1440 * TAU, r = w * .5 * (.16 + k * .0112 + .030 * Math.sin(a * 24 + k * .42) * Math.sin(k * .16 + .4)); i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); } g.lineWidth = 1.6; for (let i = 0; i < 720; i++) { const a = i / 720 * TAU; g.strokeStyle = i % 2 ? 'rgba(255,255,255,.35)' : 'rgba(0,0,0,.35)'; g.beginPath(); g.moveTo(Math.cos(a) * w * .372, Math.sin(a) * w * .372); g.lineTo(Math.cos(a + .02) * w * .482, Math.sin(a + .02) * w * .482); g.stroke(); } });
  const lac = new THREE.MeshPhysicalMaterial({ color: 0x8c0a0e, metalness: .35, roughness: .42, clearcoat: 1, clearcoatRoughness: .05, bumpMap: gui, bumpScale: .9 });
  const disc = new THREE.CircleGeometry(.985, 200); lac.envMap = scene.environment; lac.envMapRotation = scene.environmentRotation = new THREE.Euler(); mesh(disc, lac, 0);

  // ---- the lettering fades up out of the backdrop: it is mixed with the colour behind it, so solid metal needs no transparency
  const BACK = `vec3 back(vec2 p,float x){float r=length((p-vec2(x,.4))*vec2(.62,1.));return vec3(.075,.0068,.0070)*exp(-r*r*.040)+vec3(.0030,.0022,.0030);}`, prog = { uG: { value: -9 }, uBx: { value: 0 } }, shown = [0, 1, 2].map(() => ({ value: 0 }));
  const reveal = (m, i) => { m.customProgramCacheKey = () => 'fade'; m.onBeforeCompile = s => { Object.assign(s.uniforms, prog, { uK: shown[i] }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;varying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ=position.xy;vW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vQ;varying vec3 vW;uniform float uK,uG,uBx;${BACK}`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(1.,.72,.36)*1.5*exp(-pow((vQ.x+vQ.y*.45-uG)*8.,2.));')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\nvec3 vb=vW-cameraPosition;gl_FragColor.rgb=mix(back((cameraPosition+vb*((-4.-cameraPosition.z)/vb.z)).xy,uBx),gl_FragColor.rgb,uK);'); }; return m; };
  const wg = new THREE.Group(); wg.position.set(WX, WY, .0); wg.scale.setScalar(WS); scene.add(wg);
  // the lettering is seen dead-on, so it gets its own softbox wall behind the camera instead of the hero set's dark gaps
  const front = studio(E, [[0, 0, 12, 34, 24, 1.05, .84, .56], [0, 7, 10, 30, 3.2, 3.6, 3.1, 2.3], [-7, 1, 10, 2.4, 14, 3.4, 2.8, 1.9], [5.5, -1, 11, 1.1, 14, 2.6, 2.0, 1.2], [0, -8, 9, 30, 3, .12, .08, .05]], [.012, .010, .012], .02);
  const wGold = new THREE.MeshPhysicalMaterial({ color: 0xf6b858, metalness: 1, roughness: .22, clearcoat: .5, clearcoatRoughness: .1, envMap: front, envMapIntensity: 1.25, emissive: 0xff8a24, emissiveIntensity: .05 });
  const wN = wGold.clone(); wN.normalMap = nW; const [wc, ww] = slab(toShapes(S.word.chars.flat()), .03, 1, S.word.aspect);
  for (const o of [mesh(wc, reveal(wN, 0), 0, wg), mesh(ww, reveal(wGold.clone(), 0), 0, wg)]) o.castShadow = o.receiveShadow = false;
  for (const g of slab(toShapes(S.wordEn.flat()), .012)) { const o = mesh(g, reveal(wGold.clone(), 1), 0, wg); o.scale.setScalar(1.02); o.position.set(.0, -.305, 0); o.castShadow = o.receiveShadow = false; }
  // the line under the name
  for (const g of slab(toShapes(tagline.flat()), .010)) { const o = mesh(g, reveal(wGold.clone(), 2), 0, wg); o.position.set(0, -.432, 0); o.castShadow = o.receiveShadow = false; }
  const wMats = []; wg.traverse(o => { if (o.isMesh) { o.material.envMapRotation = new THREE.Euler(); wMats.push(o.material); } });
  // the hit: sparks thrown off the emblem, then slow gold dust
  const src = []; { const R = rng(8), em = S.emblem.flatMap(c => c), ro = [...S.en, ...S.cn].flatMap(l => l.s).flat(); for (let i = 0; i < 9000; i++) { if (R() < .3) { const a = R() * TAU; src.push(Math.cos(a) * .985, Math.sin(a) * .985); continue; } const L = R() < .65 ? em[Math.floor(R() * em.length)] : ro[Math.floor(R() * ro.length)], p = L[Math.floor(R() * L.length)]; src.push(p[0], p[1]); } }
  const boom = sparks(9000, `vec3 o=vec3(b.x,b.y,.06);vec3 d=normalize(vec3(o.xy*(.8+a.x)+vec2(a.y-.5,a.z-.5)*.9,.25+a.w*1.5));float v=1.2+7.5*a.x*a.x;float k=2.6+b.z*2.;float u=max(t,0.);vec3 p=o+d*v*(1.-exp(-k*u))/k+vec3(sin(u*2.+a.y*40.),cos(u*1.7+a.z*40.),0.)*.05*u+vec3(0.,-.10*u*u*(.3+a.z),0.);float life=.7+b.w*2.3;col=mix(vec3(1.,.72,.42),vec3(1.,.38,.08),clamp(u*1.4,0.,1.))*(26.*exp(-u*3.2)+1.6*(.5+.5*sin(u*(20.+a.y*30.)+a.z*30.)));col*=smoothstep(0.,.15,t);size=.35+a.w*.8;return vec4(p,smoothstep(life,life*.3,u)*step(.0001,t));`, { width: .0052, streak: .026, seed: 8 });
  { const b = boom.geometry.attributes.b.array; for (let i = 0; i < 9000; i++) { b[i * 4] = src[i * 2]; b[i * 4 + 1] = src[i * 2 + 1]; } } scene.add(boom);
  const float_ = sparks(420, `vec3 p=vec3(a.x*14.-4.5,a.y*7.-3.5+sin(t*.4+a.z*20.)*.2,a.z*3.4-1.8);p.y+=mod(t*(.05+.1*a.w)+a.w*7.,1.)*.5;p.x+=sin(t*.3+a.w*30.)*.2;col=vec3(1.,.55,.20)*(.25+1.1*b.x*b.x)*(.6+.4*sin(t*(1.+b.y*3.)+b.z*20.));size=.4+b.y*.9;return vec4(p,1.);`, { width: .010, streak: .01, seed: 21, maxLen: .1 }); scene.add(float_);
  // shock ring + backdrop
  const shock = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } }, vertexShader: `varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `varying vec2 p;uniform float t;void main(){float r=length(p),R=1.+6.5*(1.-exp(-t*2.6));float w=.05+.5*t;float f=exp(-pow((r-R)/w,2.))*step(.99,r)*smoothstep(0.,.16,t);gl_FragColor=vec4(vec3(1.,.50,.18)*f*2.2*exp(-t*3.2),1.);}` })); shock.position.z = -.14; scene.add(shock);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.ShaderMaterial({ depthWrite: false, uniforms: { x: prog.uBx }, vertexShader: `varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `varying vec2 p;uniform float x;${BACK}void main(){gl_FragColor=vec4(back(p,x),1.);}` })); back.position.z = -4; scene.add(back);
  // lights
  const kl = new THREE.DirectionalLight(0xffe2ba, 2.6); kl.position.set(-2.6, 3.4, 4.2); kl.castShadow = true; kl.shadow.mapSize.set(2048, 2048); Object.assign(kl.shadow.camera, { left: -1.2, right: 1.2, top: 1.2, bottom: -1.2, near: 1, far: 12 }); kl.shadow.bias = -.0006; kl.shadow.radius = 3; scene.add(kl);
  const heat = new THREE.PointLight(0xff7a26, 0, 8, 1.6); heat.position.set(0, 0, 1.2); scene.add(heat);
  const D0 = 1 / .885 / Math.tan(20 * Math.PI / 180); // matches the city's final framing
  return {
    name: 'seal', scene, ao: .55, bg: 0x030203,
    update(T, t) {
      seal.scale.z = rise(CUT.seal + T);
      const wait = .05 + .95 * ss(-.17, .02, T); T = Math.max(T, 0); // it cools into view over the city, and only lights up on the hit
      for (const s of [boom, float_]) s.material.uniforms.t.value = T; boom.visible = T < 3.4;
      shock.material.uniforms.t.value = T; shock.visible = T > 0 && T < 1.6; heat.intensity = 70 * wait * Math.exp(-T * 3.2); for (const m of [gold, goldN]) { m.emissive.setRGB(1, .42, .10); m.emissiveIntensity = 2.6 * wait * Math.exp(-T * 4.2); }
      shown[0].value = ss(LK, LK + 2.3, T) ** 2; shown[1].value = ss(LK + .6, LK + 2.7, T) ** 2; shown[2].value = ss(LK + 1.0, W1, T) ** 2; wg.visible = T > LK; // squared, because the eye reads light on a curve
      const sweep = key([[0, -.9], [LK * .5, .25], [LK, .55], [LK + 1.2, .10], [W1 + .1, -.42], [W1 + 1.7, .62], [W1 + 3.5, .74]], T); const idle = .30 * Math.sin((T - W1 - 3.5) * .55) * ss(W1 + 3.5, W1 + 6, T); scene.environmentRotation.set(sweep * .35, sweep + idle, 0);
      const lk = ss(LK - .3, LK + .8, T); lac.envMapIntensity = lerp(1, .42, lk); lac.emissive.setRGB(.20, .006, .010); lac.emissiveIntensity = .55 * lk; prog.uG.value = lerp(-1.6, 1.7, clamp((T - W1 - .45) / 1.25)); scene.environmentIntensity = lerp(1, 1.45, lk) + .22 * ss(LK * .45, LK * .8, T) * (1 - lk); for (const m of [gold, goldN]) m.emissiveIntensity += .075 * lk + .03 * ss(.8, 1.6, T) * (1 - lk); for (const m of wMats) m.envMapRotation.set(0, sweep * .8 + idle, 0); prog.uBx.value = lerp(0, OX, ss(LK - .4, LK + .7, T));
    },
    camera(T) {
      if (T <= 0) { const c = rig(CUT.seal + T); return Object.assign(c, { near: Math.max(c.near, .05), far: 60, focus: c.dist, lim: .6 }); } // until the hit it is still the film's one camera
      const sh = Math.exp(-T * 6) * .014 * ss(0, .06, T), shx = Math.sin(T * 71) * sh, shy = Math.sin(T * 93 + 1) * sh;
      const yaw = key([[0, 0], [.35, .10], [LK * .46, .60], [LK * .78, .30], [LK + .45, 0]], T), pit = key([[0, 0], [.35, -.10], [LK * .46, -.46], [LK * .78, -.15], [LK + .45, 0]], T), d = key([[0, D0], [.16, D0 * .90], [LK * .46, 2.55], [LK * .80, 3.2], [LK + .75, HH / Math.tan(15 * Math.PI / 180)]], T) * (1 - .035 * ss(LK + .7, W1 + 4, T));
      const mv = sss(LK - .55, LK + .75, T), tx = lerp(0, OX, mv) + shx, ty = shy; const fov = lerp(40, 30, ss(.2, LK + .5, T));
      const dir = V3(Math.sin(yaw) * Math.cos(pit), Math.sin(pit), Math.cos(yaw) * Math.cos(pit));
      return { pos: V3(tx, ty, 0).addScaledVector(dir, d), tar: V3(tx, ty, 0), fov, roll: key([[0, 0], [LK * .46, .14], [LK, 0]], T), focus: d - .1, aper: .030 * ss(.3, .9, T) * (1 - ss(LK * .7, LK + .3, T)), near: .1, far: 60, lim: .6 };
    }
  };
}
