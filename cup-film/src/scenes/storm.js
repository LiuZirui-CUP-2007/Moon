import * as THREE from 'three';
import { CUT, kick, KICKS } from '../timeline.js';
import { framed, toFrame, headLight, progress } from '../path.js';
import { PATHG } from '../glsl.js';
// A typhoon seen from orbit. The two hooks of the emblem are its two spiral arms: both lie on r = .11 e^(.55 a).
const frag = PATHG + /* glsl */`
uniform vec3 uHead;uniform float uFlash,uSeed;
const vec2 EYE=vec2(.002,.019);
float swirl(vec2 p,out float r){p-=EYE;r=length(p);return atan(p.y,p.x)+log(max(r,.02)/.11)/.55;}
float cloud(vec2 p,int oct){
  float r;float a=swirl(p,r);float arm=.5+.5*cos(a*2.),lr=log(max(r,.02));     // arm = 1 along the two hooks
  // detail lives in log-polar space, so it is self-similar towards the eye and only gently sheared
  float th=atan(p.y-EYE.y,p.x-EYE.x);float sh=th+lr*1.35+uTime*.22*exp(-r*1.4);vec2 c=vec2(cos(sh),sin(sh));float fl=uTime*.18;
  float big=fbm3(vec3(c*1.6,lr*1.5+fl)+4.);float mid=fbm3(vec3(c*4.6,lr*4.2+fl*2.)+big*.8);
  float cell=oct>3?fbm5(vec3(c*11.,lr*10.+fl*4.)+mid*1.2):fbm3(vec3(c*11.,lr*10.+fl*4.)+mid*1.2);
  float rain=pow(.5+.5*cos(a*2.+lr*5.+mid*2.2),2.);
  float body=smoothstep(2.7,.30,r);float h=body*(.10+.62*pow(arm,1.5)*smoothstep(.03,.2,r)+.16*rain)+(.75*(big-.46)+.62*(mid-.5))*(.35+.65*body)+.24*(cell-.5)*(.3+.7*body);
  h+=.50*exp(-pow((r-.112)/.042,2.));h-=1.05*smoothstep(.088,.050,r)+.12*smoothstep(1.2,2.8,r);
  return h;}
float hgt(vec2 p,int o){return .115*smoothstep(-.05,1.05,cloud(p,o));}
void main(){
  vec3 ro=uCam,rd=rayDir();float t=(.0-ro.z)/rd.z,t1=(-.14-ro.z)/rd.z;float st=(t1-t)/16.;float a=t,b=t1;vec3 p;
  for(int i=0;i<16;i++){p=ro+rd*t;if(p.z+.12<hgt(p.xy,3)){b=t;a=t-st;break;}a=t;t+=st;}
  for(int i=0;i<5;i++){float m=.5*(a+b);p=ro+rd*m;if(p.z+.12<hgt(p.xy,3))b=m;else a=m;}
  p=ro+rd*b;float c=cloud(p.xy,5),h=.115*smoothstep(-.05,1.05,c);float e=.0045;
  vec3 n=normalize(vec3(h-hgt(p.xy+vec2(e,0.),5),h-hgt(p.xy+vec2(0.,e),5),e*1.5));
  vec3 L=normalize(vec3(-.72,.46,.36));float dif=sat(dot(n,L)*.85+.15);float sh=1.;for(int i=1;i<5;i++){float k=.018*float(i)*float(i);float o=hgt(p.xy+L.xy*k,3)-(h+L.z*k*.8);sh*=1.-.55*smoothstep(0.,.03,o);}
  float cov=smoothstep(-.02,.42,c),thick=smoothstep(.1,.9,c);
  vec3 sea=vec3(.0016,.0065,.013)+vec3(.02,.05,.08)*pow(noise(vec3(p.xy*60.,uTime*.4)),3.)*.35;sea+=vec3(1.,.5,.18)*lineGlow(p.xy,.05)*.05;
  vec3 cl=vec3(.55,.68,.92)*.030+mix(vec3(.50,.62,.86),vec3(.98,.90,.80),dif)*dif*sh*.46*(.45+.65*thick);
  // sunset skims the tops; the line lights the cloud under it
  vec3 hl=vec3(uHead.xy-p.xy,.05);float hd=dot(hl,hl);cl+=vec3(1.,.46,.13)*sat(dot(n,normalize(hl))+.25)*(.020/(hd+.012));
  cl+=vec3(1.,.50,.17)*lineGlow(p.xy,.055)*(.50+.5*n.z)*.62;
  // lightning inside the bands
  vec2 lp=vec2(sin(uSeed*7.1),cos(uSeed*5.3))*(.35+.35*fract(uSeed*.37));lp.x*=1.5;float ld=length(p.xy-lp);cl+=vec3(.55,.70,1.)*uFlash*exp(-ld*5.)*(.25+1.6*pow(noise(vec3(p.xy*9.,uSeed)),2.))*1.7*thick;
  vec3 col=mix(sea,cl,cov);col*=1.-.35*smoothstep(1.1,2.5,length(p.xy));outColor=vec4(col,1.);writeDepth(p);
}`;
export function stormScene(E, A) {
  const march = E.march(frag, { uHead: { value: new THREE.Vector3() }, uFlash: { value: 0 }, uSeed: { value: 0 }, tP: { value: A.pathd }, uD: { value: new THREE.Vector4() } }), h = new THREE.Vector3();
  return { name: 'storm', march, camera: framed({ K: 1 }, CUT.storm), update(T, t) { const U = march.uniforms; U.uFlash.value = kick(t, 10); U.uSeed.value = KICKS.filter(k => k <= t).length; toFrame({}, headLight(t, h), U.uHead.value); U.uD.value.set(progress('larc', t), progress('rarc', t), progress('hookL', t), progress('hookU', t)); } };
}
