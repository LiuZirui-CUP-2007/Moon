import * as THREE from 'three';
import { CUT, soft } from '../timeline.js';
import { CL, CR, RR, framed, toFrame, headLight, rig } from '../path.js';
import { V3, glow, mergeGeometries, toCreasedNormals } from '../lib.js';
// Two wind turbines on a ridge above a sea of cloud, at sunrise.  Their blade tips run exactly along the two circles.
// 1 unit = 100 m.  The world is tipped towards the lens by TILT, so the line can stay centred while we look down on the clouds.
const K = 2, TILT = .185, SUN = [.34, .085, -1];
const frag = /* glsl */`
uniform vec3 uHead,uSun;uniform float uP;uniform vec4 uBase;
const float DECK=-2.05;
const mat3 TI=mat3(1.,0.,0., 0.,CT,-ST, 0.,ST,CT); // seal axes -> world axes
float n2(vec2 p){return noise(vec3(p,.5));}
float ridge(vec2 p){float a=.5,s=0.,w=1.;for(int i=0;i<4;i++){float n=1.-abs(n2(p+float(i)*17.)*2.-1.);n*=n;s+=a*n*w;w=sat(n*1.6);p=mat2(.8,.6,-.6,.8)*p*2.07;a*=.48;}return s;}
// the knoll the turbines stand on; everything else is range upon range sinking into the cloud
float lump(vec2 p,vec2 c,float h,vec2 r){vec2 d=(p-c)/r;return h-dot(d,d)/(1.+.35*length(d));}
float knoll(vec2 p){p+=.22*(vec2(n2(p*.9+3.),n2(p*.9+13.))-.5);float h=lump(p,vec2(-.25,-.45),-1.03,vec2(2.5,2.0));h=-smin(-h,-lump(p,vec2(1.75,-1.15),-1.12,vec2(2.1,1.7)),.35);h=-smin(-h,-lump(p,vec2(-2.35,-.2),-1.36,vec2(1.7,1.8)),.35);h=-smin(-h,-lump(p,vec2(3.9,-.6),-1.55,vec2(1.9,2.)),.4);
  return h+.16*(n2(p*1.7)-.5)*smoothstep(.25,.9,min(length(p-vec2(-.38,-.1)),length(p-vec2(.5,-1.2))))+.05*(n2(p*4.3)-.5);}
float land(vec2 p){float far=smoothstep(-3.,-9.,p.y);float h=-4.6;if(far>0.)h+=far*(3.95*ridge(p*.085+vec2(3.1,1.7))+.5*ridge(p*.31+5.)-.25*smoothstep(10.,60.,-p.y));if(dot(p,p)>90.)return h; // the knolls end long before this
  float k=knoll(p);float k2=lump(p,vec2(-2.5,1.35),-1.02,vec2(1.5,1.3))+.22*(n2(p*1.6+9.)-.5);float k3=lump(p,vec2(2.7,1.1),-1.22,vec2(1.6,1.3))+.2*(n2(p*1.5+29.)-.5);
  return max(h,max(k,max(k2,k3)));}
// conifers: one cone per cell
float trees(vec2 p,out float id){vec2 g=p/.052,c=floor(g);float h=0.,thin=.35+.65*smoothstep(.25,.31,n2(p*1.9+40.));id=0.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 q=c+vec2(i,j);vec3 r=h13(dot(q,vec2(1.,57.31)));float H=.045+.060*r.z*r.z+.03*r.x;H*=thin;vec2 w=(q+.5)*.052;H*=.06+.94*smoothstep(.10,.24,min(length(w-uBase.xy),length(w-uBase.zw)));float d=length(g-q-.5-.42*(r.xy-.5)*2.)*.052;float v=H*(1.-d/(.016+.20*H));if(v>h){h=v;id=r.x;}}return h;}
float map(vec2 p,float near,out float tr,out float id){float h=land(p);tr=0.;id=0.;if(near>.5&&h>-3.){tr=trees(p,id);}return h+tr;}
float high(vec3 p,float near){float h=land(p.xz);if(near<.5||h<=-3.)return h;if(p.y-h>.20)return h+.14;float a;return h+trees(p.xz,a);}
vec3 sky(vec3 d){float s=max(dot(d,uSun),0.),h=d.y;vec3 c=mix(vec3(.92,.34,.12),vec3(.30,.18,.22),smoothstep(-.02,.11,h));c=mix(c,vec3(.045,.070,.145),smoothstep(.07,.32,h));c*=.55+.45*smoothstep(-.6,.9,dot(normalize(d.xz),normalize(uSun.xz)));
  if(h>.004){vec2 q=d.xz/(h+.10);float n=fbm5(vec3(q*vec2(.85,2.3)+vec2(uTime*.24,uTime*.05),2.));float m=smoothstep(.46,.72,n)*smoothstep(.005,.06,h);c=mix(c,mix(vec3(.10,.09,.13),vec3(1.25,.50,.22),smoothstep(.80,.46,n)*(.35+.65*pow(s,3.)))*.85,m*.75);}
  c+=vec3(1.,.55,.22)*(pow(s,18.)*.20+pow(s,160.)*.42)+vec3(1.,.80,.48)*(smoothstep(.99982,.99993,s)*9.+pow(s,2600.)*1.6);return c;}
float cdens(vec3 p,int o){float h=(p.y-DECK);vec3 q=p*vec3(.42,.95,.42)+uTime*vec3(.50,-.085,.13);float roll=n2(p.xz*.13+vec2(uTime*.16,uTime*.04+2.))-.5,cut=.40+(h-roll*1.05+.05)*.52;if(cut>1.02)return 0.;float n=noise(q)*.55;if(n+.47<cut)return 0.;n+=noise(q*2.13+7.)*.27;if(n+.2<cut)return 0.;if(o>2&&n<cut+.29)n+=noise(q*4.7+vec3(uTime*.45,0.,3.))*.13+noise(q*10.1)*.065;else n+=.0975;
  return sat((n-cut)*3.6);}
void main(){
  vec3 ro=TI*uCam,rd=TI*rayDir();vec3 roS=uCam,rdS=rayDir();
  // ground
  float t=.6,tT=1e3;float tr,id;bool hit=false;float pt=t;
  for(int i=0;i<110;i++){vec3 p=ro+rd*t;float near=step(t,9.);float d=p.y-high(p,near);if(d<.0012*t){hit=true;break;}pt=t;t+=clamp(d*(near>.5?.42:.55),.006*t,3.+.05*t);if(t>95.||(p.y>.9&&rd.y>0.))break;}
  if(hit){float a=pt,b=t;for(int i=0;i<5;i++){float m=.5*(a+b);vec3 p=ro+rd*m;if(p.y-map(p.xz,step(m,9.),tr,id)<.0008*m)b=m;else a=m;}t=b;tT=t;}
  vec3 bg=sky(rd),col=bg;vec3 haze=mix(vec3(.080,.095,.165),vec3(.95,.40,.17)*.62,pow(sat(dot(rd,uSun)*.5+.5),7.));
  if(hit){vec3 p=ro+rd*t;float near=step(t,9.);float e=max(.006,.0022*t);float a,b,h0=map(p.xz,near,tr,id);vec3 n=normalize(vec3(h0-map(p.xz+vec2(e,0.),near,a,b),e,h0-map(p.xz+vec2(0.,e),near,a,b)));
    float w=fbm3(vec3(p.xz*4.,1.));vec3 alb=near>.5?mix(vec3(.014,.026,.016),vec3(.050,.052,.020),id*.75*w+.2*smoothstep(.0,.10,tr)):vec3(.028,.038,.040);
    float dif=sat(dot(n,uSun)*.8+.2),up=n.y*.5+.5;col=alb*(vec3(.36,.42,.62)*up*1.5+vec3(1.,.50,.22)*dif*4.2+vec3(1.,.55,.25)*.5*pow(1.-sat(-dot(n,rd)),3.));
    col+=alb*vec3(1.,.52,.18)*uP*2.2/(1.+18.*dot(p-uHead,p-uHead));
    col*=near>.5?.45+.75*smoothstep(.0,.055,tr):1.;col=mix(col,haze*.75,1.-exp(-max(t-3.5,0.)*.034));}
  else{t=95.;}
  // the sea of cloud, lit from behind
  float top=DECK+.95,bot=DECK-1.4;float t0=ro.y>top?(rd.y<0.?(ro.y-top)/-rd.y:1e3):0.,t1=rd.y<0.?(ro.y-bot)/-rd.y:1e3;t1=min(t1,min(tT,95.));float T=1.;vec3 F=vec3(0.);
  if(t0<t1){const int N=44;float j=ign(gl_FragCoord.xy+fract(uTime*3.1)*61.);float L0=log(max(t0,.5)),L1=log(max(t1,.51));float g=pow(sat(dot(rd,uSun)),5.);float pr=max(t0,.5);
    for(int i=0;i<N;i++){float tt=exp(mix(L0,L1,(float(i)+j)/float(N)));float dt=tt-pr;pr=tt;vec3 p=ro+rd*tt;float d=cdens(p,tt<30.?5:2);d*=smoothstep(0.,.5,tT-tt);if(d<.004)continue;
      float s=.55*cdens(p+uSun*.22+vec3(0.,.14,0.),tt<16.?5:2)+.45*cdens(p+uSun*.62+vec3(0.,.30,0.),2);float lit=exp(-s*3.4)*(.35+.65*smoothstep(-1.1,.55,p.y-DECK));vec3 c=mix(vec3(.040,.052,.098),vec3(.125,.125,.195),smoothstep(-.9,.6,p.y-DECK))+vec3(1.,.43,.18)*lit*lit*(.95+1.6*g);
      c+=vec3(1.,.52,.18)*uP*.16/(1.+5.*dot(p-uHead,p-uHead));c=mix(c,haze,1.-exp(-tt*.020));float al=1.-exp(-d*dt*3.4);F+=T*al*c;T*=1.-al;if(T<.02)break;}}
  col=col*T+F;outColor=vec4(col,1.);if(hit)writeDepth(roS+rdS*t);else gl_FragDepth=.99999;
}`.replaceAll('CT', Math.cos(TILT).toFixed(6)).replaceAll('ST', Math.sin(TILT).toFixed(6));
// one blade: round root, wide shoulder, long taper, twist; unit length along +y, seen face-on from +z, leading edge towards +x
function bladeGeo() {
  const nR = 44, nC = 28, pos = [], idx = [], { lerp, smoothstep: sm } = THREE.MathUtils, chord = r => r < .045 ? .034 : r < .20 ? lerp(.034, .084, sm(r, .045, .20)) : .084 * Math.pow(1 - (r - .20) / .81, .82) + .008;
  for (let i = 0; i <= nR; i++) {
    const r = .02 + .98 * (i / nR) ** 1.05, c = chord(r) * (r > .985 ? .55 : 1), round = 1 - sm(r, .04, .19), tw = .34 * (1 - r) ** 2.2 + .03, bend = .030 * r * r;
    for (let j = 0; j < nC; j++) { const a = j / nC * Math.PI * 2, x01 = .5 + .5 * Math.cos(a), foil = .78 * (.2969 * Math.sqrt(x01) - .126 * x01 - .3516 * x01 ** 2 + .2843 * x01 ** 3 - .1036 * x01 ** 4), ty = round * .5 * Math.abs(Math.sin(a)) + (1 - round) * foil * 1.15, x = (lerp(.32, .5, round) - x01) * c, z = Math.sign(Math.sin(a)) * ty * c; pos.push(x * Math.cos(tw) - z * Math.sin(tw), r, x * Math.sin(tw) + z * Math.cos(tw) + bend); }
  }
  for (let i = 0; i < nR; i++) for (let j = 0; j < nC; j++) { const a = i * nC + j, b = i * nC + (j + 1) % nC, c = a + nC, d = b + nC; idx.push(a, c, b, b, c, d); } const tip = pos.length / 3; pos.push(0, 1.0, .030); for (let j = 0; j < nC; j++) idx.push(nR * nC + j, tip, nR * nC + (j + 1) % nC);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export function windScene(E) {
  const frame = { K }, sun = V3(...SUN).normalize(), h = V3(0, 0, 0), X = V3(1, 0, 0), sunS = sun.clone().applyAxisAngle(X, TILT);
  const march = E.march(frag, { uHead: { value: V3(0, 0, 0) }, uSun: { value: sun }, uP: { value: 0 }, uBase: { value: new THREE.Vector4(9, 9, 9, 9) } }), scene = new THREE.Scene(), R = RR * K;
  const white = new THREE.MeshPhysicalMaterial({ color: 0xdfe3e8, roughness: .34, metalness: 0, clearcoat: .5, clearcoatRoughness: .3, side: THREE.DoubleSide }), grey = new THREE.MeshStandardMaterial({ color: 0x8d949e, roughness: .5, metalness: .2 }), blade = bladeGeo(), rotors = [];
  const D0 = rig(CUT.wind + .5).dist * K;
  for (const [c, dz, ph] of [[CL, 0, 0], [CR, -1.05, .62]]) {
    const G = new THREE.Group(); scene.add(G); const rot = new THREE.Group(), s = R; G.add(rot);
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(blade, white); b.scale.setScalar(s); b.rotation.z = i * Math.PI * 2 / 3; rot.add(b); }
    const spin = new THREE.Mesh(new THREE.SphereGeometry(.080 * s, 48, 32).scale(1, 1, 1.25), white); spin.position.z = .018; rot.add(spin); const ring = new THREE.Mesh(new THREE.TorusGeometry(.079 * s, .006 * s, 8, 64), grey); ring.position.z = .004; rot.add(ring);
    const nac = new THREE.Mesh(toCreasedNormals(new THREE.CapsuleGeometry(.075 * s, .26 * s, 12, 32).rotateX(Math.PI / 2).toNonIndexed(), .8), white); nac.position.z = -.22 * s; G.add(nac);
    const H = 1.35, tw = new THREE.Mesh(new THREE.CylinderGeometry(.036 * s, .078 * s, H, 48, 1), white); tw.position.set(0, -H / 2 - .02, -.17 * s); G.add(tw); const bands = [.30, .62, .9].map(u => { const g = new THREE.TorusGeometry((.036 + .042 * u) * s * 1.012, .0022 * s, 6, 48); g.rotateX(Math.PI / 2); g.translate(0, -u * H, -.17 * s); return g; }); G.add(new THREE.Mesh(mergeGeometries(bands), grey));
    const lamp = glow(.10, [5, .35, .12]); lamp.position.set(0, .10 * s, -.30 * s); G.add(lamp);
    // the light each tip leaves behind: a ribbon on the circle itself, brightest at the tip
    const tr = new THREE.Mesh(new THREE.RingGeometry(R * .80, R * 1.10, 256, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { a: { value: 0 }, k: { value: 1 }, R: { value: R } }, vertexShader: `varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p;uniform float a,k,R;void main(){float r=length(p)/R,th=atan(p.y,p.x)-a-1.5707963;float u=mod(th,2.0943951)/2.0943951;float w=mix(.007,.0022,u);float d=abs(r-1.);float core=exp(-d*d/(w*w)),halo=exp(-d*30.)*.10;float veil=smoothstep(.80,1.,r)*step(r,1.)*.035;float f=pow(1.-u,2.2)*smoothstep(0.,.012,u+.008);gl_FragColor=vec4(mix(vec3(1.,.46,.14),vec3(1.,.86,.62),f*f)*((core*1.7+halo)*f*(1.2+2.6*f*f)+veil*f)*k,1.);}` })); tr.position.z = .030 * s; tr.renderOrder = 5; G.add(tr);
    const tips = [0, 1, 2].map(() => { const q = glow(.15, [3.2, 1.9, .8]); q.renderOrder = 6; G.add(q); return q; });
    rotors.push({ G, rot, tr, tips, c, dz, ph });
  }
  const key1 = new THREE.DirectionalLight(0xffb070, 3.4); key1.position.copy(sunS).multiplyScalar(10); const front = new THREE.DirectionalLight(0xd6e2ff, 1.9); front.position.set(-4, 3.5, 6); const warm = new THREE.DirectionalLight(0xffc9a0, .55); warm.position.set(5, 1, 4); scene.add(key1, front, warm, new THREE.HemisphereLight(0x8fa3cc, 0xc98a63, .85)); const orbL = new THREE.PointLight(0xffa348, .5, 3, 1.6); scene.add(orbL);
  return {
    name: 'wind', march, scene, msaa: true, camera: framed(frame, CUT.wind),
    update(T, t) {
      // the turbines pick up the spin of the machine before them and settle
      const a = -(3.1 * T + 1.5 * (1 - Math.exp(-Math.max(T + .3, 0) * 2.6))), cam = rig(t).pos.multiplyScalar(K), k = .8 + .5 * soft(t, 6);
      for (const o of rotors) { // hubs sit on the line of sight through the circle's centre, whatever their distance
        const f = (D0 - o.dz) / D0, p = V3(o.c[0] * K, o.c[1] * K, 0); o.G.position.copy(p.sub(cam).multiplyScalar(f).add(cam)); o.G.scale.setScalar(f); const th = a + o.ph; o.rot.rotation.z = th; o.tr.material.uniforms.a.value = th; o.tr.material.uniforms.k.value = k;
        o.tips.forEach((q, i) => { const b = th + Math.PI / 2 + i * Math.PI * 2 / 3; q.position.set(Math.cos(b) * R, Math.sin(b) * R, .03 * R); q.material.uniforms.k.value = .55 * k; });
      }
      // where each tower meets the hill, in world axes, so the forest leaves a clearing there
      const b = rotors.map(o => V3(o.G.position.x, -1.12, o.G.position.z - .10 * o.G.scale.x).applyAxisAngle(X, -TILT)); march.uniforms.uBase.value.set(b[0].x, b[0].z, b[1].x, b[1].z);
      toFrame(frame, headLight(t, h), orbL.position); orbL.position.z = .25; march.uniforms.uHead.value.copy(orbL.position).applyAxisAngle(X, -TILT); march.uniforms.uP.value = .6 + .5 * soft(t, 7);
    }
  };
}
