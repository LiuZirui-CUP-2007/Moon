// Two upright columns on the right, read the way a scroll is.  The right one is the name of the university in its own calligraphy; it is there from the
// first world to the last.  Beside it, one line for each world: the part of the university's spirit that this picture stands for.
// All of it lives in screen space, so it stays put while the worlds move and while a paused one is turned around.
import * as THREE from 'three';
import S from '../assets/seal.json';
import cap from '../assets/captions.json';
import glyphs from '../assets/captions-glyphs.json';
import { ss } from './timeline.js';
import { mergeGeometries } from './lib.js';
import { toShapes } from './plant.js';
export function buildCaptions() {
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1), root = new THREE.Group(); scene.add(root);
  const pre = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const flat = (list, seg = 1) => { const g = new THREE.ShapeGeometry(toShapes(list), seg), h = g.index ? g.toNonIndexed() : g; h.deleteAttribute('uv'); h.deleteAttribute('normal'); return h; }, geo = {}, G = c => geo[c] ??= flat(glyphs[c]);
  // o = when a stroke's turn comes, 0..1: the columns appear from the top down
  const ink = (U, col) => new THREE.ShaderMaterial({ ...pre, side: THREE.DoubleSide, uniforms: U, vertexShader: `attribute float o;varying float k;uniform float p;void main(){k=smoothstep(0.,.42,p-o*.58);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `varying float k;uniform float a;void main(){float q=k*a;gl_FragColor=vec4(${col}*q,q);}` });
  const put = (L, g, s, x, y, o) => { g = g.clone(); g.scale(s, s, 1); g.translate(x, y, 0); g.setAttribute('o', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(o), 1)); L.push(g); }, mesh = (L, m) => { const q = new THREE.Mesh(mergeGeometries(L), m); q.frustumCulled = false; q.renderOrder = 1; root.add(q); return q; };
  const BIG = .134, H = BIG * 4.72, U = { p: { value: 0 }, a: { value: 0 } }, N = { p: { value: 0 }, a: { value: 0 }, g: { value: 0 } };
  const dusk = V => new THREE.ShaderMaterial({ ...pre, uniforms: V, vertexShader: `varying vec2 v;void main(){v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `varying vec2 v;uniform float a,p,g;void main(){float r=dot(v,v);gl_FragColor=vec4(0.,0.,0.,g*a*smoothstep(0.,.5,p)*exp(-r*2.6)*smoothstep(1.,.6,r));}` }), shade = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), dusk(N)); root.add(shade); // a breath of shade, so the words read over snow and bright water alike
  // brush characters hang from the middle of their ink, not of their outline: a long stroke thrown out to one side must not push the rest off the line
  const heart = g => { const p = g.attributes.position; let A = 0, M = 0; for (let i = 0; i < p.count; i += 3) { const [a, b, c] = [i, i + 1, i + 2].map(j => [p.getX(j), p.getY(j)]), s = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])); A += s; M += s * (a[0] + b[0] + c[0]) / 3; } return M / A; };
  // the name, and the fine stroke that divides it from the line beside it
  { const L = [], X = .154, chars = S.word.chars.map(c => { const g = flat(c), b = (g.computeBoundingBox(), g.boundingBox); g.translate(-heart(g), -(b.min.y + b.max.y) / 2, 0); return { g, h: b.max.y - b.min.y }; }), sum = chars.reduce((a, c) => a + c.h, 0), gap = .16 * sum / 5, s = H / (sum + gap * 5); let y = H / 2;
    chars.forEach((c, i) => { put(L, c.g, s, X, y - c.h * s / 2, i / 6); y -= (c.h + gap) * s; });
    const n = 40, x = .0775, w = .0009; for (let i = 0; i < n; i++) { const q = new THREE.PlaneGeometry(2 * w, H / n).toNonIndexed(); q.deleteAttribute('uv'); q.deleteAttribute('normal'); put(L, q, 1, x, H / 2 - (i + .5) * H / n, i / n); }
    mesh(L, ink(N, 'vec3(1.,.80,.50)*1.18')); }
  const sets = cap.list.map(([from, to, spirit, dim = .70]) => { const L = [], big = spirit.length > 6 ? .100 : BIG, lead = big * 1.24, top = lead * (spirit.length - 1) / 2; [...spirit].forEach((c, i) => put(L, G(c), big, 0, top - i * lead, i / spirit.length)); return { from, to, dim, m: mesh(L, ink(U, 'vec3(1.,.90,.74)*1.12')) }; });
  // a line set across under the picture: where on earth the thing in it has its original
  const place = (cap.place ?? []).map(([from, to, text, size, y]) => { const V = { p: { value: 0 }, a: { value: 0 }, g: { value: .55 } }, g = G(text).clone(), p = g.attributes.position, b = (g.computeBoundingBox(), g.boundingBox), o = new Float32Array(p.count); for (let i = 0; i < p.count; i += 3) o.fill((p.getX(i) - b.min.x) / (b.max.x - b.min.x), i, i + 3); g.setAttribute('o', new THREE.BufferAttribute(o, 1)); g.scale(size, size, 1);
    const m = new THREE.Mesh(g, ink(V, 'vec3(1.,.93,.80)*1.12')); m.position.y = y; m.frustumCulled = false; m.renderOrder = 1; scene.add(m);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), dusk(V)); s.position.y = y; s.scale.set((b.max.x - b.min.x) * .72, size * 2.6, 1); scene.add(s); return { from, to, V, m, s }; });
  const T0 = sets[0].from, T1 = sets.at(-1).to;
  return { scene, camera, scale: 1, at: new THREE.Vector2(), update(t, aspect) {
    if (t <= T0 || t >= T1) return false; let on = null, g = .62; for (const s of sets) { s.m.visible = t > s.from && t < s.to; if (s.m.visible) on = s; g += (s.dim - .62) * ss(s.from - .3, s.from + .1, t) * (1 - ss(s.to - .1, s.to + .3, t)); }
    const k = this.scale; camera.left = -aspect; camera.right = aspect; camera.updateProjectionMatrix(); root.position.x = Math.min(aspect - .345 * k, 1.47); root.scale.set(k, k, 1); shade.position.x = .07; shade.scale.set(.46, t < sets[0].to + .3 ? 1.08 : .76, 1);
    N.p.value = (t - T0) / .8; N.a.value = 1 - ss(T1 - .22, T1, t); N.g.value = g; this.at.set(.5 + (root.position.x + .06 * k) / (2 * aspect), N.a.value * ss(0, .6, N.p.value)); for (const q of place) { q.m.visible = q.s.visible = t > q.from && t < q.to; q.V.p.value = (t - q.from) / .9; q.V.a.value = 1 - ss(q.to - .22, q.to, t); } if (on) { U.p.value = (t - on.from) / .52; U.a.value = 1 - ss(on.to - .22, on.to, t); } return true;
  } };
}
