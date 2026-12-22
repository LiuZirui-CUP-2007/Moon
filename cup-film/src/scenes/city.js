import * as THREE from 'three';
import { CUT, soft, ss } from '../timeline.js';
import { STROKES, R_IN, R_OUT, framed } from '../path.js';
import { rng, studio } from '../lib.js';
import { ONF, plantGeos, instance, lampField } from '../plant.js';
// A city laid out around the emblem line: the strokes are its boulevards, the two rings its ring roads, the lettering floats over the moat.
// Every light is keyed by its distance from the nearest boulevard, so the city wakes outwards from the line and goes dark back into it.
export function cityScene(E, A) {
  const SCALE = 100, REACH = 150, PITCH = 8.4, hash = (i, j) => { const v = Math.sin(i * 12.9898 + j * 78.233) * 43758.5; return v - Math.floor(v); }, scene = new THREE.Scene(), R = rng(77), fogC = new THREE.Color(.0115, .0120, .0185); scene.fog = new THREE.FogExp2(fogC, .0021);
  scene.environment = studio(E, [[0, 9, 0, 14, 14, .16, .24, .42], [-9, 2, 0, 12, 1.2, 1.5, .8, .35], [9, 1, 2, 12, .8, .9, .5, .25], [0, 1, -9, 14, .7, .5, .55, .7]], [.01, .016, .03]);
  const U = { uS: { value: 0 }, uS2: { value: 0 }, uKill: { value: 1 }, uTm: { value: 0 }, uPul: { value: 0 }, uFar: { value: 0 }, uFog: { value: 0 }, tP: { value: A.pathd } };
  const { bld } = plantGeos();
  // facades: dark masses, individually lit windows, light spilling up from the street
  const block = new THREE.ShaderMaterial({ uniforms: { ...U, fc: { value: fogC } }, vertexShader: `attribute vec2 iS;varying vec2 vI;varying vec3 l,n,w;varying float vH;void main(){vI=iS;n=normal;vec3 sc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));l=position*sc;vH=sc.y;vec4 q=instanceMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}`,
    fragmentShader: `varying vec2 vI;varying vec3 l,n,w;varying float vH;uniform float uTm,uFog;uniform vec3 fc;${ONF}float hh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    void main(){float on=onf(vI.x)*mix(.42,1.,exp(-vI.x*2.2)),up=1.-abs(n.y),r1=fract(vI.y*57.3),r2=fract(vI.y*131.7),r3=fract(vI.y*311.9);
      // the bulk of the house: moonlight from one side, the glow of the street climbing the other
      float side=abs(n.x)>.5?(n.x>0.?.30:1.):(n.z>0.?.62:.16);vec3 c=mix(vec3(.0230,.0340,.0580)*side,vec3(.0120,.0200,.0370)*(.45+1.2*r1),step(.5,n.y))*min(on*1.6,1.);
      c+=vec3(1.,.44,.13)*exp(-w.y*.30)*up*.36*on*(.5+.8*side);
      // windows: every house has its own colour, its own hours and its own rhythm
      float cool=step(.80,r2);vec3 hue=mix(mix(vec3(1.,.50,.17),vec3(1.,.74,.44),r1),vec3(.52,.78,1.),cool);
      vec2 g=vec2(abs(n.x)>.5?l.z:l.x,l.y)*mix(vec2(1.25,1.05),vec2(.62,1.25),step(.62,r3));vec2 id=floor(g),f=fract(g);float fw=max(fwidth(g.x),fwidth(g.y));float busy=mix(.18,.62,r3*r3+.25*cool);float q=hh(id+floor(vI.y*991.)+vec2(abs(n.x)*37.,0.));float lit=smoothstep(1.-busy,1.03-busy,q);float a=smoothstep(.10,.22,f.x)*smoothstep(.90,.78,f.x)*smoothstep(.16,.32,f.y)*smoothstep(.88,.72,f.y);
      float win=mix(a*lit*(.30+1.9*pow(hh(id*1.7+vI.y*77.),3.)),busy*.26,smoothstep(.35,.95,fw));c+=hue*win*up*on*1.15*(.55+.75*side);
      // lit parapets and a few crowned towers
      float top=smoothstep(.55,.10,vH-l.y)*up;c+=hue*top*on*(.10+1.5*step(.86,r1)*step(9.,vH));c+=hue*step(.93,r2)*step(9.,vH)*step(.5,n.y)*.10*on;
      float d=length(w-cameraPosition),fo=1.-exp(-d*d*uFog*uFog);gl_FragColor=vec4(mix(c,fc*(.25+.75*min(on,1.)),fo),1.);}` }), conc = block, glass = block, tall = block, steel = block;
  // distance to the nearest boulevard, in metres-ish (100 = emblem radius)
  const P = []; for (const k of ['larc', 'rarc', 'hookL', 'hookU', 'lleg', 'rleg', 'base']) for (const [i, q] of STROKES[k][2].entries()) if (i % 3 === 0) P.push(q[0] * SCALE, -q[1] * SCALE);
  const line = (x, z) => { let m = 1e9; for (let i = 0; i < P.length; i += 2) { const a = P[i] - x, b = P[i + 1] - z, d = a * a + b * b; if (d < m) m = d; } return Math.sqrt(m); };
  const sets = { bld: [bld, conc, []], off: [bld, glass, []], tall: [bld, tall, []], cap: [bld, steel, []] }, lamps = [], WARM = [1, .50, .15], NEUT = [1, .74, .42], COOL = [.55, .82, 1], RED = [1, .06, .02], lamp = (x, y, z, c, size, s, k = 1) => lamps.push(x, y, z, c[0] * k, c[1] * k, c[2] * k, size, s);
  const put = (k, x, z, sx, sy, sz, s) => sets[k][2].push([x, z, 0, sx, sy, sz, s, R()]);
  // ---- blocks: a street every PITCH, an avenue every third; lots avoid the boulevards, the ring roads and the moat.  Towers stand back from the
  // line so that nothing covers it when the lens leans over: the further from a boulevard, the taller a house may be.
  for (let i = -58; i <= 58; i++) for (let j = -56; j <= 25; j++) {
    const cx = (i + .5) * PITCH, cz = (j + .5) * PITCH, r = Math.hypot(cx, cz); if (Math.abs(cx) > 250 + Math.max(0, -cz) * .75) continue; if (hash(i, j) > .965) continue;
    const near = Math.min(r < 74 ? line(cx, cz) : 99, Math.abs(r - R_IN * SCALE), Math.abs(r - R_OUT * SCALE)), n = near < 7 ? 3 : R() < .46 ? 1 : 2, tilt = R();
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      const w = (PITCH - 1.9) / n, x = cx + (a - (n - 1) / 2) * w, z = cz + (b - (n - 1) / 2) * w, rr = Math.hypot(x, z), d = rr < 74 ? line(x, z) : rr, e = Math.min(d, Math.abs(rr - R_IN * SCALE), Math.abs(rr - R_OUT * SCALE)); if (d < 2.2 + w * .5 || Math.abs(rr - R_IN * SCALE) < 2.5 + w * .5 || Math.abs(rr - R_OUT * SCALE) < 2.7 + w * .5 || (rr > 73 && rr < 97)) continue;
      const s = Math.min(1.45, Math.min(d, Math.abs(rr - R_IN * SCALE) + 26, Math.abs(rr - R_OUT * SCALE) + 40) / REACH + R() * .02), q = R(), cap = 2.2 + .80 * e, up = rr > 100 ? 1.55 : 1.2; let h = n === 1 ? 9 + 27 * R() ** 1.7 : n === 2 ? 4 + 13 * R() ** 2 : 2 + 4 * R(); h = Math.min(h * up, cap * (.75 + .35 * R()));
      const f = n === 1 ? .62 + .30 * R() : .74 + .20 * R(), g = n === 1 ? .62 + .30 * R() : .74 + .20 * R(), k = h > 16 ? 'tall' : h > 7 ? 'off' : 'bld';
      if (h > 14 && tilt > .35) { put(k, x, z, w * f, h * .68, w * g, s); put('cap', x, z, w * f * .74, h * .90, w * g * .74, s); if (tilt > .7) put('cap', x, z, w * f * .44, h * 1.06, w * g * .44, s); } else put(k, x, z, w * f, h, w * g, s); if (h > 9 && tilt <= .35) put('cap', x + w * f * .1, z, w * f * .4, h + .8, w * g * .4, s);
      if (h > 24 && R() < .30) lamp(x, h * 1.07 + .6, z, RED, .46, s, 1.6);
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
      float dir=across>0.?1.:-1.;float x=along*.42+dir*uTm*(1.3+h1(vec2(id,dir)))*3.2;float car=step(.55,h1(vec2(floor(x),id+dir*7.)))*smoothstep(.5,.1,abs(fract(x)-.5))*smoothstep(wd*.5,0.,abs(e-wd*.45));c+=(dir>0.?vec3(1.,.90,.70):vec3(1.,.07,.02))*car*2.6*smoothstep(1.6,.3,aw);return c*m;}
    void main(){vec2 p=vec2(w.x,w.z);float d=length(w-cameraPosition);float aw=fwidth(p.x)+fwidth(p.y);float r=length(p);
      vec2 q=vec2(p.x,-p.y)/150.+.5;float ld=60.;if(all(lessThan(abs(q-.5),vec2(.49)))){float k=texture(tP,q).r;ld=k*k*60.;}
      float dr=min(abs(r-RI),abs(r-RO));float s=min(ld<59.?ld:r,min(abs(r-RI)+26.,abs(r-RO)+40.))/150.;s=min(s,1.45);float on=onf(s)*mix(.34,1.15,exp(-s*2.6));
      vec2 g=p/PITCH;vec2 c=floor(g+.5),f=(g-c)*PITCH;bvec2 av=lessThan(abs(mod(c+1.5,3.)-1.5),vec2(.25));
      vec3 col=vec3(.0045,.0045,.006);vec3 e=vec3(0.);bool moat=r>73.&&r<97.;
      if(!moat){float di=smoothstep(.30,.72,ns(vec3(p*.045,4.))*.65+ns(vec3(p*.13,9.))*.35);vec3 tint=mix(vec3(1.),vec3(.62,1.02,2.6),smoothstep(.62,.80,ns(vec3(p*.06,17.)))*.75);e+=road(f.x,p.y,av.x?1.35:.62,c.x,aw)*(av.x?2.1:.20+.75*di)*(av.x?vec3(1.):tint);e+=road(f.y,p.x,av.y?1.35:.62,c.y+91.,aw)*(av.y?2.1:.20+.75*di)*(av.y?vec3(1.):tint);e+=vec3(1.,.46,.14)*.050*di*(.4+ns(vec3(p*.35,1.)));}
      else {vec3 v=normalize(w-cameraPosition);float n1=ns(vec3(p*vec2(.9,.9),uTm*.8)),n2=ns(vec3(p*2.3,uTm*1.2));col=vec3(.0020,.0060,.0125)+vec3(.020,.050,.095)*pow(n1*n2*2.1,3.);e+=vec3(1.,.46,.13)*(exp(-(r-73.)*.32)+exp(-(97.-r)*.32))*(.25+1.2*pow(n1*n2*2.,1.5))*.55;}
      float a=atan(p.y,p.x)*r;e+=road(r-RI,a,1.5,3.,aw)*1.7*step(abs(r-RI),2.2)+road(r-RO,a,1.7,9.,aw)*1.7*step(abs(r-RO),2.4);if(ld<3.)e=mix(e,vec3(1.,.52,.17)*(.7+.5*exp(-ld*ld)),smoothstep(2.4+aw,1.6-min(aw,1.),ld))+vec3(1.,.8,.5)*exp(-ld*ld*3.)*.5;
      e+=vec3(1.,.45,.12)*.10*exp(-ld*.16);col+=e*on*(.85+.4*uPul);float fo=1.-exp(-d*d*uFog*uFog);gl_FragColor=vec4(mix(col,fc*(.25+.75*min(on,1.)),fo),1.);}`.replaceAll('PITCH', PITCH.toFixed(2)).replaceAll('RI', (R_IN * SCALE).toFixed(3)).replaceAll('RO', (R_OUT * SCALE).toFixed(3)) })); scene.add(ground);
  scene.add(new THREE.HemisphereLight(0x35507c, 0x0b0705, .6)); const moon = new THREE.DirectionalLight(0x86a8dc, .6); moon.position.set(-50, 60, -80); scene.add(moon);
  return {
    name: 'city', scene, ao: 0, shut: .4, bg: 0x040304, camera: framed({ K: SCALE, flat: true }, CUT.city),
    update(T, t) { const D = CUT.form - CUT.city; U.uTm.value = t; U.uPul.value = soft(t) * .8; U.uS.value = .03 + 1.5 * ss(-.05, .75, T) ** 1.4 - 1.55 * ss(D - .62, D - .06, T); U.uKill.value = 1 - ss(D - .12, D, T); U.uFar.value = .16; U.uFog.value = scene.fog.density = .0021; scene.environmentIntensity = 1 - ss(D - .5, D, T); }
  };
}
