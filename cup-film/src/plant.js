// Refinery parts shared by the chimney shot and the city: geometry, lit-window materials, lamp sprites.
import * as THREE from 'three';
import { mergeGeometries } from './lib.js';
const TAU = Math.PI * 2;
export function toShapes(list) { return list.map(cs => { const s = new THREE.Shape(cs[0].map(p => new THREE.Vector2(p[0], p[1]))); for (const h of cs.slice(1)) s.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], p[1])))); return s; }); }
export const ringShape = ([a, b]) => { const s = new THREE.Shape(); s.absarc(0, 0, a, 0, TAU, false); const h = new THREE.Path(); h.absarc(0, 0, b, 0, TAU, true); s.holes.push(h); return s; };
export const ONF = `uniform float uS,uS2,uKill,uFar;float onf(float s){float d=s<1.5?uS-s:uS2-(s-2.);float w=s<1.5?.012:.03;return smoothstep(0.,w,d)*(1.+2.6*exp(-max(d,0.)*(s<1.5?34.:16.)))*uKill;}`;
export function plantGeos() {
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
  return { tower, tank, sphere, frame, rack, stack, bld };
}
export function plantMats(U) {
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
  return { mat, steel, white, conc, rust, glass };
}
export function instance(scene, sets, y0 = 0) {
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), out = [];
  for (const k in sets) { const [g, m, L] = sets[k]; if (!L.length) continue; const gg = g.clone(), I = new THREE.InstancedMesh(gg, m, L.length), is = new Float32Array(L.length * 2); L.forEach(([x, z, ry, sx, sy, sz, s, sd], i) => { I.setMatrixAt(i, m4.compose(new THREE.Vector3(x, y0, z), q4.setFromAxisAngle(Y, ry), new THREE.Vector3(sx, sy, sz))); is[i * 2] = s; is[i * 2 + 1] = sd; }); gg.setAttribute('iS', new THREE.InstancedBufferAttribute(is, 2)); I.frustumCulled = false; scene.add(I); out.push(I); }
  return out;
}
export function lampField(lamps, U, y0 = 0) {
  const n = lamps.length / 8, g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), c = new Float32Array(n * 4), s = new Float32Array(n); for (let i = 0; i < n; i++) { p.set([lamps[i * 8], lamps[i * 8 + 1] + y0, lamps[i * 8 + 2]], i * 3); c.set([lamps[i * 8 + 3], lamps[i * 8 + 4], lamps[i * 8 + 5], lamps[i * 8 + 6]], i * 4); s[i] = lamps[i * 8 + 7]; } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('c', new THREE.BufferAttribute(c, 4)); g.setAttribute('s', new THREE.BufferAttribute(s, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U, h: { value: 1080 } }, vertexShader: `attribute vec4 c;attribute float s;uniform float h,uTm,uPul;varying vec3 k;${ONF}
      void main(){vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;float on=onf(s);if(on<.002){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;return;}float z=-v.z;float px=c.w*2.0*h*projectionMatrix[1][1]*.5/z;float mn=h/1080.*mix(1.7,2.5+1.1*uPul,uFar);float P=max(px,mn);float e=min(1.,px*px/(mn*mn));float tw=.86+.14*sin(uTm*9.+position.x*7.3+position.z*3.1);gl_PointSize=min(P,64.);float far=smoothstep(60.,260.,z);k=c.rgb*on*tw*6.5*max(e,mix(.0,.62,far))*(1.+1.1*uPul)*mix(vec3(1.),vec3(1.25,.92,.55),uFar);}`,
      fragmentShader: `varying vec3 k;void main(){float r=length(gl_PointCoord-.5)*2.;float f=max(0.,1.-r);gl_FragColor=vec4(k*(f*f*1.1+.7*smoothstep(.45,.1,r)),1.);}` });
    const L = new THREE.Points(g, m); L.frustumCulled = false; L.onBeforeRender = r => { const t = r.getRenderTarget(); m.uniforms.h.value = t ? t.height : 1080; }; return L;
}
