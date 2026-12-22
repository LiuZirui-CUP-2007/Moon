// Beside every world, on the right: what it is (small) and what it stands for (large).  Set upright, right to left, the way a scroll is read.
// It lives in screen space, so it stays put while the worlds move and while a paused one is turned around.
import * as THREE from 'three';
import cap from '../assets/captions.json';
import glyphs from '../assets/captions-glyphs.json';
import { ss } from './timeline.js';
import { mergeGeometries } from './lib.js';
import { toShapes } from './plant.js';
export function buildCaptions() {
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1), root = new THREE.Group(); scene.add(root);
  const pre = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const U = { p: { value: 0 }, a: { value: 0 }, g: { value: 0 } }, geo = {}, G = c => geo[c] ??= (() => { const g = new THREE.ShapeGeometry(toShapes(glyphs[c]), 1), h = g.index ? g.toNonIndexed() : g; h.deleteAttribute('uv'); h.deleteAttribute('normal'); return h; })();
  const vs = `attribute float o;varying float k;uniform float p;void main(){k=smoothstep(0.,.42,p-o*.58);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, ink = new THREE.ShaderMaterial({ ...pre, side: THREE.DoubleSide, uniforms: U, vertexShader: vs, fragmentShader: `varying float k;uniform float a;void main(){float q=k*a;gl_FragColor=vec4(vec3(1.,.88,.69)*1.12*q,q);}` });
  // a breath of shade behind the words, so they read over snow and bright water alike
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...pre, uniforms: U, vertexShader: `varying vec2 v;void main(){v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `varying vec2 v;uniform float a,p,g;void main(){float r=dot(v,v);gl_FragColor=vec4(0.,0.,0.,g*a*smoothstep(0.,.5,p)*exp(-r*2.6)*smoothstep(1.,.6,r));}` })); root.add(shade);
  const sets = cap.list.map(([from, to, what, spirit, dim = .72]) => {
    const L = [], big = spirit.length > 6 ? .100 : .134, lead = big * 1.24, small = .064, gap = small * 1.30, H = lead * (spirit.length - 1), top = H / 2, X = big * .5 + .066;
    const put = (c, x, y, s, o) => { const g = G(c).clone(); g.scale(s, s, 1); g.translate(x, y, 0); g.setAttribute('o', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(o), 1)); L.push(g); };
    [...spirit].forEach((c, i) => put(c, 0, top - i * lead, big, i / spirit.length)); [...what].forEach((c, i) => put(c, X, top + (big - small) * .5 - i * gap, small, i / what.length));
    // one fine stroke between the two columns
    const n = 40, y0 = top + big * .46, y1 = Math.min(-top - big * .46, y0 - gap * what.length), x = big * .5 + .022, w = .0009, P = [], O = []; for (let i = 0; i < n; i++) { const a = y0 + (y1 - y0) * i / n, b = y0 + (y1 - y0) * (i + 1) / n; P.push(x - w, a, 0, x + w, a, 0, x - w, b, 0, x + w, a, 0, x + w, b, 0, x - w, b, 0); for (let j = 0; j < 6; j++) O.push(i / n); }
    const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); s.setAttribute('o', new THREE.Float32BufferAttribute(O, 1)); L.push(s);
    const m = new THREE.Mesh(mergeGeometries(L), ink); m.frustumCulled = false; m.renderOrder = 1; root.add(m); return { from, to, dim, m, H: Math.max(H + big, y0 - y1) };
  });
  return { scene, camera, scale: 1, update(t, aspect) {
    let on = null; for (const s of sets) { s.m.visible = t > s.from && t < s.to; if (s.m.visible) on = s; } if (!on) return false;
    const k = this.scale; camera.left = -aspect; camera.right = aspect; camera.updateProjectionMatrix(); root.position.x = Math.min(aspect - .345 * k, 1.47); root.scale.set(k, k, 1); shade.position.x = .05; shade.scale.set(.46, on.H * .5 + .42, 1);
    U.g.value = on.dim; U.p.value = (t - on.from) / .52; U.a.value = 1 - ss(on.to - .22, on.to, t); return true;
  } };
}
