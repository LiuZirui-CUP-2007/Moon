import * as THREE from 'three';
import { CUT, soft } from '../timeline.js';
import { CL, CR, RR, STROKES, framed, toFrame, headLight, progress } from '../path.js';
import { PATHG } from '../glsl.js';
import { V3, mergeGeometries } from '../lib.js';
// Noon over the open sea, straight down.  The emblem's left curve is the spine of a crescent island; its right curve is the wake of a yacht
// that comes round the northern horn, runs three quarters of a circle and slips into the lagoon.
const v2 = c => `vec2(${c[0].toFixed(4)},${c[1].toFixed(4)})`, A0 = Math.atan2(.28111 - CL[1], -.11 - CL[0]), SPAN = Math.PI * 1.5 - A0, TH0 = Math.atan2(.25996 - CR[1], .18013 - CR[0]), TH1 = Math.atan2(-.22234 - CR[1], .114 - CR[0]);
const frag = PATHG + /* glsl */`
uniform vec3 uHead;uniform float uPul,uL,uV;uniform vec4 uBo;                            // yacht: stern position and heading; uL = how far along its course it is, uV = speed
const vec2 cL=${v2(CL)},cR=${v2(CR)};const float R=${RR.toFixed(4)},A0=${A0.toFixed(4)},SPAN=${SPAN.toFixed(4)};
const vec3 SUN=normalize(vec3(-.52,.50,.62));
float n2(vec2 p){return noise(vec3(p,.5));}
float f3(vec2 p){return fbm3(vec3(p,3.7));}
float f5(vec2 p){return fbm5(vec3(p,1.3));}
// signed distance to the shore of the crescent, <0 on land; s runs 0..1 from horn to horn
float shore(vec2 p,out float s,out float r){vec2 q=p-cL+(vec2(f3(p*6.5+2.),f3(p*6.5+31.))-.5)*.075;r=length(q);float a=mod(atan(q.y,q.x)-A0,2.*PI);s=a/SPAN;
  float tip=min(length(q-R*vec2(cos(A0),sin(A0))),length(q-R*vec2(0.,-1.)));float w=.070*pow(sin(PI*sat(s)),.55)*(.50+.95*n2(vec2(s*8.5,2.)));
  float d=s<1.?abs(r-R-.004)-w:tip;return d+.030*(f5(p*17.)-.5)+.006*(n2(p*130.)-.5);}
float landH(vec2 p){float s,r;float d=shore(p,s,r);if(d>0.)return 0.;float up=smoothstep(.0,.060,-d-.006);float rd_=1.-abs(f5(p*15.+4.)*2.-1.),r2=1.-abs(f3(p*44.+9.)*2.-1.);return up*(.010+.066*rd_*rd_*rd_+.016*r2*r2+.006*f3(p*110.));}
float zf(vec2 p){return landH(p);}
// course of the yacht: straight in, round the circle clockwise, out into the lagoon.  returns (distance along it, sideways offset)
const float TH0=${TH0.toFixed(4)},TH1=(${TH1.toFixed(4)}),LEN=${((TH0 - TH1) * RR).toFixed(5)};
vec2 course(vec2 p){vec2 q=p-cR;float th=atan(q.y,q.x);if(th>2.6)th-=2.*PI;vec2 a=q-R*vec2(cos(TH0),sin(TH0)),ta=vec2(sin(TH0),-cos(TH0)),na=vec2(cos(TH0),sin(TH0));vec2 b=q-R*vec2(cos(TH1),sin(TH1)),tb=vec2(sin(TH1),-cos(TH1)),nb=vec2(cos(TH1),sin(TH1));
  float xa=dot(a,ta),xb=dot(b,tb);if(xa<0.&&abs(dot(a,na)-xa*xa*1.6)<.14&&q.y>0.)return vec2(xa,dot(a,na)-xa*xa*1.6);if(xb>0.&&q.y<0.&&abs(dot(b,nb))<.14)return vec2(LEN+xb,dot(b,nb)-xb*xb*1.1);
  float x=(TH0-th)*R;return x<0.||x>LEN?vec2(99.,9.):vec2(x,length(q)-R);}
// the swell: three trains of long waves, sharp at the crest
float roll(vec2 p){vec2 q=p+.050*(vec2(n2(p*2.6),n2(p*2.6+7.))-.5);float b=sin(dot(q,vec2(47.,-11.))+uTime*5.1+1.),c=sin(dot(q,vec2(38.,-70.))+uTime*6.6+2.);return .52*pow(.5+.5*sin(dot(q,vec2(24.,-19.))+uTime*3.5),2.2)+.30*pow(.5+.5*b,1.8)+.18*(.5+.5*c);}
float depth(vec2 p,float d,float s,float r){
  float u5=f5(p*8.5+vec2(f3(p*4.),f3(p*4.+7.))*2.5);float out_=.05+9.*pow(sat((d+.075*(u5-.52)+.002)/(.12+.30*f3(p*3.3+40.))),1.25)+.42*smoothstep(.54,.66,f5(p*26.+2.))*smoothstep(.02,.05,d);                                             // the reef slope on the outside
  float lag=.16+.85*pow(sat(1.-(R-r)/R),.0)*.0+.34*f3(p*7.+3.)-.20*smoothstep(.55,.72,f5(p*18.+2.));lag=mix(.05,lag,smoothstep(.0,.045,d));  // the lagoon the island holds in its arm
  float in_=smoothstep(.03,-.05,r-R)*smoothstep(.10,-.16,p.x-cL.x-.05+.06*(f3(p*8.)-.5));return mix(out_,lag,in_);}
vec2 slope(vec2 p,float px){vec2 s=vec2(0.);float a=1.;vec2 q=p*92.+vec2(n2(p*5.3),n2(p*5.3+11.))*9.;q=mat2(.87,.5,-.5,.87)*q;float t=uTime*.75;
  for(int i=0;i<5;i++){float k=92.*exp2(float(i)*1.25);float fade=smoothstep(.9,.15,px*k);if(fade<=0.)break;vec3 u=vec3(q,t+float(i)*9.);float c=noise(u);s+=vec2(noise(u+vec3(.35,0.,0.))-c,noise(u+vec3(0.,.35,0.))-c)*a*fade;q=mat2(.8,.6,-.6,.8)*q*2.378+vec2(t*.6,0.);t*=1.35;a*=.92;}
  return s*.50;}
const float C0=.44,C1=.60;
float cdens(vec3 p,int o){vec2 q=p.xy+vec2(uTime*.060,uTime*.024);float cover=.720-.195*smoothstep(.70,1.6,length((p.xy-vec2(.02,.03))*vec2(.80,1.15)));float h=(p.z-C0)/(C1-C0);float base=f3(q*2.6+11.);if(base<cover-.09)return 0.;float d=base*.62+.38*(o>3?fbm5(vec3(q*11.,p.z*13.+uTime*.22)):fbm3(vec3(q*11.,p.z*13.+uTime*.22)))+.045;d-=cover+.26*pow(abs(h-.18)*1.15,1.5);return sat(d*9.);}
// what the hull leaves behind it: x = foam, y = water full of air
vec2 wake(vec2 p,float px){vec2 c=course(p);float s=uL-c.x,l=c.y,al=abs(l);if(s<-.10)return vec2(0.);s=max(s,0.);float old=exp(-s*1.15)*exp(min(c.x,0.)*9.);
  float n1=f5(p*62.+vec2(uTime*.10,0.)),n2_=1.-abs(noise(vec3(p*170.,uTime*.5))*2.-1.),n3=n2(vec2(s*70.-uTime*2.,l*160.));
  float w=.0058+.0165*(1.-exp(-s*4.2))+.0045*(n1-.5);float in_=smoothstep(w+.004,w-.004,al);
  float wash=in_*smoothstep(-.002,.010,uL-c.x)*(exp(-s*10.)*1.25+old*(.20+.95*smoothstep(.42,.70,n1*.62+n2_*.36)));                    // churned water behind the screws
  float rim=exp(-pow((al-w*.98)/(.0026+.004*s),2.))*(.35+.8*smoothstep(.38,.62,n1))*old*step(.004,uL-c.x);                              // the ragged edge of it
  float s2=uL+.078-c.x;float arm=.0055+s2*.250;float ar=0.;if(s2>0.){float x=(al-arm)/(.0024+.018*s2);ar=exp(-x*x)*exp(-s2*6.2)*(.55+.45*sin(s2*235.-al*240.))*(.45+.8*n1);ar+=.30*exp(-x*x*.25)*exp(-s2*9.)*smoothstep(.5,.8,n2_);}  // the spreading V
  return vec2(sat(wash+rim*.8+ar*1.15*uV),(in_*.85+.25*smoothstep(w*2.6,w,al))*old*smoothstep(-.004,.012,uL-c.x));}
void main(){
  vec3 ro=uCam,rd=rayDir();float t=-ro.z/rd.z;for(int i=0;i<6;i++){vec2 p=(ro+rd*t).xy;t=mix(t,(zf(p)-ro.z)/rd.z,.85);}
  vec3 P=ro+rd*t;vec2 p=P.xy;float px=t*uTanFov*2./uRes.y;float s_,r_;float d=shore(p,s_,r_);
  // cloud shadow
  float cs;{vec2 q=p+SUN.xy/SUN.z*(C0+.04)+vec2(uTime*.060,uTime*.024);cs=.8*smoothstep(-.05,.16,fbm5(vec3(q*2.6+11.,3.7))-.720+.195*smoothstep(.70,1.6,length((q-vec2(.02,.03))*vec2(.80,1.15))));}float sh=1.-.50*smoothstep(.0,.9,cs);vec3 v=-rd,hv=normalize(v+SUN);vec3 col;
  // ---- water
  vec2 sl=slope(p,px);float open_=smoothstep(.0,.16,d)*(.55+.9*n2(p*2.1+uTime*.12)),sw=roll(p);sl+=vec2(roll(p+vec2(.004,0.))-sw,roll(p+vec2(0.,.004))-sw)/.004*.0105*open_;float dp=depth(p+(rd.xy/-rd.z*.012-sl*.006),d,s_,r_);
  vec3 sand=vec3(.88,.80,.62)*(.66+.55*f5(p*48.));sand=mix(sand,vec3(.20,.21,.13),.72*smoothstep(.44,.62,f5(p*21.+4.))*smoothstep(.008,.04,d));
  vec3 ab=vec3(3.3,.42,.22);col=sand*exp(-ab*dp)*1.10;
  vec3 deep=mix(vec3(.0090,.088,.150),vec3(.0190,.158,.232),smoothstep(.25,.75,f5(p*1.7+vec2(uTime*.02,0.))))*(.90+.20*f3(vec2(p.x*7.+p.y*3.,p.y*26.-p.x*11.))),teal=vec3(.030,.360,.370);
  col+=deep*(1.-exp(-dp*.80))+teal*(1.-exp(-dp*2.6))*exp(-dp*.50)*.80;
  col*=1.+.34*(sw-.42)*open_;col+=vec3(.012,.095,.105)*smoothstep(.62,.98,sw)*open_*.55;
  vec2 wk=wake(p,px);col=mix(col,vec3(.110,.480,.500),sat(wk.y)*.62);
  vec3 n=normalize(vec3(-sl*(1.-.55*sat(wk.y)),1.));
  float F=.02+.98*pow(1.-sat(dot(n,v)),5.);col=mix(col,vec3(.36,.58,.86),F);float nh=sat(dot(n,hv));
  col+=vec3(1.,.96,.86)*(pow(nh,700.)*2.6+pow(nh,140.)*.36+pow(nh,26.)*.040)*(1.-.6*sat(wk.y));
  col*=.80+.34*sat(dot(n,SUN)*1.5);col*=sh;
  // foam: the wake, breakers on the reef, a few white horses
  float foam=wk.x;
  float ln=f5(p*95.+uTime*.25);float surf=exp(-pow((d-.030-.075*pow(f3(p*4.6+60.),1.5)-.005*sin(uTime*.9+7.*n2(p*5.)))/.0055,2.))*smoothstep(.36,.60,f3(p*7.+70.))*step(R-.02,r_+.3*step(1.,s_))*smoothstep(-.12,.02,r_-R);foam+=surf*smoothstep(.40,.64,ln+.06)*.9;
  foam+=smoothstep(.010,.0,abs(d-.003-.003*sin(uTime*1.3+p.x*30.)))*.55*smoothstep(.3,.6,ln+.12);
  for(int i=0;i<3;i++){float u=fract(uTime*.36+float(i)/3.+.55*n2(p*2.3+5.));float at=.062*(1.-u)*(1.-u)+.002;float x=(d-at)/(.0020+.0032*u);float lip=exp(-x*x)*1.0+.45*step(0.,x)*exp(-x*.33)*smoothstep(.42,.62,ln);foam+=lip*sin(PI*sqrt(u))*smoothstep(.30,.55,ln*.6+.45*n2(p*24.+float(i)*9.))*.85*smoothstep(-.05,.03,r_-R+.05*step(.5,u));}
  float cap=smoothstep(.66,.80,f5(vec2(p.x*.86+p.y*.5,p.y*.86-p.x*.5)*vec2(120.,310.)+vec2(uTime*2.2,uTime*.7)))*smoothstep(.40,.95,sw)*smoothstep(.40,.62,f3(p*5.+3.))*smoothstep(.14,.28,d)*(1.-sat(wk.y));foam+=cap*.42;
  col=mix(col,vec3(.93,.95,.96)*(.30+.62*sh)*(.72+.34*sat(dot(n,SUN)*1.3)),sat(foam)*.94);
  // ---- the island: jungle on an old crater rim, pale beaches
  if(d<.012){float ee=max(.0016,px);float h=landH(p);vec3 ln3=normalize(vec3(h-landH(p+vec2(ee,0.)),h-landH(p+vec2(0.,ee)),ee*1.15));float hs=0.;for(int i=1;i<6;i++){float q=.007*float(i);hs=max(hs,(landH(p+SUN.xy*q*1.38)-h)/(q*1.25));}
    float dif=sat(dot(ln3,SUN))*mix(.35,1.,smoothstep(1.25,.70,hs));float tr=f5(p*150.);vec3 leaf=mix(vec3(.022,.085,.022),vec3(.105,.205,.045),tr*tr*1.6+.25*f3(p*30.));vec3 rock=vec3(.20,.165,.125)*(.6+.8*tr);
    vec3 a=mix(leaf,rock,smoothstep(.38,.20,ln3.z)*.6);float inner=smoothstep(.006,-.010,r_-R)*.010;a=mix(vec3(.90,.80,.60)*(.85+.25*tr),a,smoothstep(.007,.013+inner,-d+.004*(tr-.5)));
    vec3 lc=a*(vec3(1.,.95,.85)*dif*1.35+vec3(.30,.44,.50)*1.05)*sh;col=mix(col,lc,smoothstep(.0012,-.0012,d));}
  // the yacht's shadow on the water
  {vec2 q=p-uBo.xy+SUN.xy/SUN.z*.011;q=vec2(dot(q,uBo.zw),dot(q,vec2(-uBo.w,uBo.z)))-vec2(.049,0.);float hb=.0106*(1.-pow(sat((q.x+.008)/.058),2.6));float sd=max(abs(q.x)-.049,abs(q.y)-hb);col*=1.-.62*smoothstep(.0022,-.0010,sd);}
  // the pen
  vec3 hl=vec3(uHead.xy-p,.05);col+=(col*.8+.05)*vec3(1.,.62,.24)*(.020/(dot(hl,hl)+.010))*(1.+.4*uPul);col*=1.-.30*sat(lineGlow(p,.03));   // the water under the line dims a little so the line reads in daylight
  col+=vec3(1.,.50,.17)*lineGlow(p,.03)*.07;
  // cloud between the lens and the sea
  float a0=(C1-ro.z)/rd.z,a1=(C0-ro.z)/rd.z;const int N=14;float st=(a1-a0)/float(N),T=1.;vec3 Fc=vec3(0.);float j=ign(gl_FragCoord.xy+fract(uTime*3.1)*61.);
  for(int i=0;i<N;i++){vec3 q=ro+rd*(a0+st*(float(i)+j));float c=cdens(q,5);if(c<.01)continue;float l=cdens(q+SUN*.045,3)*.6+cdens(q+SUN*.10,3)*.5;float lit=exp(-l*1.9);vec3 cc=vec3(.36,.45,.58)*(.62+.5*(q.z-C0)/(C1-C0))+vec3(1.02,.98,.92)*lit*.95;float al=1.-exp(-c*st*46.);Fc+=T*al*cc;T*=1.-al;if(T<.02)break;}
  col=col*T+Fc;col*=1.-.16*smoothstep(1.1,2.3,length(p-vec2(-.3,.25)));
  outColor=vec4(max(col,0.),1.);writeDepth(P);
}`;
// seventy metres of white boat, one unit long here, bow along +x
function yacht() {
  const half = (x, k = 1) => k * (x > -.10 ? .105 * (1 - ((x + .10) / .60) ** 2.6) : .086 + .019 * Math.sin((x + .5) / .4 * Math.PI / 2)), outline = (x0, x1, k, inset = 0) => { const a = []; for (let i = 0; i <= 40; i++) { const x = x0 + (x1 - x0) * (1 - (1 - i / 40) ** 1.5); a.push([x, Math.max(.0015, half(x, k) - inset)]); } return [...a, ...a.slice().reverse().map(([x, y]) => [x, -y])]; };
  const cabin = (x0, x1, w, n = 2.4) => { const a = []; for (let i = 0; i <= 24; i++) { const u = i / 24, x = x0 + (x1 - x0) * u; a.push([x, w * (u < .5 ? 1 : (1 - ((u - .5) / .5) ** n * .72))]); } return [...a, ...a.slice().reverse().map(([x, y]) => [x, -y])]; };
  const parts = {}, put = (k, pts, z0, z1, b = .004) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), g = new THREE.ExtrudeGeometry(s, { depth: z1 - z0 - b, bevelEnabled: b > 0, bevelSize: b * .8, bevelThickness: b, bevelSegments: 2 }); g.translate(0, 0, z0); g.deleteAttribute('uv'); (parts[k] ??= []).push(g.index ? g.toNonIndexed() : g); }, rect = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  put('white', outline(-.5, .5, 1), 0, .070, .006); put('teak', outline(-.485, -.255, 1, .014), .070, .078, 0); put('teak', outline(.20, .455, 1, .016), .070, .077, 0); put('white', rect(-.535, -.495, -.070, .070), .0, .022, .002);
  put('glass', cabin(-.27, .215, .080), .076, .112, .002); put('white', cabin(-.315, .185, .084), .112, .124, .003); put('teak', rect(-.305, -.215, -.068, .068), .124, .130, 0);
  put('glass', cabin(-.205, .105, .060), .130, .158, .002); put('white', cabin(-.235, .070, .064), .158, .169, .003); put('glass', cabin(-.105, .035, .040), .169, .180, .001); put('white', cabin(-.130, .000, .036), .185, .193, .002); put('white', rect(-.115, -.092, -.052, .052), .20, .212, .002);
  put('pool', rect(-.440, -.375, -.034, .034), .078, .081, 0); for (const y of [-.050, .032]) put('pad', rect(-.345, -.290, y, y + .020), .078, .087, .002); put('pad', rect(.215, .275, -.036, .036), .077, .087, .003); for (const y of [-.042, .024]) put('pad', rect(-.205, -.165, y, y + .018), .170, .176, .001);
  { const g = new THREE.CylinderGeometry(.0085, .0085, .02, 14).rotateX(Math.PI / 2).translate(-.104, 0, .222).toNonIndexed(); g.deleteAttribute('uv'); parts.white.push(g); }
  const M = (color, rough, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...o }), mats = { white: M(0xf6f7f8, .35), glass: M(0x0b1a24, .12, { metalness: .5 }), teak: M(0xa9764a, .7), pool: M(0x1fc4d6, .2, { emissive: 0x0a5560 }), pad: M(0xe2d6c0, .8) }, G = new THREE.Group(); for (const k in parts) G.add(new THREE.Mesh(mergeGeometries(parts[k]), mats[k])); return G;
}
export function tideScene(E, A) {
  const march = E.march(frag, { uHead: { value: new THREE.Vector3() }, uPul: { value: 0 }, uL: { value: 0 }, uV: { value: 1 }, uBo: { value: new THREE.Vector4() }, tP: { value: A.pathd }, uD: { value: new THREE.Vector4() } }), h = new THREE.Vector3(), scene = new THREE.Scene(), boat = yacht(), tilt = new THREE.Group();
  tilt.add(boat); scene.add(tilt); const S = .098; boat.scale.setScalar(S); boat.position.x = S * .5; const sun = new THREE.DirectionalLight(0xfff4e2, 3.1); sun.position.set(-.52, .50, .62); scene.add(sun, new THREE.HemisphereLight(0xcfe4ff, 0x3f8fa8, 1.15).translateZ(1));
  // where the stern is: along the stroke while it is drawn, straight before it, easing into the lagoon after it
  const [t0, t1] = STROKES.rarc, LEN = (TH0 - TH1) * RR, v0 = progress('rarc', t0 + .02) / .02 * LEN, v1 = (1 - progress('rarc', t1 - .02)) / .02 * LEN;
  const along = t => t < t0 ? (t - t0) * v0 : t > t1 ? LEN + v1 * (1 - Math.exp(-(t - t1) * 1.1)) / 1.1 : progress('rarc', t) * LEN, at = L => { if (L < 0) return [CR[0] + Math.cos(TH0) * (RR + L * L * 1.6) + Math.sin(TH0) * L, CR[1] + Math.sin(TH0) * (RR + L * L * 1.6) - Math.cos(TH0) * L]; if (L > LEN) { const x = L - LEN, r = RR + x * x * 1.1; return [CR[0] + Math.cos(TH1) * r + Math.sin(TH1) * x, CR[1] + Math.sin(TH1) * r - Math.cos(TH1) * x]; } const a = TH0 - L / RR; return [CR[0] + Math.cos(a) * RR, CR[1] + Math.sin(a) * RR]; };
  return { name: 'tide', march, scene, msaa: true, camera: framed({ K: 1 }, CUT.tide), update(T, t) {
    const U = march.uniforms, L = along(t), p = at(L), q = at(L + S * .55), a = Math.atan2(q[1] - p[1], q[0] - p[0]); U.uPul.value = soft(t, 8); toFrame({}, headLight(t, h), U.uHead.value); U.uD.value.set(progress('larc', t), progress('rarc', t), progress('hookL', t), progress('hookU', t));
    tilt.position.set(p[0], p[1], 0); tilt.rotation.set(0, 0, a); boat.rotation.set(.10 + .03 * Math.sin(t * 3.1), -.035 + .018 * Math.sin(t * 4.3 + 1), 0); U.uL.value = L; U.uV.value = Math.min(1, (along(t + .02) - along(t - .02)) / .04 / .35); U.uBo.value.set(p[0], p[1], Math.cos(a), Math.sin(a)); } };
}
