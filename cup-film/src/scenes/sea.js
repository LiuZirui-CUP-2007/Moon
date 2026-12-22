import * as THREE from 'three';
import { CUT, clamp, soft, beatNo, lerp, ss } from '../timeline.js';
import { STROKES, framed, pointAt, progress } from '../path.js';
import { V3, glow, rng, mergeGeometries } from '../lib.js';
import { breaker } from './breaker.js';
// The open ocean in a storm.  A jack-up platform stands in it on two lattice legs; the part of them above the deck is exactly the emblem's
// two upper strokes.  1 seal unit = 200 m, the lens hangs 30 m above the water and the waves are allowed to be bigger than that.
const SEA = -.300, DECK = .262, D0 = CUT.storm, HIT = STROKES.hookU[1] + .03; // the wave lands as the second hook is finished
// one sky for the marched ocean and for everything that mirrors it
const SKY = /* glsl */`vec3 sky(vec3 d){float h=max(d.y,0.);vec2 g=d.xz/(h+.16);vec2 w=vec2(uTime*.130,uTime*.045);float a=fbm5(vec3(g*.62+w,uTime*.06)),b=fbm3(vec3(g*1.7+w*2.+a*1.5,4.)),c=fbm5(vec3(g*vec2(2.6,3.2)+w*3.+b*1.2,8.));
  float body=smoothstep(.22,.80,a*.55+b*.33+c*.22);
  vec3 col=mix(vec3(.046,.060,.078),vec3(.0065,.0095,.0150),body);col=mix(col,vec3(.110,.128,.140)*(.75+.5*b),exp(-h*9.)*.85);
  // a break in the cloud behind the platform
  vec2 q=d.xy/max(-d.z,.12);float gap=smoothstep(.05,-.25,d.z)*exp(-pow((q.x-.05)*2.6,2.)-pow((q.y-.115)*7.,2.));col+=vec3(.30,.34,.36)*gap*(.25+.95*smoothstep(.62,.30,c*.6+b*.4))*.62;
  // lightning lights the cloud from inside
  vec2 l=q-uBolt;float r=length(l*vec2(.8,1.15));col+=uFl*(exp(-r*5.2)*1.25+exp(-r*1.7)*.22)*(.22+1.35*pow(sat(1.-body*.85+.25*(c-.5)),2.));return col;}
`;
const frag = /* glsl */`
uniform vec3 uFl;uniform vec2 uBolt;uniform float uP,uHy,uWv;uniform vec2 uHx;
const float SEA=${SEA.toFixed(3)};
float n2(vec2 p){return noise(vec3(p,.5));}
// a storm sea: sharp crests, broad troughs, a long swell carrying a shorter one
float oct(vec2 u,float ch){u+=noise(vec3(u,.5))*2.-1.;vec2 w=1.-abs(sin(u)),s=abs(cos(u));w=mix(w,s,w);return pow(1.-pow(w.x*w.y,.65),ch);}
float hs(vec2 p,int n){float t=uTime*1.35;float f=5.2,a=.066,ch=3.4,h=0.;vec2 q=p*vec2(.72,1.);q=mat2(.96,.28,-.28,.96)*q;
  h+=.050*sin(dot(p,vec2(1.1,3.6))-t*1.15+1.6*n2(p*.9))+.026*sin(dot(p,vec2(-2.6,4.9))-t*1.5+1.3);
  for(int i=0;i<n;i++){float d=oct((q+t*.085)*f,ch)+oct((q-t*.085)*f,ch);h+=d*a;q=mat2(1.6,1.2,-1.2,1.6)*q;f*=.95;a*=.235;ch=mix(ch,1.,.22);}
  // make room for the breaker, which brings its own water
  float m=uWv*exp(-pow(abs(p.x-.12)/1.18,6.))*smoothstep(.62,.20,p.y)*smoothstep(-6.4,-4.6,p.y);return mix(h-.075,-.16,m);}
${SKY}void main(){
  vec3 ro=uCam,rd=rayDir();vec3 col;float tHit=1e3;bool hit=false;
  float top=SEA+.175;float t=ro.y>top?(rd.y<0.?(top-ro.y)/rd.y:1e3):0.02;t=max(t,.02);float pt=t;
  if(rd.y<.06){for(int i=0;i<90;i++){vec3 p=ro+rd*t;float d=p.y-SEA-hs(p.xz,3);if(d<.0007*t){hit=true;break;}pt=t;t+=max(d*.62,.0012*t);if(t>60.||(rd.y>0.&&p.y>top))break;}}
  vec3 far=sky(normalize(vec3(rd.x,.015,rd.z)));
  if(hit){float a=pt,b=t;for(int i=0;i<4;i++){float m=.5*(a+b);vec3 p=ro+rd*m;if(p.y-SEA-hs(p.xz,3)<.0004*m)b=m;else a=m;}t=b;tHit=t;vec3 p=ro+rd*t;float e=max(.0010,t*.00085);int N=t<5.?6:4;
    float h=hs(p.xz,N);vec3 n=normalize(vec3(h-hs(p.xz+vec2(e,0.),N),e,h-hs(p.xz+vec2(0.,e),N)));float hb=p.y-SEA;
    float F=.02+.98*pow(1.-sat(dot(n,-rd)),5.);F=min(F,.62);vec3 r=reflect(rd,n);r.y=abs(r.y)+.02;
    vec3 back=normalize(vec3(uBolt.x*3.,.9,-3.));float cr=smoothstep(-.02,.11,hb);
    col=vec3(.0020,.0058,.0085)+vec3(.006,.050,.056)*cr*cr*(.25+.9*pow(sat(dot(rd,normalize(back-n*.6))),2.))*1.15;     // light through the thin crests
    col=mix(col,sky(normalize(r)),F);
    vec3 H=normalize(back-rd);col+=(vec3(.42,.47,.50)*.30+uFl*.75)*pow(sat(dot(n,H)),140.)*.85;col+=uFl*vec3(.02,.075,.085)*cr*.9;
    // spindrift: foam on the crests and streaks torn down the lee side
    vec2 q=p.xz;vec2 wq=q+.035*(vec2(n2(q*11.),n2(q*11.+7.))-.5);float w1=1.-abs(noise(vec3(wq*vec2(62.,96.),uTime*.35))*2.-1.),w2=1.-abs(noise(vec3(wq*vec2(148.,215.)+5.,uTime*.5))*2.-1.);float web=pow(w1,3.)*.62+pow(w2,3.)*.38;float lace=mix(fbm5(vec3(wq*vec2(34.,56.)+vec2(0.,uTime*.4),uTime*.12)),web+.16,.55*exp(-t*.55)),st=fbm3(vec3(q*vec2(74.,9.)+3.*n2(q*3.),2.));float sl=1.-n.y;
    float foam=smoothstep(.050,.125,hb+.09*(lace-.5))*smoothstep(.34,.66,lace+sl*.30)+.42*smoothstep(.56,.76,st)*smoothstep(-.03,.06,hb)*smoothstep(.38,.60,lace);
    foam*=exp(-t*.10);col=mix(col,(vec3(.150,.175,.190)*(.55+.6*n.y)+uFl*.75+vec3(1.,.55,.22)*uP*.03/(.05+dot(p-vec3(0.,.1,0.),p-vec3(0.,.1,0.))))*(.55+.65*lace),sat(foam)*.92);
    // the drawn light and the deck lamps on the water
    for(int i=0;i<2;i++){vec3 L=vec3(i<1?uHx.x:uHx.y,uHy,0.)-p;float d2=dot(L,L);vec3 hv=normalize(normalize(L)-rd);col+=vec3(1.,.52,.18)*uP*(pow(sat(dot(n,hv)),90.)*.85+.010)/(d2+.10);}
    vec3 Ld=vec3(0.,DK,.05)-p;vec3 hv=normalize(normalize(Ld)-rd);col+=vec3(1.,.72,.42)*pow(sat(dot(n,hv)),70.)*.55/(dot(Ld,Ld)+.12);
    col=mix(col,far*.92,1.-exp(-max(t-1.2,0.)*.085));}
  else col=sky(rd);
  // rain and flying spray, three sheets deep
  vec2 uv=(vUv*2.-1.)*vec2(uAspect,1.);float rn=0.;for(int i=0;i<3;i++){float f=float(i);vec2 q=uv*(1.6+f*1.5);q.x+=q.y*(.34+.05*f);vec2 g=vec2(q.x*(34.+9.*f),q.y*1.5+uTime*(9.-f*1.4)+h11(floor(q.x*(34.+9.*f))+f*51.)*9.);float id=h12(floor(g)+f*17.);vec2 fr=fract(g)-.5;rn+=step(.62,id)*smoothstep(.5,.0,abs(fr.x)*3.2)*smoothstep(.5,.1,abs(fr.y))*(.55-.14*f);}
  float mist=smoothstep(.12,-.05,rd.y+.02)*fbm3(vec3(rd.xy*vec2(5.,11.)+vec2(uTime*.7,0.),uTime*.4));
  col+=(far*.30+uFl*.12)*rn*.32+far*mist*.14;
  outColor=vec4(col,1.);if(hit)writeDepth(ro+rd*tHit);else gl_FragDepth=.99999;
}`.replaceAll('DK', DECK.toFixed(3));
const legMat = U => { const m = new THREE.MeshStandardMaterial({ color: 0x59636e, roughness: .5, metalness: .55 }); return lit(m, U, true); };
// everything on the platform is lit by the storm, its own lamps and the light that climbs the legs
function lit(m, U, leg = false) {
  m.customProgramCacheKey = () => 'sea' + leg; m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;uniform vec3 uFl;uniform float uP,uHy,uVeil;uniform vec2 uHx;').replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.060,.074,.084)+uFl*.10,uVeil);').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {vec3 a=diffuseColor.rgb+.02;vec3 N=normalize(vNormal);float rim=pow(1.-abs(N.z),2.);totalEmissiveRadiance+=a*uFl*(.05+1.5*rim);float x=vW.x<0.?uHx.x:uHx.y;vec2 d=vec2((vW.x-x)*1.2,vW.y-uHy);
      totalEmissiveRadiance+=a*vec3(1.,.54,.20)*uP*(.045/(dot(d,d)*3.+.012))${leg ? '+a*vec3(1.,.50,.17)*uP*.62*smoothstep(.004,-.004,vW.y-uHy)*smoothstep(.255,.30,vW.y)' : ''};}`); }; return m;
}
export function seaScene(E) {
  const scene = new THREE.Scene(), R = rng(31), U = { uFl: { value: V3(0, 0, 0) }, uP: { value: 0 }, uHy: { value: 0 }, uHx: { value: new THREE.Vector2() }, uVeil: { value: 0 }, uBolt: { value: new THREE.Vector2(.02, .22) }, uNoise: { value: E.noise }, uWv: { value: 1 } }, march = E.march(frag, U), rigG = new THREE.Group(); scene.add(rigG);
  const n = g => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q; }, Y = V3(0, 1, 0), q4 = new THREE.Quaternion(), parts = { leg: [], hull: [], dark: [], red: [], white: [], win: [] };
  const rod = (k, a, b, r, seg = 6) => { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r, r, d.length(), seg, 1); g.applyQuaternion(q4.setFromUnitVectors(Y, d.normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); parts[k].push(n(g)); };
  const box = (k, x0, y0, z0, x1, y1, z1) => { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); parts[k].push(n(g)); };
  const XL = STROKES.lleg[2][0][0], XR = STROKES.rleg[2][0][0], TOP = STROKES.lleg[2].at(-1)[1], w = .0135;
  // lattice legs, three chords each, from the sea bed to the tips
  for (const [x, z0] of [[XL, 0], [XR, 0], [.002, -.21]]) { const C = [V3(x - w, 0, z0 + w * .7), V3(x + w, 0, z0 + w * .7), V3(x, 0, z0 - w * 1.05)], Y0 = SEA - .16, bay = .0245; for (const c of C) rod('leg', c.clone().setY(Y0), c.clone().setY(TOP), .0023, 8);
    for (let i = 0, y = Y0; y < TOP - .004; i++, y += bay) for (let j = 0; j < 3; j++) { const a = C[j], b = C[(j + 1) % 3], y1 = Math.min(TOP, y + bay); rod('leg', a.clone().setY(y), b.clone().setY(y), .0010, 5); rod('leg', (i & 1 ? a : b).clone().setY(y), (i & 1 ? b : a).clone().setY(y1), .0010, 5); }
    box('dark', x - .027, DECK, z0 - .024, x + .027, DECK + .030, z0 + .024); box('dark', x - .022, DECK - .052, z0 - .02, x + .022, DECK - .040, z0 + .02); }
  // hull
  { const s = new THREE.Shape([[-.190, -.055], [-.152, .052], [.158, .052], [.196, -.055], [.060, -.262], [-.056, -.262]].map(p => new THREE.Vector2(...p))), g = new THREE.ExtrudeGeometry(s, { depth: .042, bevelEnabled: true, bevelSize: .002, bevelThickness: .002, bevelSegments: 1 }); g.rotateX(Math.PI / 2); g.scale(1, 1, 1); g.translate(0, DECK - .001, 0); for (let i = 0, P = g.attributes.position; i < P.count; i++) { } g.computeVertexNormals(); parts.hull.push(n(g)); }
  box('red', -.152, DECK - .0125, .0535, .158, DECK - .0085, .0548);
  // quarters with a helideck, cantilevered drill floor with its derrick between the legs, two cranes
  box('white', -.192, DECK, -.075, -.142, DECK + .046, .034); box('white', -.188, DECK + .046, -.06, -.146, DECK + .058, .02); for (let j = 0; j < 4; j++) for (let i = 0; i < 7; i++) if (R() < .82) box('win', -.1895 + i * .0067, DECK + .006 + j * .0104, .0340, -.1850 + i * .0067, DECK + .0110 + j * .0104, .0346);
  { const g = new THREE.CylinderGeometry(.034, .030, .003, 8); g.rotateY(Math.PI / 8); g.translate(-.212, DECK + .068, .012); parts.dark.push(n(g)); for (const d of [-.018, .018]) rod('dark', V3(-.185, DECK + .040, .012 + d), V3(-.224, DECK + .067, .012 + d), .0014); }
  box('dark', -.040, DECK, -.05, .046, DECK + .020, .048); box('hull', -.034, DECK + .020, -.045, .040, DECK + .030, .044); box('dark', .050, DECK, -.02, .088, DECK + .018, .046); box('dark', .142, DECK, -.05, .182, DECK + .024, .036);
  { const b = DECK + .030, t = DECK + .200, cx = .003, wb = .0155, wt = .0052, C = (i, y) => { const r = lerp(wb, wt, (y - b) / (t - b)); return V3(cx + (i === 0 || i === 3 ? -r : r), y, (i < 2 ? r : -r)); }; for (let i = 0; i < 4; i++) rod('white', C(i, b), C(i, t), .00125, 5); for (let k = 0; k < 9; k++) { const y0 = lerp(b, t, k / 9), y1 = lerp(b, t, (k + 1) / 9); for (let i = 0; i < 4; i++) { rod('white', C(i, y0), C((i + 1) % 4, y0), .00075, 4); rod('white', C(i, y0), C((i + 1) % 4, y1), .00062, 4); rod('white', C((i + 1) % 4, y0), C(i, y1), .00062, 4); } } box('dark', cx - .008, t, -.008, cx + .008, t + .008, .008); rod('white', V3(cx, b, 0), V3(cx, t, 0), .0011, 5); }
  for (const [x, a, l] of [[.176, .62, .135], [-.128, 2.30, .070]]) { rod('white', V3(x, DECK, .044), V3(x, DECK + .040, .044), .0048, 10); box('white', x - .0065, DECK + .038, .036, x + .0065, DECK + .050, .052); const e = V3(x + Math.cos(a) * l, DECK + .046 + Math.sin(a) * l, .044), p = V3(x, DECK + .046, .044), o = V3(-Math.sin(a), Math.cos(a), 0).multiplyScalar(.0030); rod('white', p.clone().add(o), e, .0008, 4); rod('white', p.clone().sub(o), e, .0008, 4); for (let i = 0; i < 12; i++) rod('white', p.clone().lerp(e, i / 12).add(o.clone().multiplyScalar((1 - i / 12) * (i & 1 ? 1 : -1))), p.clone().lerp(e, (i + 1) / 12).add(o.clone().multiplyScalar((1 - (i + 1) / 12) * (i & 1 ? -1 : 1))), .00055, 4); rod('dark', V3(x, DECK + .064, .044), e, .0004, 3); rod('dark', e, e.clone().setY(DECK + .02), .0004, 3); }
  for (let i = 0; i < 34; i++) { const x = -.185 + i * .011; rod('white', V3(x, DECK, .052), V3(x, DECK + .0062, .052), .0003, 3); } for (const y of [.0031, .0062]) rod('white', V3(-.150, DECK + y, .052), V3(.157, DECK + y, .052), .0003, 3);
  for (const x of [-.05, .03, .08]) rod('dark', V3(x, DECK - .04, -.05), V3(x, SEA - .1, -.05), .0022, 6);
  const mats = { leg: legMat(U), hull: lit(new THREE.MeshStandardMaterial({ color: 0x39434d, roughness: .55, metalness: .4 }), U), dark: lit(new THREE.MeshStandardMaterial({ color: 0x20262c, roughness: .6, metalness: .4 }), U), red: lit(new THREE.MeshStandardMaterial({ color: 0x8c1c14, roughness: .5 }), U), white: lit(new THREE.MeshStandardMaterial({ color: 0x8b949c, roughness: .55, metalness: .2 }), U), win: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 2.1, .95) }) };
  for (const k in parts) if (parts[k].length) rigG.add(new THREE.Mesh(mergeGeometries(parts[k]), mats[k]));
  // lamps
  const lamp = (x, y, z, s, c) => { const g = glow(s, c); g.position.set(x, y, z); lamps.push(g); rigG.add(g); return g; }, lamps = []; for (const [x, y, z] of [[-.165, .012, .056], [-.07, .012, .056], [.02, .036, .05], [.075, .024, .05], [.150, .028, .045], [.003, .10, .012], [-.02, .034, .05], [.176, .056, .05]]) lamp(x, DECK + y, z, .034, [2.6, 1.75, .95]); for (const [x, y] of [[.003, DECK + .214]]) lamp(x, y, .01, .030, [3.2, .16, .05]);
  const tips = [XL, XR].map(x => lamp(x, TOP + .004, .012, .05, [3.4, .18, .05])), pens = [0, 1].map(() => lamp(0, 0, .03, .20, [3.0, 1.55, .48]));
  scene.add(new THREE.HemisphereLight(0x9fb6c8, 0x0c1416, .55)); const key = new THREE.DirectionalLight(0xb9d0e0, .9); key.position.set(-.6, 1.2, .5); scene.add(key); const rimL = new THREE.DirectionalLight(0xaecbe0, 1.6); rimL.position.set(.4, .7, -1.6); scene.add(rimL); const dk = new THREE.PointLight(0xffb870, .05, .5, 1.6); dk.position.set(0, DECK + .07, .12); scene.add(dk);
  // the bolt: a forked path that grounds itself on the leg tips when the strokes are finished
  const bolt = (x0, y0, x1, y1, z, s) => { const r = rng(s), P = [[x0, y0], [x1, y1]]; let L = P; for (let k = 0; k < 7; k++) { const Q = [L[0]]; for (let i = 1; i < L.length; i++) { const a = L[i - 1], b = L[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); Q.push([(a[0] + b[0]) / 2 + (r() - .5) * l * .34, (a[1] + b[1]) / 2 + (r() - .5) * l * .14], b); } L = Q; } return { L, z }; };
  const strip = (B, w0) => { const pos = [], idx = []; B.L.forEach(([x, y], i) => { const [u, v] = B.L[Math.min(i + 1, B.L.length - 1)], [p, q] = B.L[Math.max(0, i - 1)], l = Math.hypot(u - p, v - q) || 1, ox = -(v - q) / l * w0, oy = (u - p) / l * w0; pos.push(x - ox, y - oy, B.z, x + ox, y + oy, B.z); if (i) { const a = i * 2; idx.push(a - 2, a - 1, a, a - 1, a + 1, a); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g; };
  const boltM = [0, 1].map(() => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  [[XL, 41], [XR, 87]].forEach(([x, s], i) => { const B = bolt(x + (i ? .22 : -.16), 1.75, x, TOP + .003, -.004, s); scene.add(new THREE.Mesh(strip(B, .0021), boltM[i])); const r = rng(s + 5); for (let k = 0; k < 5; k++) { const p = B.L[Math.floor((.18 + .6 * r()) * B.L.length)], d = (r() < .5 ? -1 : 1) * (.10 + .22 * r()); scene.add(new THREE.Mesh(strip(bolt(p[0], p[1], p[0] + d, p[1] - .10 - .22 * r(), -.01, s + k * 9 + 3), .0009), boltM[i])); } });
  const wave = breaker(U, SEA, SKY, CUT.storm - .3, HIT); scene.add(...wave.parts);
  const T1 = STROKES.lleg[1];
  return { name: 'sea', march, scene, msaa: true, camera: framed({ K: 1 }, D0), update(T, t) {
    const a = pointAt('lleg', progress('lleg', t)), b = pointAt('rleg', progress('rleg', t)), on = ss(STROKES.lleg[0] - .1, STROKES.lleg[0] + .15, t); U.uHy.value = (a[1] + b[1]) / 2; U.uHx.value.set(a[0], b[0]); U.uP.value = on * (1 + .5 * soft(t, 8));
    // far flashes on the beat, and the strike itself as the pen reaches the tips
    const k = beatNo(t), far = soft(t, 9) * (.35 + .65 * ((k * .618) % 1)), x = t - (T1 - .06), hit = x < 0 ? ss(-.16, 0, x) : (1 + x * 5) * Math.exp(-x * 5); U.uFl.value.set(.60, .76, 1).multiplyScalar(.42 * far + 1.0 * hit);
    U.uWv.value = wave.update(t); const out = ss(HIT + .16, HIT + .85, t); U.uVeil.value = 1 - out; rigG.visible = t > HIT + .12; for (const g of lamps) g.material.uniforms.k.value = out;
    U.uBolt.value.set(...(hit > .12 ? [.02, .23] : [.34 * Math.sin(k * 2.4), .15 + .10 * Math.cos(k * 1.7)])); boltM.forEach((m, i) => { m.color.setRGB(3.2, 4.2, 6).multiplyScalar(Math.max(0, i ? hit : hit * .9)); m.visible = hit > .01; });
    pens.forEach((p, i) => { const q = i ? b : a; p.position.set(q[0], q[1], .03); p.material.uniforms.k.value = on * .8; }); tips.forEach(p => p.material.uniforms.k.value = .9 * out); } };
}
