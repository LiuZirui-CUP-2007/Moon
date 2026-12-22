import * as THREE from 'three';
import { STROKES, progress } from '../path.js';
import { V3, rng } from '../lib.js';
import { sparks } from '../sparks.js';
import { HEAD } from '../glsl.js';
import { ss } from '../timeline.js';
// One enormous breaking wave, seen straight down its barrel.  Its cross-section at z = 0 is the emblem's two hooks: the upper one is the lip
// that throws itself over, the lower one the trough it falls into.  Towards the lens the wave runs out into an unbroken shoulder.
export const FN = HEAD.slice(HEAD.indexOf('const float PI'), HEAD.indexOf('vec3 rayDir'));
const Z0 = -5.2, Z1 = .95;
export function breaker(U, SEA, SKY, T0, T1) {
  const L = STROKES.hookL[2], H = STROKES.hookU[2], cr = (P, n) => { const o = []; for (let i = 0; i < P.length - 1; i++) { const p = P[Math.max(0, i - 1)], a = P[i], b = P[i + 1], q = P[Math.min(P.length - 1, i + 2)]; for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; o.push([0, 1].map(j => .5 * (2 * a[j] + (b[j] - p[j]) * t + (2 * p[j] - 5 * a[j] + 4 * b[j] - q[j]) * t2 + (3 * a[j] - p[j] - 3 * b[j] + q[j]) * t3))); } } return o; };
  // profile from left to right: swell in front, trough and face (lower hook), ceiling of the barrel, lip and back (upper hook), long lee side
  const seg = [], add = (pts, kind, sx0, sx1) => { let l = 0; const c = pts.map((p, i) => i ? l += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0); pts.forEach((p, i) => seg.push([p[0], p[1], kind, c[i] / l, sx0 + (sx1 - sx0) * c[i] / l])); };
  add(cr([[-1.75, -.40], [-1.35, -.345], [-1.0, -.275], [-.72, -.170], [-.56, -.122], [-.475, -.133], L[0]], 14), 0, -1.75, -.442); add(L, 1, -.442, .06);
  add(cr([L.at(-1), [.110, .098], [.084, .168], [.036, .206], [-.014, .196], [-.053, .150], [-.081, .090], [-.098, .034], [-.1085, .010], H[0]], 14), 2, .06, .14); add(H, 3, .14, .50);
  add(cr([H.at(-1), [.575, .108], [.68, .030], [.80, -.030], [.94, -.085], [1.10, -.165], [1.32, -.245], [1.56, -.32], [1.90, -.41]], 14), 4, .50, 1.80);
  // even spacing along the curve, a little tighter around the lip
  let l = 0; const c = seg.map((p, i) => i ? l += (Math.hypot(p[0] - seg[i - 1][0], p[1] - seg[i - 1][1]) + 1e-7) * (p[2] === 2 || p[2] === 3 ? 1.9 : 1) : 0), nu = 430, nz = 250, Q = []; for (let i = 0, k = 1; i < nu; i++) { const s = i / (nu - 1) * l; while (k < c.length - 1 && c[k] < s) k++; const f = Math.min(1, Math.max(0, (s - c[k - 1]) / Math.max(1e-9, c[k] - c[k - 1]))), a = seg[k - 1], b = seg[k], m = j => a[j] + (b[j] - a[j]) * f; Q.push([m(0), m(1), b[2], a[2] === b[2] ? m(3) : b[3], m(4)]); }
  const swell = x => SEA - .035 + .30 * Math.exp(-(((x - .24) / (x < .24 ? .30 : .46)) ** 2)) - .06 * Math.max(0, Math.abs(x) - 1.1);
  let arc = 0; const A = Q.map((q, i) => { const p = Q[Math.max(0, i - 1)], n = Q[Math.min(nu - 1, i + 1)], t = [n[0] - p[0], n[1] - p[1]], tl = Math.hypot(...t) || 1, e = .004, st = [1, (swell(q[4] + e) - swell(q[4] - e)) / (2 * e)], sl = Math.hypot(...st); if (i) arc += Math.hypot(q[0] - Q[i - 1][0], q[1] - Q[i - 1][1]);
    // how much water stands behind the surface here: the lip is a sheet, the rest is the ocean
    const thin = q[2] === 2 ? ss(.12, .95, q[3]) : q[2] === 3 ? 1 - ss(.0, .62, q[3]) : 0, froth = q[2] === 2 ? ss(.80, 1, q[3]) : q[2] === 3 ? Math.max(1 - ss(0, .16, q[3]), .55 * ss(.25, .55, q[3]) * (1 - ss(.75, 1, q[3]) * .4)) : q[2] === 4 ? .5 * (1 - ss(0, .5, q[3])) : 0;
    return { B: [q[0], q[1], t[0] / tl, t[1] / tl], S: [q[4], swell(q[4]), st[0] / sl, st[1] / sl], w: [arc, thin, froth, q[2] === 1 ? q[3] : q[2] === 3 ? 2 + q[3] : -1] }; });
  const zs = Array.from({ length: nz }, (_, i) => { const f = i / (nz - 1); return Z1 + (Z0 - Z1) * (.18 * f + .82 * f ** 2.1); }), aB = [], aS = [], aW = [], pos = [], ix = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nu; i++) { aB.push(...A[i].B); aS.push(...A[i].S); aW.push(...A[i].w); pos.push(A[i].B[0], A[i].B[1], zs[j]); if (i && j) { const o = j * nu + i; ix.push(o, o - 1, o - nu, o - 1, o - nu - 1, o - nu); } }
  const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', pos, 3], ['aB', aB, 4], ['aS', aS, 4], ['aW', aW, 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); g.setIndex(ix);
  const V = { ...U, uK: { value: 0 }, uUp: { value: 1 }, uHk: { value: new THREE.Vector2() }, uTime: { value: 0 } };
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, uniforms: V, vertexShader: `precision highp sampler3D;uniform sampler3D uNoise;uniform float uTime,uK,uUp;attribute vec4 aB,aS,aW;varying vec3 w,N,Tu;varying vec4 q;varying float br;${FN}
    float brk(float z){float b=z>0.?1.-smoothstep(.0,.50,z):1.;return b*(1.-uK);}
    float amp(float z){float a=z>0.?1.-.90*smoothstep(-.10,.74,z):1.-.16*smoothstep(0.,4.,-z)-.24*(noise(vec3(z*1.6+uTime*.55,3.,7.))-.5)*smoothstep(0.,.8,-z);return a*uUp;}
    vec2 P(float z){float b=brk(z);vec2 p=mix(aS.xy,aB.xy,b);p.y=(${(SEA - .06).toFixed(3)})+(p.y-(${(SEA - .06).toFixed(3)}))*amp(z);p.x+=.20*(noise(vec3(z*1.1+uTime*.45,1.,2.))-.5)*smoothstep(0.,1.0,-z);return p;}
    float D(float s,float z){float f=1.-aW.y*.75;return ((noise(vec3(s*5.-uTime*2.6,z*7.,uTime*.3))-.5)*.030+(noise(vec3(s*3.2-uTime*2.,z*26.,1.))-.5)*.011)*f*smoothstep(0.,.10,abs(z)+(aW.w<0.?.1:0.))+(noise(vec3(s*14.-uTime*3.,z*40.,5.))-.5)*.006*f+max(smoothstep(.50,.80,aB.x),smoothstep(-.50,-.85,aB.x))*((noise(vec3(s*4.2-uTime*.5,z*5.,2.))-.5)*.060+(noise(vec3(s*9.-uTime*.9,z*13.,8.))-.5)*.030)*smoothstep(1.75,1.3,abs(aB.x))+smoothstep(.06,.45,z)*((noise(vec3(s*6.-uTime*.7,z*9.,4.))-.5)*.070+(noise(vec3(s*15.-uTime*1.2,z*23.,6.))-.5)*.026);}
    void main(){float z=position.z;vec2 p=P(z),e=P(z+.01);float b=brk(z);vec2 t=normalize(mix(aS.zw,aB.zw,b)*vec2(1.,max(amp(z),.05)));vec3 tz=normalize(vec3((e-p)/.01,1.));vec3 tu=vec3(t,0.);vec3 n=normalize(cross(tz,tu));
      float d=D(aW.x,z),du=(D(aW.x+.012,z)-d)/.012,dz=(D(aW.x,z+.012)-d)/.012;N=normalize(n-tu*du-tz*dz);Tu=tu;w=vec3(p,z)+n*d;q=vec4(aW.x,aW.yzw);br=b;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: `precision highp sampler3D;uniform sampler3D uNoise;uniform float uTime,uK,uUp;uniform vec3 uFl;uniform vec2 uBolt,uHk;varying vec3 w,N,Tu;varying vec4 q;varying float br;${FN}${SKY}
    float bump(vec2 a){return fbm3(vec3(a.x*13.-uTime*4.2,a.y*46.,uTime*.5))*.55+noise(vec3(a.x*46.-uTime*9.,a.y*120.,2.))*.28+noise(vec3(a.x*90.-uTime*12.,a.y*210.,9.))*.12;}
    void main(){vec3 V=normalize(cameraPosition-w),n=normalize(N);vec2 a=vec2(q.x,w.z);float dist=length(cameraPosition-w);
      vec3 tz=normalize(cross(Tu,n));float e=.0028,h=bump(a),k=.0060*(1.-.5*q.y)/(1.+.25*dist);n=normalize(n-Tu*(bump(a+vec2(e,0.))-h)/e*k+tz*(bump(a+vec2(0.,e))-h)/e*k*.55);if(dot(n,V)<0.)n=normalize(n-1.02*dot(n,V)*V);
      vec3 back=normalize(vec3(.10,.42,-1.));float thin=q.y*br;
      float F=min(.02+.98*pow(1.-sat(dot(n,V)),5.),.70);vec3 r=reflect(-V,n);r.y=abs(r.y)+.02;
      // the ocean's own colour; where the wall gets thin the bright gap in the clouds shines through it
      float lift=smoothstep(-.28,.30,w.y);vec3 deep=mix(vec3(.0018,.0060,.0085),vec3(.0045,.026,.030),lift*lift);
      deep+=vec3(.004,.034,.038)*smoothstep(.42,.75,w.x)*smoothstep(-.42,.10,w.y);k*=1.-.45*smoothstep(.45,.8,w.x);vec3 glow=vec3(.020,.175,.165)*(.10+1.15*pow(thin,1.5))+vec3(.16,.34,.27)*pow(thin,5.)*.55;glow*=.45+.75*h;glow*=.55+.45*exp(w.z*.7);
      vec3 col=deep+glow*(.8+1.6*uFl.g);col=mix(col,sky(normalize(r)),F*(1.-.35*thin));
      vec3 H=normalize(back+V);col+=(vec3(.42,.47,.50)*.55+uFl*.8)*pow(sat(dot(n,H)),110.)*(.4+.6*br);
      // foam: long threads drawn up the face and over the ceiling, torn lace on the lip and down the lee side
      float th=0.;{float x=a.x*2.6-uTime*2.5;vec2 g=vec2(x,a.y*24.+1.4*noise(vec3(x*1.5,a.y*5.,3.)));float n1=1.-abs(noise(vec3(g,1.))*2.-1.),n2=1.-abs(noise(vec3(g*vec2(2.1,2.7)+7.,4.))*2.-1.);th=smoothstep(.80,.99,n1)*.75+smoothstep(.84,1.,n2)*.5;}
      vec2 wp=vec2(a.x*9.-uTime*4.6,a.y*20.);wp+=.55*(vec2(noise(vec3(wp*.8,1.+uTime*.3)),noise(vec3(wp*.8+9.,2.)))-.5);float lace=fbm5(vec3(wp*vec2(2.2,2.6),uTime*.5)),r1=1.-abs(noise(vec3(wp*vec2(2.6,3.2),3.+uTime*.4))*2.-1.),r2=1.-abs(noise(vec3(wp*vec2(6.2,8.0)+4.,5.+uTime*.6))*2.-1.),r3=1.-abs(noise(vec3(wp*vec2(15.,20.)+8.,uTime))*2.-1.),web=pow(r1,5.)*.36+pow(r2,4.)*.38+pow(r3,3.)*.34;
      float fm=th*(.26+.55*smoothstep(-.28,.05,w.y))*(1.-.6*thin);fm=max(fm,smoothstep(.62-.52*q.z,.98-.50*q.z,lace*.66+web*.62)*smoothstep(.02,.25,q.z));fm=max(fm,smoothstep(.75,1.,q.z)*(.6+.6*lace));
      fm=max(fm,smoothstep(.02,.42,w.z)*smoothstep(.44,.80,lace*.66+web*.70)*.80);fm=max(fm,max(smoothstep(.45,1.1,w.x),smoothstep(-.6,-1.1,w.x))*smoothstep(.46,.84,lace*.66+web*.70)*.75);fm=max(fm,smoothstep(-.9,-2.6,w.z)*smoothstep(.30,.62,lace+.10));fm=max(fm,uK*smoothstep(.25,.6,lace));fm*=exp(-dist*.05);
      vec3 fc=vec3(.215,.250,.268)*(.42+.62*sat(n.y*.6+.5))*(.62+.75*lace)+uFl*.8*(.4+.6*lace)+vec3(.05,.16,.15)*thin*.8;col=mix(col,fc,sat(fm)*.94);
      // the gold line lies on this edge and lights the water beside it
      float on=q.w>1.5?step(q.w-2.,uHk.y):q.w>=0.?step(q.w,uHk.x):0.;col+=vec3(1.,.52,.18)*on*(exp(-w.z*w.z*160.)*.26+exp(-w.z*w.z*14.)*.05)*(.3+.9*fm+1.2*pow(1.-sat(dot(n,V)),2.))*br;
      vec3 far=sky(normalize(vec3(-V.x,.02,-V.z)));col=mix(col,far*.95,1.-exp(-max(dist-2.6,0.)*.24));
      float al=smoothstep(-1.35,-.85,w.x)*smoothstep(1.62,1.10,w.x)*smoothstep(.72,.46,w.z);gl_FragColor=vec4(col,al*smoothstep(.0,.12,uUp));}` });
  const wave = new THREE.Mesh(g, m); wave.frustumCulled = false; wave.renderOrder = 1;
  // spray: water torn off the lip by the wind, drops falling from its edge, and the burst when it lands
  const up = i => H[Math.min(H.length - 1, Math.floor(i * H.length))], jet = sparks(5200, `float life=.35+a.x*.75,ph=fract(t/life+a.y);float u=ph*life;float on=step(${T0.toFixed(3)},t-u)*step(t-u,${(T1 + .10).toFixed(3)});if(on<.5||ph>.97)return vec4(0.);vec3 o=vec3(b.x,b.y,-1.7*b.z*b.z+.02);float s=.35+1.2*a.z*a.z;vec3 v=vec3(.30+.95*a.w,.34+.50*a.x,.25*(a.y-.5))*s;if(b.w>.80){v=vec3(-.16*a.w,-.05,.12*(a.y-.5));}vec3 p=o+v*u+vec3(.55*u*u,-.95*u*u,0.);col=vec3(.42,.50,.54)*(.35+.65*a.z);size=.35+1.1*a.w*a.w;return vec4(p,smoothstep(0.,.06,ph)*smoothstep(1.,.55,ph));`, { width: .0022, streak: .012, seed: 17, maxLen: .2 });
  { const R = rng(4), b = jet.geometry.attributes.b.array; for (let i = 0; i < b.length / 4; i++) { const p = up(b[i * 4 + 3] > .80 ? R() * .10 : R() ** 1.3 * .85); b[i * 4] = p[0]; b[i * 4 + 1] = p[1]; } }
  const burst = sparks(4200, `float u=t-${(T1 + .02).toFixed(3)}-b.w*.22;float life=.5+a.x*.7;if(u<0.||u>life)return vec4(0.);float an=3.14159*(.08+.84*a.y);float s=.45+1.5*a.z*a.z;vec3 v=vec3(cos(an)*.95,sin(an)*1.15,.7*(b.z-.5))*s;vec3 p=vec3(-.12+.42*(b.x-.5),-.22,.05-.5*b.y)+v*u+vec3(.25*u*u,-1.35*u*u,0.);col=vec3(.46,.54,.58)*(.3+.7*a.w);size=.4+1.3*a.w*a.w;return vec4(p,smoothstep(life,life*.4,u));`, { width: .0026, streak: .014, seed: 23, maxLen: .25 });
  // soft banks of flying water
  const n = 46, mg = new THREE.InstancedBufferGeometry(), R = rng(9), f4 = f => new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: n }, (_, i) => f(i)).flat()), 4); mg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); mg.setIndex([0, 1, 2, 0, 2, 3]); mg.instanceCount = n;
  // o: origin + size, v: velocity + birth, m: life, strength, seed, kind
  const items = Array.from({ length: n }, (_, i) => { if (i < 22) { const p = up(.10 + .75 * R()), life = .55 + .5 * R(); return { o: [p[0] + .02, p[1] + .01, -.05 - 1.2 * R() ** 2, .085 + .10 * R()], v: [.34 + .3 * R(), .10 + .12 * R(), 0, T0 - .2 + (T1 + .1 - T0) * (i + R()) / 22], m: [life, .30, R() * 50, 0] }; } const a = Math.PI * (.05 + .9 * R()), s = .25 + .75 * R(); return { o: [-.10 + .55 * (R() - .5), -.24 + .06 * R(), .10 - .5 * R(), .16 + .20 * R()], v: [Math.cos(a) * s * .62, Math.sin(a) * s * .75, .1 * R(), T1 + .24 * R()], m: [.75 + .75 * R(), .80, R() * 50, 1] }; });
  mg.setAttribute('o', f4(i => items[i].o)); mg.setAttribute('v', f4(i => items[i].v)); mg.setAttribute('m', f4(i => items[i].m));
  const mist = new THREE.Mesh(mg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: V, vertexShader: `attribute vec4 o,v,m;uniform float uTime;varying vec2 p;varying vec3 k;void main(){float u=uTime-v.w,f=u/m.x;if(f<=0.||f>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}p=position.xy;k=vec3(m.y*smoothstep(0.,.16,f)*pow(1.-f,1.4),m.z,u);vec3 c=o.xyz+v.xyz*(1.-exp(-2.2*u))/2.2*1.6+vec3(0.,m.w>.5?-.10*u*u:0.,0.);vec4 q=viewMatrix*vec4(c,1.);q.xy+=position.xy*o.w*(1.+1.7*f);gl_Position=projectionMatrix*q;}`,
    fragmentShader: `precision highp sampler3D;uniform sampler3D uNoise;uniform vec3 uFl;varying vec2 p;varying vec3 k;${FN}void main(){float r=length(p);if(r>1.)discard;float n=fbm5(vec3(p*1.5+vec2(-k.z*.8,-k.z*.5),k.y+k.z*.5));float a=smoothstep(1.,.15,r)*smoothstep(.30,.72,n+.18*(1.-r))*k.x;gl_FragColor=vec4((vec3(.200,.232,.250)*(.55+.9*n)+uFl*.6)*(.75+.35*p.y),a);}` })); mist.frustumCulled = false; mist.renderOrder = 2; jet.renderOrder = burst.renderOrder = 3;
  return { parts: [wave, mist, jet, burst], update(t) { const d = ss(T1 + .02, T1 + .62, t); V.uTime.value = t; V.uK.value = ss(T1, T1 + .5, t); V.uUp.value = 1 - d; V.uHk.value.set(progress('hookL', t), progress('hookU', t)); wave.visible = d < .999; mist.visible = t < T1 + 1.8; jet.visible = t < T1 + 1; burst.visible = t > T1 && t < T1 + 1.5; jet.material.uniforms.t.value = burst.material.uniforms.t.value = t; return 1 - d; } };
}
