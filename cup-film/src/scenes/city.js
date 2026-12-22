import * as THREE from 'three';
import { CUT, soft, ss } from '../timeline.js';
import { STROKES, R_IN, R_OUT, framed } from '../path.js';
import { rng, studio } from '../lib.js';
import { ONF, plantGeos, instance, lampField } from '../plant.js';
// A city laid out around the emblem line: the strokes are its boulevards, the two rings its ring roads, the lettering floats over the moat.
// Every light is keyed by its distance from the nearest boulevard, so the city wakes outwards from the line and goes dark back into it.
export function cityScene(E, A) {
  const SCALE = 100, REACH = 150, scene = new THREE.Scene(), R = rng(77), fogC = new THREE.Color(.016, .0125, .013); scene.fog = new THREE.FogExp2(fogC, .0021);
  scene.environment = studio(E, [[0, 9, 0, 14, 14, .16, .24, .42], [-9, 2, 0, 12, 1.2, 1.5, .8, .35], [9, 1, 2, 12, .8, .9, .5, .25], [0, 1, -9, 14, .7, .5, .55, .7]], [.01, .016, .03]);
  const U = { uS: { value: 0 }, uS2: { value: 0 }, uKill: { value: 1 }, uTm: { value: 0 }, uPul: { value: 0 }, uFar: { value: 0 }, uFog: { value: 0 }, tP: { value: A.pathd } };
  const { bld } = plantGeos();
  // facades: dark masses, individually lit windows, light spilling up from the street
  const block = new THREE.ShaderMaterial({ uniforms: { ...U, fc: { value: fogC } }, vertexShader: `attribute vec2 iS;varying vec2 vI;varying vec3 l,n,w;void main(){vI=iS;n=normal;vec3 sc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));l=position*sc;vec4 q=instanceMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}`,
    fragmentShader: `varying vec2 vI;varying vec3 l,n,w;uniform float uTm,uFog;uniform vec3 fc;${ONF}float hh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    void main(){float on=onf(vI.x)*mix(.30,1.,exp(-vI.x*2.6)),up=1.-abs(n.y);vec3 V=normalize(cameraPosition-w);vec3 c=mix(vec3(.0035,.0045,.0075),vec3(.010,.013,.021),step(.5,n.y))*(1.+.6*step(.5,n.z));
      float cool=step(.90,vI.y);vec3 hue=mix(vec3(1.,.52,.18),vec3(1.,.70,.38),fract(vI.y*7.3));hue=mix(hue,vec3(.55,.80,1.),cool);
      vec2 g=vec2(abs(n.x)>.5?l.z:l.x,l.y)*vec2(1.9,1.7);vec2 id=floor(g),f=fract(g);float fw=max(fwidth(g.x),fwidth(g.y));float h=hh(id+floor(vI.y*991.)+vec2(abs(n.x)*37.,0.));float lit=smoothstep(.60,.64,h);float a=smoothstep(.12,.26,f.x)*smoothstep(.88,.74,f.x)*smoothstep(.16,.32,f.y)*smoothstep(.86,.70,f.y);
      float win=mix(a*lit*(.35+3.4*pow(hh(id*1.7+vI.y*77.),3.)),.10,smoothstep(.30,.80,fw));c+=hue*win*up*on*2.0;c+=vec3(1.,.46,.13)*exp(-w.y*1.15)*up*.42*on;
      float edge=max(abs(l.x),0.);c+=(vec3(.011,.022,.044)*(.35+1.3*fract(vI.y*57.3))+hue*.16*step(.95,fract(vI.y*31.7)))*step(.5,n.y)*min(on,1.);
      float d=length(w-cameraPosition),fo=1.-exp(-d*d*uFog*uFog);gl_FragColor=vec4(mix(c,fc*(.25+.75*min(on,1.)),fo),1.);}` }), conc = block, glass = block, tall = block, steel = block;
  // distance to the nearest boulevard, in metres-ish (100 = emblem radius)
  const P = []; for (const k of ['larc', 'rarc', 'hookL', 'hookU', 'lleg', 'rleg', 'base']) for (const [i, q] of STROKES[k][2].entries()) if (i % 3 === 0) P.push(q[0] * SCALE, -q[1] * SCALE);
  const line = (x, z) => { let m = 1e9; for (let i = 0; i < P.length; i += 2) { const a = P[i] - x, b = P[i + 1] - z, d = a * a + b * b; if (d < m) m = d; } return Math.sqrt(m); };
  const sets = { bld: [bld, conc, []], off: [bld, glass, []], tall: [bld, tall, []], cap: [bld, steel, []] }, lamps = [], WARM = [1, .50, .15], NEUT = [1, .74, .42], COOL = [.55, .82, 1], RED = [1, .06, .02], lamp = (x, y, z, c, size, s, k = 1) => lamps.push(x, y, z, c[0] * k, c[1] * k, c[2] * k, size, s);
  const put = (k, x, z, sx, sy, sz, s) => sets[k][2].push([x, z, 0, sx, sy, sz, s, R()]);
  // ---- blocks: streets every 5.2, avenues every 26; lots avoid the boulevards, the ring roads and the moat
  const PITCH = 5.2;
  for (let i = -46; i <= 46; i++) for (let j = -44; j <= 38; j++) {
    const cx = (i + .5) * PITCH, cz = (j + .5) * PITCH, r = Math.hypot(cx, cz); if (Math.abs(cz) > 200) continue; const park = Math.sin(i * 12.9898 + j * 78.233) * 43758.5; if (park - Math.floor(park) > .955) continue;
    const near = r < 70 ? line(cx, cz) : r; const core = Math.exp(-((cx * cx + cz * cz) / 5200)); const n = r < 125 ? 2 : 1;
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      const w = PITCH * .82 / n, x = cx + (a - (n - 1) / 2) * w, z = cz + (b - (n - 1) / 2) * w, rr = Math.hypot(x, z), d = r < 70 ? line(x, z) : near; if (d < 2.3 + w * .5 || Math.abs(rr - R_IN * SCALE) < 2.6 + w * .4 || Math.abs(rr - R_OUT * SCALE) < 2.8 + w * .4 || (rr > 73 && rr < 97)) continue;
      const s = Math.min(1.45, Math.min(d, Math.abs(rr - R_IN * SCALE) + 26, Math.abs(rr - R_OUT * SCALE) + 40) / REACH + R() * .02), q = R(), far = rr > 105; let h = .8 + 2.6 * R() ** 2 + (q > .80 ? 3 + 5 * R() : 0) * (far ? .8 : 1) + core * 2.5 * R(); if (q > .985 && !(d < 6)) h += 7 + 8 * R(); const f = .70 + .24 * R(), g = .70 + .24 * R(), k = h > 9 ? 'tall' : h > 4 ? 'off' : 'bld';
      put(k, x, z, w * f, h, w * g, s); if (h > 5) put('cap', x, z, w * f * .45, h + .5, w * g * .45, s); if (h > 9) lamp(x, h + .8, z, RED, .42, s, 2); if (R() < .55) lamp(x + (R() - .5) * w, .5 + R() * h * .6, z + w * .5, R() < .16 ? COOL : R() < .5 ? NEUT : WARM, .20, s, .9);
    }
  }
  // ---- lamps down both sides of every boulevard and ring road
  for (const k of ['larc', 'rarc', 'hookL', 'hookU', 'lleg', 'rleg', 'base', 'inner', 'outer']) { const q = STROKES[k][2], L = STROKES[k].len * SCALE, n = Math.round(L / 1.5), o = k === 'inner' || k === 'outer' ? 1.9 : 1.6; for (let i = 0; i < n; i++) { const u = i / n * (q.length - 1), a = Math.floor(u), f = u - a, b = Math.min(q.length - 1, a + 1), dx = q[b][0] - q[a][0], dy = q[b][1] - q[a][1], l = Math.hypot(dx, dy) || 1, x = (q[a][0] + dx * f) * SCALE, z = -(q[a][1] + dy * f) * SCALE; for (const s of [-o, o]) lamp(x + dy / l * s, 1, z + dx / l * s, WARM, .24, 0, 1.5); } }
  instance(scene, sets, 0); scene.add(lampField(lamps, U, 0)); E.stats = { lamps: lamps.length / 8 };
  // ---- ground: street grid, traffic, the moat between the ring roads
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { ...U, tN: { value: E.noise }, fc: { value: fogC } }, vertexShader: `varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: `precision highp sampler3D;varying vec3 w;uniform sampler2D tP;uniform sampler3D tN;uniform float uTm,uFog,uPul;uniform vec3 fc;${ONF}
    float ns(vec3 p){vec3 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return texture(tN,(i+f+.5)/32.).x;}float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    // one road direction: lamp-lit surface plus two streams of traffic
    vec3 road(float across,float along,float wd,float id,float aw){float e=abs(across);float m=smoothstep(wd+aw,wd-aw,e);float pool=.5+.5*cos(along*2.4);vec3 c=vec3(1.,.50,.16)*(.34+.42*pool*pool*smoothstep(1.2,.2,aw))*exp(-e*e/(wd*wd)*.8);
      float dir=across>0.?1.:-1.;float x=along*.42+dir*uTm*(1.3+h1(vec2(id,dir)))*1.5;float car=step(.55,h1(vec2(floor(x),id+dir*7.)))*smoothstep(.5,.1,abs(fract(x)-.5))*smoothstep(wd*.5,0.,abs(e-wd*.45));c+=(dir>0.?vec3(1.,.90,.70):vec3(1.,.07,.02))*car*2.6*smoothstep(1.6,.3,aw);return c*m;}
    void main(){vec2 p=vec2(w.x,w.z);float d=length(w-cameraPosition);float aw=fwidth(p.x)+fwidth(p.y);float r=length(p);
      vec2 q=vec2(p.x,-p.y)/150.+.5;float ld=60.;if(all(lessThan(abs(q-.5),vec2(.49)))){float k=texture(tP,q).r;ld=k*k*60.;}
      float dr=min(abs(r-RI),abs(r-RO));float s=min(ld<59.?ld:r,min(abs(r-RI)+26.,abs(r-RO)+40.))/150.;s=min(s,1.45);float on=onf(s)*mix(.34,1.15,exp(-s*2.6));
      vec2 g=p/5.2;vec2 c=floor(g+.5),f=(g-c)*5.2;bvec2 av=lessThan(abs(mod(c+2.5,5.)-2.5),vec2(.25));
      vec3 col=vec3(.0045,.0045,.006);vec3 e=vec3(0.);bool moat=r>73.&&r<97.;
      if(!moat){float di=smoothstep(.30,.72,ns(vec3(p*.045,4.))*.65+ns(vec3(p*.13,9.))*.35);vec3 tint=mix(vec3(1.),vec3(.62,1.02,2.6),smoothstep(.62,.80,ns(vec3(p*.06,17.)))*.75);e+=road(f.x,p.y,av.x?1.05:.42,c.x,aw)*(av.x?2.1:.20+.75*di)*(av.x?vec3(1.):tint);e+=road(f.y,p.x,av.y?1.05:.42,c.y+91.,aw)*(av.y?2.1:.20+.75*di)*(av.y?vec3(1.):tint);e+=vec3(1.,.46,.14)*.050*di*(.4+ns(vec3(p*.35,1.)));}
      else {vec3 v=normalize(w-cameraPosition);float n1=ns(vec3(p*vec2(.9,.9),uTm*.8)),n2=ns(vec3(p*2.3,uTm*1.2));col=vec3(.0020,.0060,.0125)+vec3(.020,.050,.095)*pow(n1*n2*2.1,3.);e+=vec3(1.,.46,.13)*(exp(-(r-73.)*.32)+exp(-(97.-r)*.32))*(.25+1.2*pow(n1*n2*2.,1.5))*.55;}
      float a=atan(p.y,p.x)*r;e+=road(r-RI,a,1.5,3.,aw)*1.7*step(abs(r-RI),2.2)+road(r-RO,a,1.7,9.,aw)*1.7*step(abs(r-RO),2.4);if(ld<3.)e=mix(e,vec3(1.,.52,.17)*(.7+.5*exp(-ld*ld)),smoothstep(2.4+aw,1.6-min(aw,1.),ld))+vec3(1.,.8,.5)*exp(-ld*ld*3.)*.5;
      e+=vec3(1.,.45,.12)*.10*exp(-ld*.16);col+=e*on*(.85+.4*uPul);float fo=1.-exp(-d*d*uFog*uFog);gl_FragColor=vec4(mix(col,fc*(.25+.75*min(on,1.)),fo),1.);}`.replaceAll('RI', (R_IN * SCALE).toFixed(3)).replaceAll('RO', (R_OUT * SCALE).toFixed(3)) })); scene.add(ground);
  scene.add(new THREE.HemisphereLight(0x35507c, 0x0b0705, .6)); const moon = new THREE.DirectionalLight(0x86a8dc, .6); moon.position.set(-50, 60, -80); scene.add(moon);
  return {
    name: 'city', scene, ao: 0, bg: 0x040304, camera: framed({ K: SCALE, flat: true }, CUT.city),
    update(T, t) { const D = CUT.form - CUT.city; U.uTm.value = t; U.uPul.value = soft(t) * .8; U.uS.value = .03 + 1.5 * ss(-.05, .75, T) ** 1.4 - 1.55 * ss(D - .62, D - .06, T); U.uKill.value = 1 - ss(D - .12, D, T); U.uFar.value = .16; U.uFog.value = scene.fog.density = .0021; scene.environmentIntensity = 1 - ss(D - .5, D, T); }
  };
}
