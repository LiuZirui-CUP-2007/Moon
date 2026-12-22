import * as THREE from 'three';
import near from '../../assets/guazhou-near.jpg'; import wide from '../../assets/guazhou-wide.jpg';
import { CUT, clamp, soft, ss } from '../timeline.js';
import { CL, CR, RR, STROKES, framed, toFrame, headLight, progress } from '../path.js';
import { HEAD, PATHG } from '../glsl.js';
import { tex } from '../assets.js';
import { V3, glow, rng, mergeGeometries } from '../lib.js';
// The twin-tower solar plant near Guazhou, Gansu, from about four miles up.  The ground is the real one (tools/guazhou.py): roads, railway, solar farm and oasis are
// where the satellite saw them.  Only the two overlapping mirror fields are redrawn, as the emblem's double ring.  26 964 mirrors, each a separate one that really aims.  The left
// field is already at work.  While the pen goes round the right ring, the mirrors it passes swing up through the sun, one after another, and settle on their tower;
// when the ring is closed the tower is alight.  1 seal unit = 2974 m.
const m = 1 / 2974, TW = [CL, CR], RF = RR - .0050, TOP = 200 * m, COUNT = 26964, SUN = V3(-.60, -.36, .715).normalize();
const TURN = Math.atan2(CR[1] - CL[1], CR[0] - CL[0]), cT = Math.cos(TURN), sT = Math.sin(TURN), GAP = Math.hypot(CR[0] - CL[0], CR[1] - CL[1]); // the plant's own axis runs from tower to tower
const TH0 = Math.atan2(.25996 - CR[1], .18013 - CR[0]), TH1 = Math.atan2(-.22234 - CR[1], .114 - CR[0]), inside = (x, y) => Math.min(...TW.map(([a, b]) => Math.hypot(x - a, y - b))) - RF;
function field(f) {
  const L = [], R = rng(7);
  TW.forEach(([a, b], k) => { // rings around the tower, staggered; a zone keeps its spacing in angle until the gaps get too wide, then starts afresh
    let zone = 0, n = 0, i = 0; for (let r = k ? 92 * m : 142 * m; r < RF + .01; i++) { const gap = (8.9 + 4.2 * r / .28) * m * f, arc = 2 * Math.PI * r / Math.max(1, n); if (!n || arc > gap * 1.62) { if (n) r += gap * .9; n = Math.round(2 * Math.PI * r / gap); zone++; }
      for (let j = 0; j < n; j++) { const th = (j + (i & 1) * .5) / n * 2 * Math.PI + zone * .7, x = a + Math.cos(th) * r, y = b + Math.sin(th) * r; if (inside(x, y) > 0) continue;
        const o = TW[1 - k]; if (Math.hypot(x - o[0], y - o[1]) < r) continue; const dx = x - CL[0], dy = y - CL[1], e = dx * cT + dy * sT, q = dy * cT - dx * sT; if (Math.abs(q) < 10 * m && e > 0 && e < GAP || Math.abs(e - GAP / 2) < 9 * m || [k ? .72 : 2.42, -1.57].some(z => Math.abs(Math.sin(th - z - TURN)) * r < 7 * m && Math.cos(th - z - TURN) > 0)) continue; // roads
        const z = ((TH0 - Math.atan2(y - CR[1], x - CR[0])) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI), W = TH0 - TH1, u = z < W ? z / W : .50 + .50 * (2 * Math.PI - z) / (2 * Math.PI - W); L.push([x, y, k, u, R(), r]); }
      r += gap * .92; } });
  return L;
}
const SKY = /* glsl */`const vec3 S=vec3(${SUN.toArray().map(v => v.toFixed(5))});
vec3 sky(vec3 r){float h=max(r.z,0.);vec3 c=mix(vec3(.46,.56,.66),vec3(.038,.112,.255),pow(h,.42));c+=vec3(1.,.86,.62)*(.55*pow(max(dot(r,S),0.),10.)+.22*pow(max(dot(r,S),0.),3.));return mix(vec3(.17,.125,.085),c,smoothstep(-.06,.05,r.z));}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float shade(vec2 p){vec2 q=p+S.xy/S.z*.55,e=(q-vec2(-.10,.03))*vec2(.78,1.18);float k=.700-.240*smoothstep(.70,1.40,length(e))+.16*smoothstep(.75,1.15,q.x)*smoothstep(.62,.30,abs(q.y));q+=vec2(uTime*.085,uTime*.030);return smoothstep(-.015,.10,fbm3(vec3(q*2.3+5.,3.7))*.74+.26*fbm3(vec3(q*9.,1.))-k-.012);}   // shadows of clouds that are above the lens
vec3 haze(vec3 c,float d){return mix(c,vec3(.42,.40,.38),1.-exp(-max(d-2.6,0.)*.17));}
`, FN = HEAD.slice(HEAD.indexOf('const float PI'), HEAD.indexOf('vec3 rayDir')), PRE = `precision highp sampler3D;uniform sampler3D uNoise;uniform float uTime,uPh,uPx,uHot,uPul;uniform vec3 uHead;${FN}${SKY}
vec3 pen(vec2 p){vec3 l=vec3(uHead.xy-p,.05);return vec3(1.,.62,.24)*(.020/(dot(l,l)+.010))*(1.+.4*uPul);}
`;
export async function solarScene(E, A) {
  const o = { colorSpace: THREE.NoColorSpace, wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping, anisotropy: 8 }, h = V3(), scene = new THREE.Scene();
  const U = { uNoise: { value: E.noise }, uTime: { value: 0 }, uPh: { value: 0 }, uPx: { value: 0 }, uHot: { value: 0 }, uPul: { value: 0 }, uHead: { value: V3() }, tN: { value: await tex(near, o) }, tW: { value: await tex(wide, o) }, tP: { value: A.pathd }, uD: { value: new THREE.Vector4() } };
  const T = TW.map(([x, y]) => `vec3(${x.toFixed(5)},${y.toFixed(5)},${(TOP * .955).toFixed(5)})`);
  // the ground
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShaderMaterial({ uniforms: U, vertexShader: `varying vec2 p;varying vec3 w;void main(){p=position.xy;w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader: `${PRE}${PATHG}uniform sampler2D tN,tW;varying vec2 p;varying vec3 w;
    void main(){vec3 a=texture2D(tN,vec2(p.x/4.+.5,p.y/1.84+.5)).rgb,b=texture2D(tW,p/10.24+.5).rgb;vec2 q=abs(p)-vec2(1.94,.86);float d=length(cameraPosition-w);vec3 c=mix(b,a,smoothstep(.05,-.05,max(q.x,q.y)));c=c*c*.6;
      float g=fbm3(vec3(p*310.,1.)),g2=noise(vec3(p*900.,4.));c*=1.+(.17*(g-.5)+.15*(g2-.5))*exp(-max(d-1.8,0.)*.8);float lm=dot(c,vec3(.3,.5,.2));
      c*=pow(lm/.20,.34)*1.28;c*=mix(vec3(.92,.99,1.12),vec3(1.05,1.,.95),smoothstep(.08,.24,lm));
      float cl=shade(p);c*=(vec3(1.05,.98,.89)*.96*(1.-.42*cl)+vec3(.10,.15,.22)*.6);
      {float r0=length(p-vec2(${CL})),r1=length(p-vec2(${CR})),rr=min(r0,r1),in_=smoothstep(.0012,-.0012,rr-${RR.toFixed(4)});vec2 u=p-vec2(${CL});float e=dot(u,vec2(${cT.toFixed(5)},${sT.toFixed(5)})),f=dot(u,vec2(${(-sT).toFixed(5)},${cT.toFixed(5)}));
        vec3 k=vec3(.175,.145,.112)*(.82+.36*g)*(1.+.10*sin(rr*900.));c=mix(c,k,.80*in_);float road=smoothstep(.0030,.0020,abs(rr-${RR.toFixed(4)}))*.9;road=max(road,in_*smoothstep(.0026,.0016,min(abs(e-${(GAP / 2).toFixed(5)}),abs(f)+step(e,0.)+step(${GAP.toFixed(5)},e))));c=mix(c,vec3(.335,.285,.220),road*.75);}
      // sand on the move, low over the ground
      vec2 s=p*mat2(.86,.51,-.51,.86);float ds=fbm3(vec3(s.x*3.2-uTime*.85,s.y*13.,uTime*.30))*.62+fbm3(vec3(s.x*9.-uTime*2.1,s.y*46.,uTime*.5+9.))*.38;c=mix(c,vec3(.27,.225,.165),.22*smoothstep(.56,.80,ds)*(1.-.6*cl));
      vec3 l=pen(p);c+=(c*.9+.012)*l*.8;c+=vec3(1.,.50,.17)*lineGlow(p,.03)*.05;
      for(int i=0;i<2;i++){vec3 t=(i<1?${T[0]}:${T[1]})-w;c+=(c+.02)*vec3(1.,.86,.62)*(i<1?1.:uHot)*.0030/(dot(t,t)+.0022);}
      gl_FragColor=vec4(haze(c,d),1.);}` })); ground.frustumCulled = false; ground.renderOrder = -2; scene.add(ground);
  // the mirrors: lay the field out a little tighter until the count is right, then leave the outermost ones away
  let lo = .6, hi = 1.4; for (let i = 0; i < 13; i++) { const c = (lo + hi) / 2; field(c).length >= COUNT ? lo = c : hi = c; } const L = field(lo).sort((a, b) => inside(a[0], a[1]) - inside(b[0], b[1])).slice(0, COUNT), I = new Float32Array(L.length * 4), Q = new Float32Array(L.length); L.forEach((v, i) => { I.set(v.slice(0, 4), i * 4); Q[i] = v[4]; });
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('i', new THREE.InstancedBufferAttribute(I, 4)); g.setAttribute('q', new THREE.InstancedBufferAttribute(Q, 1)); g.instanceCount = L.length;
  // stowed flat under the open sky -> swung up through the direction that throws the sun into the lens -> settled on the tower
  const AIM = `attribute vec4 i;attribute float q;varying vec3 n,w;varying float on,fl,tw,far;void aim(out vec3 P,out vec3 a,out vec3 b){P=vec3(i.xy,${(5.2 * m).toFixed(6)});on=i.z<.5?1.:clamp((uPh-i.w-.018*q)/.115,0.,1.);
      vec3 T=normalize((i.z<.5?${T[0]}:${T[1]})-P),V=normalize(cameraPosition-P),n0=normalize(vec3((q-.5)*.05,(fract(q*7.)-.5)*.05,1.)),n1=normalize(S+T+.012*vec3(fract(q*31.)-.5,fract(q*17.)-.5,0.)),hv=normalize(S+V+.05*vec3(fract(q*5.)-.5,fract(q*13.)-.5,0.));
      n=on<.5?mix(n0,hv,smoothstep(0.,.5,on)):mix(hv,n1,smoothstep(.5,1.,on));n=normalize(n);tw=pow(.5+.5*sin(uTime*(3.+8.*fract(q*91.))+q*400.),14.)*step(.45,fract(q*23.));fl=i.z<.5?0.:smoothstep(.12,.5,on)*smoothstep(.92,.5,on);far=smoothstep(.42,1.,uPx*length(cameraPosition-P)/${(11 * m).toFixed(6)});float big=1.+.5*far;a=normalize(cross(vec3(0.,0.,1.),n)+vec3(1e-5,0.,0.))*big;b=cross(n,a);w=P+a*position.x*${(6.4 * .5 * 1.22 * m).toFixed(7)}+b*position.y*${(4.64 * .5 * 1.22 * m).toFixed(7)};}`;
  const mirrors = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: U, vertexShader: `${PRE}${AIM}void main(){vec3 P,a,b;aim(P,a,b);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: `${PRE}varying vec3 n,w;varying float on,fl,tw,far;void main(){vec3 e=cameraPosition-w;float d=length(e);vec3 V=e/d,N=normalize(n);vec3 c;if(dot(N,V)<0.)c=vec3(.040,.043,.048);else{vec3 r=reflect(-V,N);float s=max(dot(r,S),0.);c=sky(r)*.94;c+=vec3(1.,.86,.60)*(pow(s,420.)*7.+pow(s,60.)*.8)*(.35+.65*fl);}
      float st=smoothstep(.62,1.,on);vec2 rt=w.xy-(w.x<${((TW[0][0] + TW[1][0]) / 2).toFixed(4)}?${T[0]}:${T[1]}).xy;float r0=length(rt);c=mix(c,vec3(1.,.66,.27)*(.98+.22*sin(r0*560.)*.5)*(1.30-2.3*r0+.5*exp(-r0*r0*160.)),st*.82)+vec3(1.,.80,.48)*tw*st*1.3*(1.-.8*far);c*=(1.+.75*(1.-far)*(noise(vec3(w.xy*620.,3.))-.5))*(1.-.22*far);{vec2 z=-S.xy/length(S.xy);float al=dot(rt,z),ac=dot(rt,vec2(-z.y,z.x));c*=1.-.70*step(0.,al)*smoothstep(${(203 * m).toFixed(5)}*length(S.xy)/S.z,${(199 * m).toFixed(5)}*length(S.xy)/S.z,al)*smoothstep(${(14 * m).toFixed(5)},${(10 * m).toFixed(5)},abs(ac));}
      c*=1.-.45*shade(w.xy);c+=(c*.8+.02)*pen(w.xy)*.7+vec3(1.,.60,.22)*fl*.22;gl_FragColor=vec4(haze(c,d),1.);}` })); mirrors.frustumCulled = false; scene.add(mirrors);
  // shadows, thrown flat along the sun; the depth test lets each spot darken only once
  const flat = (vs, geo, u = U) => { const s = new THREE.Mesh(geo, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthFunc: THREE.LessDepth, uniforms: u, vertexShader: `${PRE}${vs}`, fragmentShader: `void main(){gl_FragColor=vec4(.012,.014,.020,.46);}` })); s.frustumCulled = false; s.renderOrder = -1; scene.add(s); }, DOWN = `w.xy-=S.xy/S.z*w.z;w.z=.00035;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);`;
  flat(`${AIM}void main(){vec3 P,a,b;aim(P,a,b);${DOWN}}`, g);
  // the towers, and the power block inside the left ring
  const P = { stone: [], dark: [], white: [], pad: [] }, cyl = (k, x, y, z0, z1, r0, r1, seg = 28) => { const q = new THREE.CylinderGeometry(r1 * m, r0 * m, (z1 - z0) * m, seg).rotateX(Math.PI / 2).translate(x, y, (z0 + z1) / 2 * m).toNonIndexed(); q.deleteAttribute('uv'); P[k].push(q); }, box = (k, x, y, w, d, z0, z1) => { const q = new THREE.BoxGeometry(w * m, d * m, (z1 - z0) * m).translate(0, 0, (z0 + z1) / 2 * m).rotateZ(TURN).translate(x, y, 0).toNonIndexed(); q.deleteAttribute('uv'); P[k].push(q); };
  TW.forEach(([x, y], k) => { cyl('stone', x, y, 0, 172, 13, 9.5); cyl('dark', x, y, 172, 178, 11, 11); cyl('dark', x, y, 197, 203, 11, 10); cyl('pad', x, y, 0, .5, k ? 60 : 118, k ? 60 : 118, 72); });
  { const [x, y] = TW[0], at = (e, n) => [x + (e * cT - n * sT) * m, y + (e * sT + n * cT) * m]; cyl('white', ...at(62, 34), 0, 15, 21, 21); cyl('white', ...at(62, -18), 0, 15, 21, 21); box('white', ...at(-52, 40), 62, 28, 0, 24); box('dark', ...at(-58, -6), 54, 44, 0, 30); box('stone', ...at(-10, -62), 46, 18, 0, 12); box('stone', ...at(28, 72), 34, 16, 0, 10); }
  const lit = (c, k = 1) => new THREE.ShaderMaterial({ uniforms: U, vertexShader: `varying vec3 n,w;void main(){n=normal;w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`, fragmentShader: `${PRE}varying vec3 n,w;void main(){vec3 N=normalize(n);vec3 c=vec3(${c})*(vec3(1.10,.92,.68)*max(dot(N,S),0.)*(1.-.6*shade(w.xy))+vec3(.13,.18,.26)*(.6+.4*N.z));c+=vec3(1.,.8,.5)*.10*smoothstep(${(150 * m).toFixed(5)},${TOP.toFixed(5)},w.z);gl_FragColor=vec4(haze(c,length(cameraPosition-w)),1.);}` });
  const COL = { stone: '.42,.38,.33', dark: '.10,.10,.105', white: '.62,.63,.64', pad: '.30,.255,.20' }; for (const k in P) { const q = mergeGeometries(P[k]); scene.add(new THREE.Mesh(q, lit(COL[k]))); if (k !== 'pad') flat(`varying vec3 w;void main(){w=position;${DOWN}}`, q); }
  // the receivers: steel tubes full of molten salt, white-hot in thirty thousand suns
  const hot = TW.map(([x, y]) => { const q = new THREE.CylinderGeometry(8.5 * m, 8.5 * m, 19 * m, 32).rotateX(Math.PI / 2).translate(x, y, 187.5 * m), t = new THREE.MeshBasicMaterial({ color: 0xffffff }); scene.add(new THREE.Mesh(q, t)); const a = glow(.085, [2.3, 1.8, 1.10]), b = glow(.40, [.40, .29, .16]); for (const s of [a, b]) { s.position.set(x, y, TOP * 1.03); s.renderOrder = 6; scene.add(s); } return { t, a, b }; });
  // light on its way, seen in the dust: from every tenth mirror to its tower
  const B = L.filter((_, i) => i % 9 === 0), bg = new THREE.InstancedBufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); bg.setIndex([0, 1, 2, 0, 2, 3]); bg.setAttribute('i', new THREE.InstancedBufferAttribute(new Float32Array(B.flatMap(v => v.slice(0, 4))), 4)); bg.setAttribute('q', new THREE.InstancedBufferAttribute(new Float32Array(B.map(v => v[4])), 1)); bg.instanceCount = B.length;
  const beams = new THREE.Mesh(bg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U, vertexShader: `${PRE}attribute vec4 i;attribute float q;varying vec2 v;varying float k;void main(){vec3 P=vec3(i.xy,${(5 * m).toFixed(6)}),T=i.z<.5?${T[0]}:${T[1]};float on=i.z<.5?1.:smoothstep(.55,1.,(uPh-i.w-.018*q)/.115);vec3 w=mix(P,T,position.x),e=normalize(cameraPosition-w),s=normalize(cross(T-P,e));w+=s*position.y*${(5.5 * m).toFixed(6)};v=position.xy;k=on*(.72+.28*sin(uTime*(2.+3.*q)+q*50.));gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: `varying vec2 v;varying float k;void main(){gl_FragColor=vec4(vec3(1.,.84,.58)*k*.014*(1.-v.y*v.y)*(.45+.55*v.x),1.);}` })); beams.frustumCulled = false; beams.renderOrder = 5; scene.add(beams);
  const [t0, t1] = STROKES.rarc;
  return { name: 'solar', scene, msaa: true, bg: new THREE.Color(.42, .40, .38), camera: framed({ K: 1 }, CUT.solar), update(_, t, cam) {
    const p = progress('rarc', t), x = t - t1; U.uTime.value = t; U.uPx.value = 2 * Math.tan(cam.fov * Math.PI / 360) / E.h; U.uPul.value = soft(t, 8); toFrame({}, headLight(t, h), U.uHead.value); U.uD.value.set(progress('larc', t), p, progress('hookL', t), progress('hookU', t));
    U.uPh.value = t < t0 ? -1 : p + .16 * ss(-.05, .30, x) + .0001; // the part no pen passes is swept the other way round; the two meet where the stroke ends
    const up = clamp(p * .55 + .45 * ss(-.12, .16, x)), burst = x < 0 ? 0 : (1 - Math.exp(-x * 30)) * Math.exp(-x * 3.2); U.uHot.value = up + 1.6 * burst;
    hot.forEach(({ t: q, a, b }, i) => { const k = i ? up : 1, z = 1 + .10 * soft(t, 8) + (i ? 1.7 * burst : 0); q.color.setRGB(1, .82, .56).multiplyScalar(.06 + 13 * k * z); a.material.uniforms.k.value = k * z; b.material.uniforms.k.value = k * z; }); } };
}
