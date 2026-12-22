import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
export { mergeGeometries, toCreasedNormals };
export const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const M4 = () => new THREE.Matrix4();
export function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// soft-box studio -> prefiltered environment. boxes: [x,y,z, w,h, r,g,b]
export function studio(E, boxes, amb = [.004, .006, .01], blur = .02) {
  const s = new THREE.Scene(); s.background = new THREE.Color(...amb);
  for (const [x, y, z, w, h, r, g, b] of boxes) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); }
  const p = new THREE.PMREMGenerator(E.r); const t = p.fromScene(s, blur, .1, 100).texture; p.dispose(); return t;
}
export function canvasTex(w, h, draw, o = {}) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); Object.assign(t, { anisotropy: 8, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }, o); return t; }
export function dataTex(w, h, f, o = {}) { const d = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = f((x + .5) / w, (y + .5) / h, x, y); for (let k = 0; k < 4; k++) d[(y * w + x) * 4 + k] = Math.max(0, Math.min(255, (c[k] ?? 1) * 255)); } const t = new THREE.DataTexture(d, w, h); Object.assign(t, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }, o); t.needsUpdate = true; return t; }
export const basic = (r, g, b, o = {}) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), toneMapped: false, ...o });
// a camera-facing HDR glow, drawn as one point
export function glow(size, col, soft = 1) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { s: { value: size }, c: { value: new THREE.Vector3(...col) }, h: { value: 1080 }, k: { value: 1 } },
    vertexShader: `uniform float s,h;void main(){vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=min(1000.,s*h*projectionMatrix[1][1]*.5/-v.z);}`,
    fragmentShader: `uniform vec3 c;uniform float k;void main(){float r=length(gl_PointCoord-.5)*2.;float f=max(0.,1.-r);gl_FragColor=vec4(c*k*(f*f*f*.25+.02*f/(r*r+.012)*${soft.toFixed(2)}),1.);}` });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.onBeforeRender = r => { const t = r.getRenderTarget(); m.uniforms.h.value = t ? t.height : 1080; }; return p;
}
// extrusion with mirror-flat caps and smooth bevels (bevel normals never bleed into the faces)
export function extrude(sh, o, crease = .7) {
  const g = new THREE.ExtrudeGeometry(sh, o), src = g.index ? g.toNonIndexed() : g, P = src.attributes.position.array, U = src.attributes.uv.array, out = [[[], []], [[], []]];
  for (const q of g.groups) { const k = q.materialIndex, a = q.start, b = q.start + q.count; out[k][0].push(P.subarray(a * 3, b * 3)); out[k][1].push(U.subarray(a * 2, b * 2)); }
  const cat = L => { const n = L.reduce((s, a) => s + a.length, 0), r = new Float32Array(n); let i = 0; for (const a of L) { r.set(a, i); i += a.length; } return r; };
  const mk = k => { const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.BufferAttribute(cat(out[k][0]), 3)); r.setAttribute('uv', new THREE.BufferAttribute(cat(out[k][1]), 2)); return r; };
  const cap = mk(0); cap.computeVertexNormals(); const side = toCreasedNormals(mk(1), crease); return mergeGeometries([cap, side]);
}
// straight extrusion split into [caps, walls]; caps carry planar uv for baked bevel normals
export function slab(sh, depth, su = 1, sv = 1) {
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false }), src = g.index ? g.toNonIndexed() : g, P = src.attributes.position.array, parts = [[], []];
  for (const q of g.groups) parts[q.materialIndex].push(P.slice(q.start * 3, (q.start + q.count) * 3));
  return parts.map((L, k) => { const r = new THREE.BufferGeometry(), p = new Float32Array(L.reduce((s, a) => s + a.length, 0)); let i = 0; for (const a of L) { p.set(a, i); i += a.length; } const uv = new Float32Array(p.length / 3 * 2); for (let j = 0; j < uv.length / 2; j++) { uv[j * 2] = p[j * 3] / su * .5 + .5; uv[j * 2 + 1] = p[j * 3 + 1] / sv * .5 + .5; }
    r.setAttribute('position', new THREE.BufferAttribute(p, 3)); r.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); if (k) return toCreasedNormals(r, .7); r.computeVertexNormals(); return r; });
}
export function lathe(pts, seg = 128, crease = .6) { const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg).toNonIndexed(); g.deleteAttribute('normal'); return toCreasedNormals(g, crease); }
