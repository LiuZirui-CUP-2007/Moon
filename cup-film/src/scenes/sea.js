import * as THREE from 'three';
import { BEAT, CUT, bar, clamp, soft, beatNo, lerp, ss } from '../timeline.js';
import { STROKES, framed, pointAt, progress } from '../path.js';
import { V3, glow, rng, mergeGeometries } from '../lib.js';
import { HEAD } from '../glsl.js';
import { ocean, OCEAN, DRIFT } from '../ocean.js';
// The open ocean in a storm.  First there is only weather; then the squall thins out and a jack-up platform stands in it on lattice legs.  The part
// of its two front legs above the deck is exactly the emblem's two upper strokes; the sea itself owes nothing to the emblem.  1 seal unit = 200 m.
const SEA = -.300, DECK = .262, D0 = CUT.storm;
// one sky for the marched ocean and for everything that mirrors it
const SKY = /* glsl */`vec3 sky(vec3 d){float h=max(d.y,0.);vec2 g=d.xz/(h+.16);vec2 w=vec2(uTime*.130,uTime*.045);float a=fbm5(vec3(g*.62+w,uTime*.06)),b=fbm3(vec3(g*1.7+w*2.+a*1.5,4.)),c=fbm5(vec3(g*vec2(2.6,3.2)+w*3.+b*1.2,8.));
  float body=smoothstep(.22,.80,a*.55+b*.33+c*.22);
  vec3 col=mix(vec3(.046,.060,.078),vec3(.0065,.0095,.0150),body);col=mix(col,vec3(.110,.128,.140)*(.75+.5*b),exp(-h*9.)*.85);
  // a break in the cloud behind the platform
  vec2 q=d.xy/max(-d.z,.12);float gap=smoothstep(.05,-.25,d.z)*exp(-pow((q.x-.05)*2.6,2.)-pow((q.y-.115)*7.,2.));col+=vec3(.30,.34,.36)*gap*(.25+.95*smoothstep(.62,.30,c*.6+b*.4))*.62;
  // lightning lights the cloud from inside
  vec2 l=q-uBolt;float r=length(l*vec2(.8,1.15));col+=uFl*(exp(-r*5.2)*1.25+exp(-r*1.7)*.22)*(.22+1.35*pow(sat(1.-body*.85+.25*(c-.5)),2.));return col;}
`;
const frag = /* glsl */`uniform vec3 uFl;uniform vec2 uBolt;
${SKY}void main(){vec3 rd=rayDir();outColor=vec4(sky(normalize(vec3(rd.x,max(rd.y,.004),rd.z))),1.);gl_FragDepth=.99999;}`;
const FN = HEAD.slice(HEAD.indexOf('const float PI'), HEAD.indexOf('vec3 rayDir')), PRE = `precision highp sampler3D;uniform sampler3D uNoise;uniform float uTime;uniform vec3 uFl;uniform vec2 uBolt;${FN}`;
// the water: a fan of 300 000 points in front of the lens, finer the closer it gets
function water(U, legs) {
  const na = 720, nr = 430, HALF = 64 * Math.PI / 180, P = new Float32Array(na * nr * 3), ix = new Uint32Array((na - 1) * (nr - 1) * 6); let k = 0;
  for (let j = 0; j < nr; j++) for (let i = 0; i < na; i++) { P[(j * na + i) * 3] = (i / (na - 1) * 2 - 1) * HALF; P[(j * na + i) * 3 + 1] = .10 * Math.pow(500, Math.pow(j / (nr - 1), 1.12)); if (i && j) { const o = j * na + i; ix.set([o, o - 1, o - na, o - 1, o - na - 1, o - na], k); k += 6; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1));
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: U, vertexShader: `uniform float uYaw;varying vec3 w;varying vec2 x0;${OCEAN}
    void main(){float a=position.x+uYaw,d=position.y;vec2 x=cameraPosition.xz+vec2(-sin(a),-cos(a))*d;x0=x;vec3 q=lift(x,d*.0105)*smoothstep(48.,20.,d);w=vec3(x.x+q.x,SEA+q.y,x.y+q.z);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`.replace('SEA', SEA.toFixed(3)),
    fragmentShader: `${PRE}uniform float uP,uHy;uniform vec2 uHx;varying vec3 w;varying vec2 x0;${OCEAN}${SKY}
    void main(){vec3 e=cameraPosition-w;float d=length(e);vec3 V=e/d;
      vec4 b0=texture2D(oB0,x0/L0),b1=texture2D(oB1,x0/L1),b2=texture2D(oB2,x0/L2),b3=texture2D(oB2,(mat2(.8,.6,-.6,.8)*x0)/(L2*.37));vec2 s=b0.xy+b1.xy+b2.xy*1.1+(mat2(.8,-.6,.6,.8)*b3.xy)*.55,q=b0.zw+b1.zw;
      vec3 n=normalize(vec3(-s.x/max(1.+CH*q.x,.35),1.,-s.y/max(1.+CH*q.y,.35)));float hb=w.y-(SEA);
      // breaking now, and where it broke a moment ago: the crest has moved on, the froth stays behind and tears into lace
      float bias=clamp(log2(d*1.6),0.,3.),now=smoothstep(.66,.22,fold(x0,bias)),old=0.;for(int i=1;i<6;i++){float T=float(i)*.42;old=max(old,smoothstep(.70,.28,fold(x0+WD*DR*T,bias+.35*float(i)))*(1.-float(i)*.12));}
      vec2 wp=(vec2(noise(vec3(x0*7.,uTime*.3)),noise(vec3(x0*7.+31.,uTime*.3)))-.5)*.035;vec3 f1=texture2D(oF,(x0+wp)*2.3).rgb,f2=texture2D(oF,mat2(.6,.8,-.8,.6)*(x0+wp*.5)*8.7).rgb;float pat=mix(f1.r,f2.r,.42);
      vec2 a=vec2(dot(x0,WD),dot(x0,vec2(-WD.y,WD.x)));float st=texture2D(oF,vec2(a.x*.30,a.y*3.1)+wp*2.).r*.62+texture2D(oF,vec2(a.x*.9+.4,a.y*8.3)+wp*4.).r*.38;   // long threads blown out along the wind
      float cov=max(now*.92,old*.60*(.45+.75*f1.g));float foam=smoothstep(1.-cov,1.30-cov*.86,pat+.04);foam=max(foam,smoothstep(.60,.86,st)*(.10+.34*old));
      for(int i=0;i<3;i++){vec2 c=i==0?LEG0:i==1?LEG1:LEG2;vec2 l=w.xz-c;float al=dot(l,WD),ac=dot(l,vec2(-WD.y,WD.x));foam=max(foam,smoothstep(.066,.014,length(l))*smoothstep(.30,.62,pat+.10)*.9);foam=max(foam,step(0.,al)*exp(-max(al,0.)*4.2)*smoothstep(.022+.10*al,0.,abs(ac))*smoothstep(.34,.70,pat)*.85);}
      foam*=smoothstep(26.,5.,d);
      n=normalize(n+vec3(f2.b-.5,0.,f1.b-.5)*foam*.55);if(dot(n,V)<.02)n=normalize(n+V*(.02-dot(n,V)));
      // water: a mirror at grazing angles, dark green-grey when you look into it, bottle green where the light comes through a crest
      float c0=1.-max(dot(n,V),0.),F=.02+.98*c0*c0*c0*c0*c0;F*=mix(1.,.62,smoothstep(.4,6.,d));vec3 r=reflect(-V,n);r.y=abs(r.y)+.03+.10*smoothstep(.8,7.,d);
      vec3 L=normalize(vec3(.12,.34,-1.));float th=smoothstep(-.02,.13,hb),bk=pow(max(dot(-V,normalize(L+n*.35)),0.),2.);
      vec3 col=vec3(.0052,.0125,.0150)+vec3(.0060,.0200,.0215)*max(n.y,0.)*.6+vec3(.022,.118,.106)*th*(.16+1.45*bk*th)*(1.+1.4*uFl.g);
      vec3 sk=sky(normalize(r));col=mix(col,sk,F);
      vec3 H=normalize(L+V);float nh=max(dot(n,H),0.);col+=(vec3(.42,.47,.50)*.34+uFl*.7)*(pow(nh,190.)+.10*pow(nh,24.));
      vec3 fc=(vec3(.285,.315,.330)*(.50+.62*max(n.y,0.)+.22*max(dot(n,L),0.))+vec3(.020,.060,.058)*th*bk+uFl*.55)*(.70+.50*f2.r)*(.86+.28*now);
      // the drawn light and the deck lamps on the water
      vec3 gold=vec3(0.);for(int i=0;i<2;i++){vec3 l=vec3(i<1?uHx.x:uHx.y,uHy,0.)-w;float d2=dot(l,l);vec3 hv=normalize(normalize(l)+V);gold+=vec3(1.,.52,.18)*uP*(pow(max(dot(n,hv),0.),110.)*.52+.006+.05*foam)/(d2+.10);}
      vec3 ld=vec3(0.,DK,.05)-w;gold+=vec3(1.,.72,.42)*uOn*(pow(max(dot(n,normalize(normalize(ld)+V)),0.),90.)*.34+.03*foam)/(dot(ld,ld)+.12);
      col=mix(col,fc,clamp(foam,0.,1.)*.93)+gold;
      vec3 far=sky(normalize(vec3(-V.x,.012,-V.z)));col=mix(col,far*.94,1.-exp(-max(d-1.,0.)*.115));gl_FragColor=vec4(col,1.);}`.replaceAll('SEA', SEA.toFixed(3)).replaceAll('DK', DECK.toFixed(3)).replaceAll('DR', DRIFT.toFixed(3)).replace('uniform float uP,uHy;', 'uniform float uP,uHy,uOn;').replaceAll('LEG0', `vec2(${legs[0]})`).replaceAll('LEG1', `vec2(${legs[1]})`).replaceAll('LEG2', `vec2(${legs[2]})`) });
  const M = new THREE.Mesh(g, m); M.frustumCulled = false; return M;
}
// spindrift: every puff is born on a crest that is breaking at that moment and is carried off by the wind; some burst against the legs
function spray(U, legs) {
  const n = 5200, g = new THREE.InstancedBufferGeometry(), R = rng(9); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n;
  g.setAttribute('a', new THREE.InstancedBufferAttribute(new Float32Array(n * 4).map(() => R()), 4)); g.setAttribute('k', new THREE.InstancedBufferAttribute(new Float32Array(n).map((_, i) => i < 420 ? 1 + i % 3 : 0), 1));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U, vertexShader: `${PRE}attribute vec4 a;attribute float k;varying vec2 p;varying vec4 c;${OCEAN}
    void main(){gl_Position=vec4(2.,2.,2.,1.);float life=.55+.65*a.x,ph=uTime/life+a.y,u=fract(ph)*life,f=fract(ph);vec3 r=h13(floor(ph)*7.13+a.z*913.+a.w*77.);p=position.xy;vec3 o;float al,sz;
      if(k<.5){float z=mix(1.95,-3.4,pow(r.x,.72));vec2 x=vec2((r.y-.5)*(1.2+1.5*(2.6-z)*.62),z),y=x+WD*DR*u;float J=fold(y,1.);if(J>.46)return;vec3 q=lift(y,.004);o=vec3(x.x+q.x,SEA+q.y+.004,x.y+q.z);
        vec2 v=WD*(.17+.22*r.z);o+=vec3(v.x*u,(.055+.05*a.w)*u-.085*u*u,v.y*u);al=smoothstep(.46,.10,J)*.55;sz=(.007+.020*a.w*a.w)*(1.+3.2*f);}
      else{vec2 l=k<1.5?LEG0:k<2.5?LEG1:LEG2;vec3 q=lift(l,.004);float s=smoothstep(.000,.075,q.y);if(s<.02)return;float an=6.283*r.x;vec2 v=vec2(cos(an),sin(an))*(.03+.05*r.y)+WD*.06;o=vec3(l.x+(r.y-.5)*.025+v.x*u,SEA+q.y+(.10+.17*r.z)*u-.20*u*u,l.y+.012+v.y*u);al=.42*s;sz=(.006+.013*a.w)*(1.+2.*f);}
      vec4 e=viewMatrix*vec4(o,1.);if(e.z>-.35)return;e.xy+=(k<.5?vec2(position.x*1.9+position.y*.5,position.y*.62):position.xy)*sz;c=vec4(al*mix(1.,k<.5?.30:1.,smoothstep(1.3,3.6,-e.z))*smoothstep(0.,.12,f)*pow(1.-f,1.3)*smoothstep(.35,.9,-e.z),a.w*40.,u,-e.z);gl_Position=projectionMatrix*e;}`.replaceAll('SEA', '(' + SEA.toFixed(3) + ')').replaceAll('DR', DRIFT.toFixed(3)).replaceAll('LEG0', `vec2(${legs[0]})`).replaceAll('LEG1', `vec2(${legs[1]})`).replaceAll('LEG2', `vec2(${legs[2]})`),
    fragmentShader: `${PRE}varying vec2 p;varying vec4 c;void main(){float r=length(p);if(r>1.)discard;float n=fbm3(vec3(p*1.7+c.y,c.y+c.z*1.4));float a=smoothstep(1.,.1,r)*smoothstep(.28,.72,n+.20*(1.-r))*c.x;gl_FragColor=vec4((vec3(.235,.262,.276)*(.70+.6*n)+uFl*.5)*mix(1.,.75,smoothstep(1.,6.,c.w)),a);}` })); m.frustumCulled = false; m.renderOrder = 4; return m;
}
// rain close to the lens, and the squall that hides the horizon until it has passed
function squall(U) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: U, vertexShader: `varying vec2 v;void main(){v=position.xy;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `${PRE}uniform float uVeil,uAsp;varying vec2 v;void main(){vec2 uv=v*vec2(uAsp,1.);float rn=0.;for(int i=0;i<3;i++){float f=float(i);vec2 q=uv*(1.6+f*1.5);q.x-=q.y*(.30+.05*f);vec2 g=vec2(q.x*(34.+9.*f),q.y*1.5+uTime*(9.-f*1.4)+h11(floor(q.x*(34.+9.*f))+f*51.)*9.);float id=h12(floor(g)+f*17.);vec2 fr=fract(g)-.5;rn+=step(.62,id)*smoothstep(.5,.0,abs(fr.x)*3.2)*smoothstep(.5,.1,abs(fr.y))*(.55-.14*f);}
      vec2 s=vec2(uv.x-uv.y*.30,uv.y);float c=fbm5(vec3(s.x*2.1-uTime*.55,s.y*.42+uTime*.9,uTime*.22)),d=fbm3(vec3(s.x*9.-uTime*1.3,s.y*.9+uTime*2.6,3.));float veil=uVeil*smoothstep(-.62,-.10,uv.y+.10*(c-.5))*mix(1.,.62,smoothstep(.10,1.,uv.y))*(.56+.62*smoothstep(.28,.72,c*.72+d*.28)),low=smoothstep(.20,-.16,abs(uv.y+.05))*.10*c;
      veil=min(veil,.985);vec3 k=vec3(.082,.098,.108)*(.42+.95*c+.25*d)+uFl*.20;float a=1.-(1.-veil)*(1.-low)*(1.-rn*.060);vec3 rc=vec3(.20,.23,.25)+uFl*.25;gl_FragColor=vec4(mix(k,rc,rn*.060/max(a,.06)*(1.-veil)),a);}` })); m.frustumCulled = false; m.renderOrder = 9; return m;
}
const legMat = U => { const m = new THREE.MeshStandardMaterial({ color: 0x59636e, roughness: .5, metalness: .55 }); return lit(m, U, true); };
// everything on the platform is lit by the storm, its own lamps and the light that climbs the legs
function lit(m, U, leg = false) {
  m.customProgramCacheKey = () => 'sea' + leg; m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;uniform vec3 uFl;uniform float uP,uHy;uniform vec2 uHx;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {vec3 a=diffuseColor.rgb+.02;vec3 N=normalize(vNormal);float rim=pow(1.-abs(N.z),2.);totalEmissiveRadiance+=a*uFl*(.05+1.5*rim);float x=vW.x<0.?uHx.x:uHx.y;vec2 d=vec2((vW.x-x)*1.2,vW.y-uHy);
      totalEmissiveRadiance+=a*vec3(1.,.54,.20)*uP*(.045/(dot(d,d)*3.+.012))${leg ? '+a*vec3(1.,.50,.17)*uP*.62*smoothstep(.004,-.004,vW.y-uHy)*smoothstep(.255,.30,vW.y)' : ''};}`); }; return m;
}
export function seaScene(E) {
  const scene = new THREE.Scene(), R = rng(31), U = { uFl: { value: V3(0, 0, 0) }, uP: { value: 0 }, uHy: { value: 0 }, uHx: { value: new THREE.Vector2() }, uVeil: { value: 0 }, uBolt: { value: new THREE.Vector2(.02, .22) }, uNoise: { value: E.noise }, uTime: { value: 0 }, uYaw: { value: 0 }, uAsp: { value: 1.78 }, uOn: { value: 0 } }, march = E.march(frag, U), rigG = new THREE.Group(); scene.add(rigG);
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
  const O = ocean(E), legs = [[XL, 0], [XR, 0], [.002, -.21]].map(p => p.map(v => v.toFixed(4)).join(',')), dir = V3(0, 0, 0); Object.assign(U, O.U); scene.add(water(U, legs), spray(U, legs), squall(U));
  const T1 = STROKES.lleg[1];
  return { name: 'sea', march, scene, msaa: true, camera: framed({ K: 1 }, D0), update(T, t, cam) {
    O.update(t); cam.getWorldDirection(dir); U.uYaw.value = Math.atan2(-dir.x, -dir.z); U.uAsp.value = cam.aspect; U.uTime.value = t;
    const a = pointAt('lleg', progress('lleg', t)), b = pointAt('rleg', progress('rleg', t)), on = ss(STROKES.lleg[0] - .1, STROKES.lleg[0] + .15, t); U.uHy.value = (a[1] + b[1]) / 2; U.uHx.value.set(a[0], b[0]); U.uP.value = on * (1 + .5 * soft(t, 8));
    // far flashes on the beat, and the strike itself as the pen reaches the tips
    const k = beatNo(t), far = soft(t, 9) * (.35 + .65 * ((k * .618) % 1)), x = t - (T1 - .06), hit = x < 0 ? ss(-.16, 0, x) : (1 + x * 5) * Math.exp(-x * 5); U.uFl.value.set(.60, .76, 1).multiplyScalar(.42 * far + 1.0 * hit);
    const out = ss(bar(7) + 1.2 * BEAT, bar(8) - .1 * BEAT, t); // the pen is on the legs as soon as they can be made out
    U.uVeil.value = 1 - out; U.uOn.value = out; for (const g of lamps) g.material.uniforms.k.value = out;
    U.uBolt.value.set(...(hit > .12 ? [.02, .23] : [.34 * Math.sin(k * 2.4), .15 + .10 * Math.cos(k * 1.7)])); boltM.forEach((m, i) => { m.color.setRGB(3.2, 4.2, 6).multiplyScalar(Math.max(0, i ? hit : hit * .9)); m.visible = hit > .01; });
    pens.forEach((p, i) => { const q = i ? b : a; p.position.set(q[0], q[1], .03); p.material.uniforms.k.value = on * .8; }); tips.forEach(p => p.material.uniforms.k.value = .9 * out); } };
}
