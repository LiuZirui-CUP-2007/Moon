import * as THREE from 'three';
import relief from '../../assets/relief.jpg'; import shade from '../../assets/shade.jpg';
import { CUT, soft } from '../timeline.js';
import { framed, toFrame, headLight, progress } from '../path.js';
import { PATHG } from '../glsl.js';
import { tex } from '../assets.js';
// Snow mountains at first light, seen from the edge of space.  The terrain was grown by simulating rain and rivers for a few hundred thousand
// years around one fixed river, whose great bend is the emblem's base stroke; relief.jpg = normal x, height, normal y; shade.jpg = sun, distance to the river, sky.
const frag = PATHG + /* glsl */`
uniform sampler2D tR,tS;uniform vec3 uHead;uniform float uPul,uB;
const vec2 SZ=vec2(4.6,2.73125);const float ZM=.42;const vec3 SUN=normalize(vec3(-.7917,.4947,.3584));
vec2 uvOf(vec2 p){return vec2(p.x/SZ.x+.5,p.y/SZ.y+.5);}
float hg(vec2 p){return textureLod(tR,uvOf(p),0.).g*ZM;}
float n2(vec2 p){return noise(vec3(p,.5));}
void main(){
  vec3 ro=uCam,rd=rayDir();float t0=(ZM-ro.z)/rd.z,t1=-ro.z/rd.z;const int N=28;float st=(t1-t0)/float(N),a=t0,b=t1,t=t0;
  for(int i=0;i<N;i++){vec3 p=ro+rd*t;if(p.z<hg(p.xy)){b=t;a=t-st;break;}a=t;t+=st;}
  for(int i=0;i<6;i++){float m=.5*(a+b);vec3 p=ro+rd*m;if(p.z<hg(p.xy))b=m;else a=m;}
  vec3 P=ro+rd*b;vec2 p=P.xy;vec2 uv=uvOf(p);vec4 R=textureLod(tR,uv,0.).rbga,S=textureLod(tS,uv,0.).rbga;vec2 w0=(ro+rd*t1).xy;vec4 S0=textureLod(tS,uvOf(w0),0.);float z=P.z,px=b*uTanFov*2./uRes.y;
  vec3 n=vec3(R.xy*2.-1.,0.);n.z=sqrt(max(1.-dot(n.xy,n.xy),.04));float dr=S0.g*.12*step(z,.06)+.12*step(.06,z);
  // gullies finer than the simulation, running down the slope
  vec2 dn=normalize(n.xy+1e-4);float steep=length(n.xy);vec2 g=vec2(dot(p,vec2(-dn.y,dn.x))*150.,dot(p,dn)*34.);float e=.5;
  vec2 q=p*210.;float k0=fbm3(vec3(q,1.)),kx=fbm3(vec3(q+vec2(e,0.),1.)),ky=fbm3(vec3(q+vec2(0.,e),1.));n=normalize(n+vec3(k0-kx,k0-ky,0.)*(.25+.9*steep)*1.05);
  float fine=k0,mid=fbm3(vec3(p*38.,5.));
  float dif=sat(dot(n,SUN))*smoothstep(.15,.75,S.r+.10*(mid-.5)),ao=S.g;
  float h=z/.36;float snow=smoothstep(.17,.33,h+.22*(mid-.5)+.12*(fine-.5)+.10*n.y)*smoothstep(.40,.58,n.z+.20*(fine-.4)+.22*sat(h-.35));
  vec3 rock=mix(vec3(.115,.088,.070),vec3(.175,.140,.115),mid)*(.65+.7*fine);rock=mix(rock,vec3(.070,.062,.060),smoothstep(.5,.8,fbm3(vec3(p*11.,9.))));
  vec3 wood=mix(vec3(.014,.024,.017),vec3(.040,.046,.024),mid*fine*2.);float wd=smoothstep(.30,.12,h+.12*(mid-.5))*smoothstep(.62,.80,n.z);
  vec3 alb=mix(mix(rock,wood,wd),vec3(.84,.88,.95),snow);
  // valley floor: gravel bars along the water
  float bar_=smoothstep(.030,.016,dr+.010*(mid-.5));alb=mix(alb,vec3(.24,.22,.20)*(.6+.7*fine),bar_*.75);
  // first light: gold on the crests, everything else in the blue of the sky
  float warm=smoothstep(.10,.75,h);vec3 sun=mix(vec3(1.,.40,.16),vec3(1.,.66,.36),warm)*3.1;
  vec3 col=alb*(sun*dif+vec3(.075,.135,.285)*ao*(.45+.55*n.z)*1.10);
  col+=alb*vec3(1.,.50,.24)*.16*sat(-dot(n.xy,SUN.xy)*.8+.2)*ao*(1.-dif)*.35;                           // bounce off the lit wall opposite
  // cloud shadows
  float cs=smoothstep(.52,.70,fbm5(vec3(p*1.25+vec2(uTime*.200,-uTime*.080),4.)));col*=1.-.45*cs;
  // the river: glacier water that mirrors a burning sky
  float wv=.0115+.0060*(n2(p*17.)-.5);float w=smoothstep(wv+px*1.2,wv-px*1.2,dr);vec2 fl=p*vec2(130.,170.)-vec2(uTime*9.,-uTime*3.);float rp=fbm3(vec3(fl,uTime*1.6))-.5;float gl=pow(sat(.56+rp*.20+.34*sin(p.x*4.3+p.y*2.6+1.2)),2.4);float mid_=smoothstep(wv,wv*.25,dr);
  col=mix(col,vec3(.020,.085,.120)*(.6+.6*ao)*(.5+.7*mid_)+vec3(.10,.19,.33)*(.35+.65*gl)*(.4+.6*mid_)+vec3(1.,.50,.19)*gl*gl*1.15*mid_,w);
  vec3 hl=vec3(uHead.xy-p,uHead.z+.03-z);float hd=dot(hl,hl);col+=(alb*.9+w*.5)*vec3(1.,.52,.18)*uB*(.35+.65*sat(dot(n,normalize(hl))))*(.018/(hd+.007))*(1.+.4*uPul);
  col+=(alb+.4*w)*vec3(1.,.50,.17)*lineGlow(p,z*.8)*.42;
  // mist asleep in the valleys, catching the light where a pass lets the sun in
  float mz=.060+.085*fbm3(vec3(p*2.2+vec2(uTime*.12,0.),7.));float mw=fbm3(vec3(p*3.+vec2(uTime*.10,uTime*.16),3.));float mf=fbm5(vec3(p*vec2(7.,9.)+mw*2.2+vec2(uTime*.62,uTime*.34),uTime*.16+2.));float md=smoothstep(mz,mz*.15,z+.05*(mf-.5))*smoothstep(.46,.74,mf*.62+mw*.42)*smoothstep(.010,.060,dr);
  float far_=length((p-vec2(0.,-.1))*vec2(.62,.95));md*=.62+.5*smoothstep(.35,1.3,far_);col=mix(col,vec3(.115,.165,.270)*.95+vec3(1.,.52,.27)*(.10+.50*S.r)*.55,sat(md)*.88);
  // torn cloud high above the peaks, driven by the jet stream; its shadow is the one on the snow
  {vec2 a=p*1.06;float w=fbm3(vec3(a*1.6+vec2(uTime*.22,-uTime*.09),6.));float c=fbm5(vec3(a*vec2(2.3,3.4)+w*1.5+vec2(uTime*.46,-uTime*.18),uTime*.10+9.));float k=smoothstep(.55,.80,c*.75+w*.32)*(.25+.75*smoothstep(.20,.75,length(p-vec2(0.,-.45))));col=mix(col,vec3(.30,.34,.46)+vec3(1.,.55,.30)*.55*smoothstep(.50,.80,c),k*.62);}
  // aerial perspective and the frame falling into shade
  col=mix(col,vec3(.055,.090,.165),(1.-exp(-(ZM-z)*.75))*.55);col*=1.-.62*smoothstep(.75,2.0,length((p-vec2(-.25,.05))*vec2(.80,1.15)));
  outColor=vec4(max(col,0.),1.);writeDepth(P);
}`;
export async function riverScene(E, A) {
  const o = { colorSpace: THREE.NoColorSpace, wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping }, march = E.march(frag, { tR: { value: await tex(relief, o) }, tS: { value: await tex(shade, o) }, uHead: { value: new THREE.Vector3() }, uPul: { value: 0 }, uB: { value: 1 }, tP: { value: A.pathd }, uD: { value: new THREE.Vector4() } }), h = new THREE.Vector3();
  return { name: 'river', march, camera: framed({ K: 1 }, CUT.utube), update(T, t) { const U = march.uniforms; U.uPul.value = soft(t, 8); toFrame({}, headLight(t, h), U.uHead.value); U.uD.value.set(progress('base', t), 0, 0, 0); } };
}
