import * as THREE from 'three';
import { BEAT, CUT, bar, kick, lerp, ss } from '../timeline.js';
import { STROKES, R_IN, R_OUT, flightAt, framed, rig } from '../path.js';
import { V3, glow, rng, studio } from '../lib.js';
import { ONF, plantGeos, instance, lampField, toShapes } from '../plant.js';
// A city laid out around the emblem line: the strokes are its boulevards, the two rings its ring roads, the lettering floats over the moat.
// Every light is keyed by its distance from the nearest boulevard, so the city wakes outwards from the line.
// The camera then drops into those streets behind a runner of light, and on the way out the city turns into the seal: towers sink into red
// enamel and the boulevards fill with gold, again from the line outwards.
export function cityScene(E, A) {
  const SCALE = 100, REACH = 150, scene = new THREE.Scene(), R = rng(77), fogC = new THREE.Color(.016, .0125, .013); scene.fog = new THREE.FogExp2(fogC, .0021);
  scene.environment = studio(E, [[0, 9, 0, 14, 14, .16, .24, .42], [-9, 2, 0, 12, 1.2, 1.5, .8, .35], [9, 1, 2, 12, .8, .9, .5, .25], [0, 1, -9, 14, .7, .5, .55, .7]], [.01, .016, .03]);
  const U = { uS: { value: 0 }, uS2: { value: 0 }, uKill: { value: 1 }, uTm: { value: 0 }, uPul: { value: 0 }, uFar: { value: 0 }, uFog: { value: 0 }, tP: { value: A.pathd }, uM: { value: -1 }, uHead: { value: V3(0, -99, 0) }, uRun: { value: 0 }, uNear: { value: 0 }, uHit: { value: new THREE.Vector4(0, 0, 0, 0) } };
  const { bld } = plantGeos();
  // facades: dark masses, individually lit windows, light spilling up from the street
  const block = new THREE.ShaderMaterial({ uniforms: { ...U, fc: { value: fogC } }, vertexShader: `attribute vec2 iS;uniform float uM;varying float vM;varying vec2 vI;varying vec3 l,n,w;void main(){vI=iS;n=normal;vM=smoothstep(0.,.42,uM-iS.x-.12*iS.y);vec3 sc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));l=position*sc;vec4 q=instanceMatrix*vec4(position,1.);q.y*=1.-vM*vM*.998;w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}`,
    fragmentShader: `varying float vM;varying vec2 vI;varying vec3 l,n,w;uniform float uTm,uFog,uRun;uniform vec3 fc,uHead;uniform vec4 uHit;${ONF}float hh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    void main(){float on=onf(vI.x)*mix(.30,1.,exp(-vI.x*2.6)),up=1.-abs(n.y);vec3 V=normalize(cameraPosition-w);vec3 c=mix(vec3(.0035,.0045,.0075),vec3(.010,.013,.021),step(.5,n.y))*(1.+.6*step(.5,n.z));
      float cool=step(.90,vI.y);vec3 hue=mix(vec3(1.,.52,.18),vec3(1.,.70,.38),fract(vI.y*7.3));hue=mix(hue,vec3(.55,.80,1.),cool);
      vec2 g=vec2(abs(n.x)>.5?l.z:l.x,l.y)*vec2(1.9,1.7);vec2 id=floor(g),f=fract(g);float fw=max(fwidth(g.x),fwidth(g.y));float h=hh(id+floor(vI.y*991.)+vec2(abs(n.x)*37.,0.));float lit=smoothstep(.60,.64,h);float so=clamp(fw*1.6,.03,.14);float a=smoothstep(.14-so,.14+so,f.x)*smoothstep(.86+so,.86-so,f.x)*smoothstep(.22-so,.22+so,f.y)*smoothstep(.82+so,.82-so,f.y);
      // close up a window has a frame, a ceiling light and somebody's blinds
      float det=smoothstep(.22,.04,fw);float bl=hh(id*3.1+vI.y*13.);a*=mix(1.,(.30+1.25*pow(f.y,1.6))*(1.-.85*smoothstep(.035,.015,abs(f.x-.5)))*(1.-.75*step(.55,bl)*step(1.25-bl*.75,f.y))*(.75+.5*hh(floor(g*vec2(6.,4.))+id)),det);
      float win=mix(a*lit*(.35+3.4*pow(hh(id*1.7+vI.y*77.),3.)),.10,smoothstep(.30,.80,fw));c+=hue*win*up*on*2.0;c+=vec3(1.,.46,.13)*exp(-max(w.y,0.)*1.15)*up*.42*on;
      float edge=max(abs(l.x),0.);c+=(vec3(1.,.55,.22)*.022+hue*.05*step(.93,fract(vI.y*31.7)))*step(.5,n.y)*on;
      vec3 hv=uHead-w;float hd=dot(hv,hv);c+=vec3(1.,.56,.20)*uRun*(.25+.75*max(dot(n,hv)/sqrt(hd+.01),0.))*(.55+.45*step(.12,fract(l.y*1.7)))*2.6/(3.+hd*.16);
      float wr=length(w.xz-uHit.xy)-uHit.z;c+=(vec3(1.,.50,.16)*(.035+.34*exp(-w.y*.30))+c*2.4)*uHit.w*exp(-wr*wr*(wr>0.?.10:.006));
      c=mix(c,vec3(.115,.0065,.0075)*(1.+.9*step(.5,n.y))+c*vec3(1.,.22,.06)*.7,smoothstep(0.,.6,vM));
      float d=length(w-cameraPosition),fo=1.-exp(-d*d*uFog*uFog);gl_FragColor=vec4(mix(c,mix(fc*(.25+.75*min(on,1.)),vec3(.020,.0022,.0026),vM),fo),1.);}` }), conc = block, glass = block, tall = block, steel = block;
  // distance to the nearest boulevard, in metres-ish (100 = emblem radius)
  const P = []; for (const k of ['larc', 'rarc', 'hookL', 'hookU', 'lleg', 'rleg', 'base']) for (const [i, q] of STROKES[k][2].entries()) if (i % 3 === 0) P.push(q[0] * SCALE, -q[1] * SCALE);
  const line = (x, z) => { let m = 1e9; for (let i = 0; i < P.length; i += 2) { const a = P[i] - x, b = P[i + 1] - z, d = a * a + b * b; if (d < m) m = d; } return Math.sqrt(m); };
  const F = []; for (let t = bar(13) + 2 * BEAT; t < bar(16) + .5 * BEAT; t += .02) { const q = flightAt(t); F.push(q[0] * SCALE, -q[1] * SCALE); }
  const fly = (x, z) => { let m = 1e9; for (let i = 0; i < F.length; i += 2) { const a = F[i] - x, b = F[i + 1] - z, d = a * a + b * b; if (d < m) m = d; } return Math.sqrt(m); };
  const sets = { bld: [bld, conc, []], off: [bld, glass, []], tall: [bld, tall, []], cap: [bld, steel, []] }, lamps = [], WARM = [1, .50, .15], NEUT = [1, .74, .42], COOL = [.55, .82, 1], RED = [1, .06, .02], lamp = (x, y, z, c, size, s, k = 1) => lamps.push(x, y, z, c[0] * k, c[1] * k, c[2] * k, size, s);
  const put = (k, x, z, sx, sy, sz, s) => sets[k][2].push([x, z, 0, sx, sy, sz, s, R()]);
  // ---- blocks: streets every 5.2, avenues every 26; lots avoid the boulevards, the ring roads and the moat
  const PITCH = 5.2;
  for (let i = -46; i <= 46; i++) for (let j = -44; j <= 38; j++) {
    const cx = (i + .5) * PITCH, cz = (j + .5) * PITCH, r = Math.hypot(cx, cz); if (Math.abs(cz) > 200) continue; const park = Math.sin(i * 12.9898 + j * 78.233) * 43758.5; if (park - Math.floor(park) > .955) continue;
    const near = r < 70 ? line(cx, cz) : r; const core = Math.exp(-((cx * cx + cz * cz) / 5200)); const n = r < 125 ? 2 : 1;
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      const w = PITCH * .82 / n, x = cx + (a - (n - 1) / 2) * w, z = cz + (b - (n - 1) / 2) * w, rr = Math.hypot(x, z), d = r < 70 ? line(x, z) : near, df = Math.abs(x + (z < 0 ? -11 : 11)) < 22 ? fly(x, z) : 99; if (df < 1.75 + w * .5 || d < 2.3 + w * .5 || Math.abs(rr - R_IN * SCALE) < 2.6 + w * .4 || Math.abs(rr - R_OUT * SCALE) < 2.8 + w * .4 || (rr > 73 && rr < 97)) continue;
      const s = Math.min(1.45, Math.min(d, Math.abs(rr - R_IN * SCALE) + 26, Math.abs(rr - R_OUT * SCALE) + 40) / REACH + R() * .02), q = R(), far = rr > 105; let h = .8 + 2.6 * R() ** 2 + (q > .80 ? 3 + 5 * R() : 0) * (far ? .8 : 1) + core * 2.5 * R(); if (q > .985 && !(d < 6)) h += 7 + 8 * R(); if (df < 17 && r < 72) h += (1 - df / 17) * (3.5 + 11 * R() ** 1.6); else if (df < 9 && r > 95) h = Math.min(h, 1.4 + df * .5); const f = .70 + .24 * R(), g = .70 + .24 * R(), k = h > 9 ? 'tall' : h > 4 ? 'off' : 'bld';
      put(k, x, z, w * f, h, w * g, s); if (h > 5) put('cap', x, z, w * f * .45, h + .5, w * g * .45, s); if (h > 9) lamp(x, h + .8, z, RED, .42, s, 2); if (R() < .55) lamp(x + (R() - .5) * w, .5 + R() * h * .6, z + w * .5, R() < .16 ? COOL : R() < .5 ? NEUT : WARM, .20, s, .9);
    }
  }
  // ---- lamps down both sides of every boulevard and ring road
  for (const k of ['larc', 'rarc', 'hookL', 'hookU', 'lleg', 'rleg', 'base', 'inner', 'outer']) { const q = STROKES[k][2], L = STROKES[k].len * SCALE, n = Math.round(L / 1.5), o = k === 'inner' || k === 'outer' ? 1.9 : 1.6; for (let i = 0; i < n; i++) { const u = i / n * (q.length - 1), a = Math.floor(u), f = u - a, b = Math.min(q.length - 1, a + 1), dx = q[b][0] - q[a][0], dy = q[b][1] - q[a][1], l = Math.hypot(dx, dy) || 1, x = (q[a][0] + dx * f) * SCALE, z = -(q[a][1] + dy * f) * SCALE; for (const s of [-o, o]) lamp(x + dy / l * s, 1, z + dx / l * s, WARM, .24, 0, 1.5); } }
  instance(scene, sets, 0); scene.add(lampField(lamps, U, 0)); E.stats = { lamps: lamps.length / 8 };
  // ---- ground: street grid, traffic, the moat between the ring roads
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { ...U, tN: { value: E.noise }, fc: { value: fogC } }, vertexShader: `varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: `precision highp sampler3D;varying vec3 w;uniform sampler2D tP;uniform sampler3D tN;uniform float uTm,uFog,uPul,uM,uRun,uNear;uniform vec3 fc,uHead;uniform vec4 uHit;${ONF}
    float ns(vec3 p){vec3 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return texture(tN,(i+f+.5)/32.).x;}float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    // one road direction: lamp-lit surface plus two streams of traffic
    vec3 road(float across,float along,float wd,float id,float aw){float e=abs(across);float m=smoothstep(wd+aw,wd-aw,e);float pool=.5+.5*cos(along*2.4);vec3 c=vec3(1.,.50,.16)*(.34+.42*pool*pool*smoothstep(1.2,.2,aw))*exp(-e*e/(wd*wd)*.8);
      float dir=across>0.?1.:-1.;float x=along*.42+dir*uTm*(1.3+h1(vec2(id,dir)))*1.5;float car=step(.55,h1(vec2(floor(x),id+dir*7.)))*smoothstep(.5,.1,abs(fract(x)-.5))*smoothstep(wd*.5,0.,abs(e-wd*.45));c+=(dir>0.?vec3(1.,.90,.70):vec3(1.,.07,.02))*car*2.6*smoothstep(1.6,.3,aw);return c*m;}
    void main(){vec2 p=vec2(w.x,w.z);float d=length(w-cameraPosition);float aw=fwidth(p.x)+fwidth(p.y);float r=length(p);
      vec2 q=vec2(p.x,-p.y)/150.+.5;float ld=60.;if(all(lessThan(abs(q-.5),vec2(.49)))){float k=texture(tP,q).r;ld=k*k*60.;}
      float dr=min(abs(r-RI),abs(r-RO));float s=min(ld<59.?ld:r,min(abs(r-RI)+26.,abs(r-RO)+40.))/150.;s=min(s,1.45);float on=onf(s)*mix(.34,1.15,exp(-s*2.6));
      vec2 g=p/5.2;vec2 c=floor(g+.5),f=(g-c)*5.2;bvec2 av=lessThan(abs(mod(c+2.5,5.)-2.5),vec2(.25));
      vec3 col=vec3(.0045,.0045,.006);vec3 e=vec3(0.);bool moat=r>73.&&r<97.;
      if(!moat){e+=road(f.x,p.y,av.x?.95:.42,c.x,aw)*(av.x?1.3:.62);e+=road(f.y,p.x,av.y?.95:.42,c.y+91.,aw)*(av.y?1.3:.62);e+=vec3(1.,.46,.14)*.055*(.4+ns(vec3(p*.35,1.)));}
      else {vec3 v=normalize(w-cameraPosition);float n1=ns(vec3(p*vec2(.9,.9),uTm*.8)),n2=ns(vec3(p*2.3,uTm*1.2));col=vec3(.0015,.0035,.006)+vec3(.02,.035,.06)*pow(1.+v.y,3.);e+=vec3(1.,.46,.13)*(exp(-(r-73.)*.32)+exp(-(97.-r)*.32))*(.25+1.2*pow(n1*n2*2.,1.5))*.55;}
      float a=atan(p.y,p.x)*r;e+=road(r-RI,a,1.5,3.,aw)*1.7*step(abs(r-RI),2.2)+road(r-RO,a,1.7,9.,aw)*1.7*step(abs(r-RO),2.4);if(ld<3.)e=mix(e,vec3(1.,.52,.17)*(.7+.5*exp(-ld*ld)),smoothstep(2.4+aw,1.6-min(aw,1.),ld))+vec3(1.,.8,.5)*exp(-ld*ld*3.)*.5;
      e+=vec3(1.,.45,.12)*.10*exp(-ld*.16);col+=e*on*(.85+.4*uPul);vec3 hv=uHead-w;float hd=dot(hv,hv);col+=vec3(1.,.56,.20)*uRun*1.5/(3.+hd*.22);
      float wr=length(w.xz-uHit.xy)-uHit.z;col+=(vec3(1.,.50,.16)*.30+col*2.)*uHit.w*exp(-wr*wr*(wr>0.?.10:.006));
      // turning to enamel and gold
      float m=smoothstep(0.,.42,uM-s);if(m>0.){float ga=smoothstep(2.9+aw,2.1-min(aw,1.),ld)+smoothstep(1.9+aw,1.1,min(abs(r-RI),abs(r-RO)));vec3 en=r<RO?vec3(.150,.0078,.0092)*(1.25-.45*r/100.)*(.82+.18*cos(r*2.1+6.*sin(a*12./r))):vec3(.052,.0050,.0056)*exp(-(r-RO)*.006);en=mix(en,vec3(1.,.55,.17)*.62,min(ga,1.));col=mix(col,en+vec3(1.,.36,.10)*.9*m*(1.-m)*(1.-m),m);}
      float fo=1.-exp(-d*d*uFog*uFog);gl_FragColor=vec4(mix(col,fc*(.25+.75*min(on,1.)),fo*(1.-m)),1.);}`.replaceAll('RI', (R_IN * SCALE).toFixed(3)).replaceAll('RO', (R_OUT * SCALE).toFixed(3)) })); scene.add(ground);
  // ---- what only shows from inside: the sky, crisp boulevards, and a runner of light with its trail
  scene.add(Object.assign(new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { tN: { value: E.noise } }, vertexShader: `varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader: `precision highp sampler3D;varying vec3 d;uniform sampler3D tN;void main(){vec3 n=normalize(d);float h=max(n.y,0.);vec2 q=n.xz/(h+.12);float k=texture(tN,vec3(q*.9,1.)/32.).x*.6+texture(tN,vec3(q*2.3,5.)/32.).x*.4;vec3 c=mix(vec3(.085,.034,.014),vec3(.0050,.0075,.0165),smoothstep(0.,.42,h));c+=vec3(.055,.024,.012)*smoothstep(.42,.78,k)*exp(-h*4.);vec3 s=n*230.;float r=fract(sin(dot(floor(s),vec3(12.98,78.23,37.71)))*43758.54);c+=step(.9982,r)*smoothstep(.34,.0,length(fract(s)-.5))*.45*smoothstep(.12,.4,h);gl_FragColor=vec4(c,1.);}` })), { renderOrder: -1, frustumCulled: false }));
  const strip = (pts, hw, y) => { const pos = [], uv = [], ix = []; pts.forEach(([x, z, u, dx, dz], i) => { const l = Math.hypot(dx, dz) || 1; for (const k of [-1, 1]) { pos.push(x - dz / l * hw * k, y, z + dx / l * hw * k); uv.push(k, u); } if (i) { const o = i * 2; ix.push(o - 2, o - 1, o, o - 1, o + 1, o); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g; };
  const vs = `attribute vec2 q;varying vec2 v;varying vec3 w;void main(){v=q;w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`, roadM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U, tN: { value: E.noise } }, vertexShader: vs,
    fragmentShader: `precision highp sampler3D;varying vec2 v;varying vec3 w;uniform sampler3D tN;uniform float uTm,uNear,uRun,uM;uniform vec3 uHead;float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    void main(){float x=v.x*2.3,s=v.y,e=abs(x),fw=fwidth(x)+.01,fs=fwidth(s);float n=texture(tN,vec3(x*.9,s*.35,1.)/32.).x;vec3 c=vec3(.010,.0095,.011)*(.7+.6*n);
      float pool=.5+.5*cos(s*4.18879);c+=vec3(1.,.50,.17)*(.10+.30*pow(pool,3.)*smoothstep(3.,.4,fs))*exp(-pow(e-1.6,2.)*1.8)*(.6+.8*n);
      float line=smoothstep(.055+fw,.055-min(fw,.05),e);c+=vec3(1.,.66,.30)*(line*2.4+exp(-e*3.2)*.16);c+=vec3(1.,.56,.22)*smoothstep(.04+fw,.0,abs(e-2.05))*1.1;c+=vec3(.9,.8,.7)*.12*smoothstep(.03+fw,0.,abs(e-1.0))*step(.45,fract(s*.5));
      for(int i=0;i<2;i++){float lx=i==0?.55:1.5,sd=x>0.?1.:-1.;float a=s*.115-sd*uTm*(2.2+.5*float(i))+float(i)*3.7;float id=floor(a),f=fract(a);float on=step(.42,h1(vec2(id,float(i)+sd*7.)));float tail=smoothstep(0.,.06,f)*pow(1.-f,2.2);if(sd<0.)tail=smoothstep(1.,.94,f)*pow(f,2.2);float lat=smoothstep(.20+fw,.05,abs(e-lx-.14*sign(fract(e*50.)-.5)*0.));c+=(sd>0.?vec3(1.,.10,.03):vec3(1.,.88,.66))*on*tail*lat*1.5;}
      vec3 hv=uHead-w;float hd=dot(hv,hv);c+=vec3(1.,.60,.24)*uRun*(.9/(1.+hd*.20))*(.6+.8*n);float ed=smoothstep(1.,.93,abs(v.x));gl_FragColor=vec4(c,ed*uNear*(1.-smoothstep(0.,.4,uM)));}` });
  for (const k of ['larc', 'rarc', 'hookL', 'hookU', 'lleg', 'rleg', 'base']) { const q = STROKES[k][2]; let L = 0; const m = new THREE.Mesh(strip(q.map((p, i) => { const a = q[Math.max(0, i - 1)], b = q[Math.min(q.length - 1, i + 1)]; if (i) L += Math.hypot(p[0] - a[0], p[1] - a[1]) * SCALE; return [p[0] * SCALE, -p[1] * SCALE, L, b[0] - a[0], a[1] - b[1]]; }), 2.3, .04), roadM); m.frustumCulled = false; m.renderOrder = 1; scene.add(m); }
  const LEAD = .30, T0 = bar(13) + 2.2 * BEAT, T1 = bar(16) - .2 * BEAT, run = t => { const q = flightAt(t); return V3(q[0] * SCALE, 1.1, -q[1] * SCALE); }, tp = []; for (let t = T0; t <= T1 + 1e-6; t += .012) { const a = run(t), b = run(t + .01); tp.push([a.x, a.z, t, b.x - a.x, b.z - a.z]); }
  const trail = new THREE.Mesh(strip(tp, 1.5, .16), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...U, uL: { value: 0 } }, vertexShader: vs, fragmentShader: `varying vec2 v;uniform float uL,uRun;void main(){float a=uL-v.y;if(a<0.)discard;float e=abs(v.x)*1.5,f=fwidth(e);float k=exp(-a*2.6)*smoothstep(0.,.02,a);gl_FragColor=vec4((vec3(1.,.86,.58)*smoothstep(.16+f,.10,e)*5.+vec3(1.,.50,.16)*(exp(-e*4.5)*.9))*k*uRun*(1.-smoothstep(.9,1.,abs(v.x))),1.);}` })); trail.frustumCulled = false; trail.renderOrder = 2; scene.add(trail);
  // the lettering stands on the moat as walls of light; from high above the flat line takes over again
  const ink = new THREE.ExtrudeGeometry(toShapes([...A.seal.en, ...A.seal.cn].flatMap(l => l.s)), { depth: 1, bevelEnabled: false, curveSegments: 6 }); ink.scale(SCALE, SCALE, 1.5); ink.rotateX(-Math.PI / 2);
  const inkM = new THREE.ShaderMaterial({ transparent: true, uniforms: { ...U, uA: { value: 0 } }, vertexShader: `varying vec3 w,n;void main(){n=normal;w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`, fragmentShader: `varying vec3 w,n;uniform float uA,uPul;uniform vec4 uHit;void main(){float up=step(.5,n.y);vec3 c=mix(vec3(1.,.50,.17)*(.25+1.0*pow(clamp(w.y/1.5,0.,1.),2.)),vec3(1.,.76,.46)*1.02,up)*(1.+.4*uPul);gl_FragColor=vec4(c,uA);}` });
  const letters = new THREE.Mesh(ink, inkM); letters.frustumCulled = false; letters.renderOrder = 1; scene.add(letters);
  const runner = glow(9, [3.4, 1.9, .66]); runner.renderOrder = 3; scene.add(runner);
  scene.add(new THREE.HemisphereLight(0x35507c, 0x0b0705, .6)); const moon = new THREE.DirectionalLight(0x86a8dc, .6); moon.position.set(-50, 60, -80); scene.add(moon);
  return {
    name: 'city', scene, ao: 0, bg: 0x040304, camera: framed({ K: SCALE, flat: true }, CUT.city),
    update(T, t) {
      const z = rig(t).pos.z, low = 1 - ss(.10, .75, z), x = t - bar(15), on = ss(T0, T0 + .3, t) * (1 - ss(T1 - .45, T1 - .05, t)), h = run(Math.min(t + LEAD, T1)); // the runner stays a fixed moment ahead of the lens
      U.uTm.value = t; U.uPul.value = kick(t) * .8; U.uS.value = .03 + 1.5 * ss(-.34, .72, T) ** 1.4; U.uFar.value = .16 * (1 - low); U.uFog.value = lerp(.0021, .0052, low); U.uNear.value = low; U.uRun.value = on * (1 + .5 * kick(t, 7)); U.uHead.value.copy(h);
      runner.position.copy(h); runner.material.uniforms.k.value = on * (1 + .4 * kick(t, 7)); runner.visible = trail.visible = on > 0; trail.material.uniforms.uL.value = t + LEAD;
      { const k = 1 - ss(.7, 2.0, z); fogC.setRGB(lerp(.016, .062, k), lerp(.0125, .0262, k), lerp(.013, .0130, k)); } // near the ground the haze takes the colour of the horizon
      inkM.uniforms.uA.value = 1 - ss(.45, 1.5, z); letters.visible = z < 1.5;
      if (x > -.05) { const q = flightAt(bar(15) + LEAD); U.uHit.value.set(q[0] * SCALE, -q[1] * SCALE, 10 + 95 * Math.max(x, 0), ss(-.05, .06, x) * Math.exp(-Math.max(x, 0) * 2.4)); } else U.uHit.value.w = 0; // the drop: a wave of light runs through the streets
      U.uM.value = -.05 + 2.3 * ss(bar(16) + .18, CUT.seal - .14, t) ** 1.15; U.uKill.value = 1 - ss(CUT.form, CUT.seal - .3, t);
    }
  };
}
