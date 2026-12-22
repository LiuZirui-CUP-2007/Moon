import * as THREE from 'three';
import { bar, key, ss, lerp } from '../timeline.js';
const TI = bar(1); // impact on the second bar
const frag = /* glsl */`
uniform float uTI;
#define NF 17.
float gR;
float crownH(float tau){return 1.02*(1.-exp(-4.2*tau))*(1.-.35*smoothstep(.9,1.6,tau));}
float map(vec3 p){
  float r=length(p.xz),tau=uT-uTI,d;
  if(tau<0.){
    d=p.y;
    float rel=uT-.62;float yc=2.42-.10*smoothstep(0.,.62,uT);float hang=1.-smoothstep(.52,.68,uT);
    if(rel>0.)yc=mix(2.32,.12,pow(rel/(uTI-.62),2.));
    // teardrop: sphere joined to a tapering tail
    vec3 q=p-vec3(0,yc,0);float wob=rel>0.?.05*sin(rel*26.)*exp(-rel*3.):0.;
    float s=(length(q*vec3(1.-wob*.5,1.+wob,1.-wob*.5))-.40);
    float tl=rel>0.?mix(.95,.42,smoothstep(0.,.35,rel)):mix(.62,.95,uT/.62);float ty=clamp(q.y/tl,0.,1.);
    float tr=mix(.34,mix(.004,.07,hang),smoothstep(0.,1.,pow(ty,.8)))*(rel>0.?1.-smoothstep(.2,.5,rel)*.6:1.);float t=length(vec3(q.x,q.y-clamp(q.y,0.,tl),q.z))-tr;
    s=smin(s,t,.16);
    float src=length((p-vec3(0,4.02,0))*vec3(1.,.9,1.))-.78;
    float nk=length(vec3(p.x,p.y-clamp(p.y,yc+.3,3.6),p.z))-mix(.0,.055+.05*smoothstep(yc+.6,3.4,p.y),hang);
    if(hang>.0)s=smin(s,max(nk,-1.),.22*hang+.001);
    float s2=smin(src,hang>0.?nk:9.,.35);
    return min(min(s,s2)*.85,d);
  }
  float e=exp(-tau*1.1);
  float rc=.34+.95*pow(tau,.62);
  float cr=smoothstep(rc,rc*.25,r);
  float h=-.42*cr*cr*(1.-exp(-9.*tau));
  float w=r-(rc+.12);h+=smoothstep(0.,.25,w)*.075*sin(w*11.-tau*9.)*exp(-w*1.15)*smoothstep(2.6*tau+.3,2.6*tau-.2,w)*e;
  d=(p.y-h);
  if(r<4.&&p.y<2.6){
    float a=atan(p.z,p.x);float id=floor(a/(2.*PI)*NF+.5);vec3 rn=h13(id+3.);float la=(a/(2.*PI)*NF-id)*2.*PI/NF;
    float H=crownH(tau);
    float lob=.5+.5*cos(la*NF);float top=H*(.52+.34*pow(lob,1.6)*(.65+.7*rn.x));
    float yy=max(p.y,0.);float rw=rc+.16*yy+.30*yy*yy*(.6+tau*.4);
    float th=mix(.075,.018,sat(yy/max(top,.01)));
    float ws=(abs(r-rw)-th)*.72;ws=max(ws,(p.y-top)*.8);
    d=smin(d,ws,.20);
    // finger + bead, thrown outward
    float ft=top*(1.10+.42*rn.y);float fr=rc+.16*ft+.30*ft*ft*(.6+tau*.4);vec3 q=vec3(r-fr,p.y-ft,la*r);
    float fb=rc+.16*top*.7+.30*top*top*.49*(.6+tau*.4);vec2 ba=vec2(fb-fr,top*.7-ft);float hh=sat(dot(q.xy,ba)/dot(ba,ba));
    float cap=length(vec3(q.xy-ba*hh,q.z))-mix(.030,.045,hh);d=smin(d,cap*.8,.07);
    float bd=length(q)-(.050+.035*rn.z)*smoothstep(.03,.2,tau);d=smin(d,bd*.85,.045);
    // detached droplets
    float ut=tau*(1.1+rn.x);vec3 dq=vec3(r-(fr+.05+.75*ut*(.3+rn.z)),p.y-(ft+.10+.9*ut*(.5+rn.y)-1.0*ut*ut*.55),(la-.09*(rn.y-.5))*r);
    float dd=length(dq)-(.018+.040*rn.x*rn.x)*smoothstep(.05,.25,tau);d=min(d,dd*.8);
  }
  return d*.86;
}
vec3 env(vec3 d){
  vec3 c=vec3(.004,.006,.009)+vec3(.022,.017,.013)*pow(sat(1.-abs(d.y)),8.);
  float az=atan(d.x,-d.z);
  // overhead softbox, two strip lights, one cool kicker
  c+=vec3(7.,6.4,5.6)*smoothstep(.16,-.10,length(max(abs(vec2(d.x/max(d.y,.01),d.z/max(d.y,.01)-.55))-vec2(.75,.12),0.))-.10)*step(.05,d.y);
  c+=vec3(9.,6.6,3.8)*smoothstep(.06,.0,abs(az-2.15)-.10)*smoothstep(-.12,.0,d.y)*smoothstep(.85,.6,d.y);
  c+=vec3(3.0,5.2,8.5)*smoothstep(.05,.0,abs(az+2.05)-.055)*smoothstep(-.05,.05,d.y)*smoothstep(.92,.75,d.y);
  c+=vec3(1.0,.62,.3)*smoothstep(.5,.0,abs(az))*exp(-abs(d.y-.06)*22.)*.35;
  return c;
}
vec3 nrm(vec3 p,float e){vec2 k=vec2(1,-1);return normalize(k.xyy*map(p+k.xyy*e)+k.yyx*map(p+k.yyx*e)+k.yxy*map(p+k.yxy*e)+k.xxx*map(p+k.xxx*e));}
vec3 lpos(){float tau=uT-uTI;if(tau<0.){float rel=uT-.62;float yc=rel>0.?mix(2.32,.12,pow(rel/(uTI-.62),2.)):2.42-.10*smoothstep(0.,.62,uT);return vec3(0,yc,0);}return vec3(0,-.05-tau*.55,0);}
vec3 shade(vec3 p,vec3 n,vec3 rd,vec3 L,float gl,bool deep){
  float c=sat(-dot(n,rd));float F=.045+.955*pow(1.-c,5.);vec3 R=reflect(rd,n);vec3 col=env(R)*F;
  vec3 rf=refract(rd,n,1./1.48);float th=0.;
  if(deep){float s=.03,ps=.03,pd=max(-map(p+rf*.03),.001);for(int i=0;i<18;i++){s=ps+max(pd,.02);float d=-map(p+rf*s);if(d<0.){s=mix(ps,s,pd/(pd-d));break;}ps=s;pd=d;if(s>3.)break;}th=s;}else th=.5;
  float air=step(uT,uTI);vec3 A=exp(-mix(vec3(1.25,5.2,17.)*1.7,vec3(1.2,3.4,9.),air)*th);float ld=length(p+rf*min(th*.5,.5)-L);
  vec3 g=GOLD*gl*mix(1.5/(1.+ld*ld*26.),3.2*pow(c,2.2)/(1.+ld*ld*120.),air);
  col+=(env(rf)*.8+g)*A*(1.-F);
  col+=mix(vec3(1.,.30,.035)*.085*exp(-ld*4.2),vec3(1.,.36,.05)*.030*pow(c,1.6),air)*gl;
  col+=vec3(.30,.42,.62)*pow(1.-c,3.5)*.22*air;
  return col;
}
void main(){
  vec3 ro=uCam,rd=rayDir();float t=0.,d=0.;bool hit=false;float tau=uT-uTI;
  float tp=rd.y<0.?(ro.y-0.0)/-rd.y:60.;float tmax=min(tp*1.35+1.2,40.);
  for(int i=0;i<150;i++){d=map(ro+rd*t);if(d<.0006*(1.+t)){hit=true;break;}t+=d;if(t>tmax)break;}
  vec3 L=lpos();float imp=tau>0.?exp(-tau*2.2):0.;float gl=tau<0.?mix(2.2,5.,smoothstep(.6,1.4,uT)):5.+20.*imp;
  gl*=smoothstep(0.02,.25,uT);
  vec3 col=vec3(0.);vec3 p=ro+rd*min(t,40.);
  if(hit){vec3 n=nrm(p,.0012*(1.+t*.5));bool pool=tau<0.&&p.y<.02;
    if(tau>0.&&length(p.xz)>.9)n=normalize(n+vec3(0.));
    if(pool){
      float r=length(p.xz);n=normalize(vec3(sin(r*9.-uT*3.)*p.xz/max(r,.01)*.012*exp(-r*.6),1.).xzy);
      vec3 R=reflect(rd,n);float F=.045+.955*pow(1.-sat(-dot(n,rd)),5.);vec3 rc=env(R);float s=.02;bool h2=false;
      for(int i=0;i<60;i++){float dd=map(p+R*s+vec3(0,.001,0));if(p.y+R.y*s>.05&&dd<.004){h2=true;break;}s+=max(p.y+R.y*s>.45||true?dd:.05,.012);if(s>7.)break;}
      if(h2){vec3 q=p+R*s;vec3 m=nrm(q,.004);rc=shade(q,m,R,L,gl,true);}
      col=rc*F;col+=vec3(1.,.42,.1)*gl*.006*exp(-r*2.6)*(1.-smoothstep(1.6,.2,L.y));
      col+=vec3(.0016,.0018,.0022);
    }else col=shade(p,n,rd,L,gl,true);
    if(tau>0.){float r=length(p.xz);
      // light under the skin of the oil
      float flat_=smoothstep(.14,.0,p.y);col+=vec3(1.,.33,.045)*gl*.05*exp(-r*2.6)*flat_*(1.-pow(1.-sat(-dot(n,rd)),3.));}
  }
  // glow of the spark
  vec3 oc=L-ro;float tc=dot(oc,rd);float b=length(oc-rd*tc);float vis=tau<0.?1.:0.;
  col+=GOLD*gl*(.0011/(b*b+.004)+.0007/(b*b+.12))*vis*step(0.,tc);
  if(tau>0.)col+=vec3(1.,.55,.22)*imp*imp*2.2*exp(-length((ro+rd*max(tc,0.)-vec3(0,.12,0))*vec3(.8,1.6,.8))*1.9);
  float fog=hit?exp(-max(t-5.,0.)*.12):0.;col=mix(vec3(.0012,.0016,.0024),col,hit?fog:0.)+(hit?vec3(0.):col*step(.0,1.)*.999);
  outColor=vec4(col,1.);writeDepth(p);
}`;
export function dropScene(E) {
  const march = E.march(frag, { uTI: { value: TI } });
  const V = (a) => new THREE.Vector3(...a);
  const pos = [[0, [.0, 2.05, 4.1]], [.62, [.12, 1.95, 4.5]], [TI, [.45, .95, 4.7]], [TI + .55, [.95, .98, 4.2]], [TI + .95, [.55, 2.5, 2.1]], [TI + 1.25, [.05, 1.8, .35]], [bar(2) + .05, [0, -.32, .02]]];
  const tar = [[0, [0, 2.32, 0]], [.62, [0, 2.2, 0]], [TI, [0, .55, 0]], [TI + .55, [0, .42, 0]], [TI + .95, [0, .1, 0]], [bar(2) + .05, [0, -1.4, 0]]];
  return { name: 'drop', march, update() { }, camera: T => ({ pos: V(key(pos, T)), tar: V(key(tar, T)), up: new THREE.Vector3(0, 1, -ss(TI + .7, TI + 1.2, T) * 2).normalize(), fov: lerp(30, 52, ss(TI + .7, bar(2), T)), roll: ss(TI + .75, bar(2), T) * .8, focus: 4.4, aper: .0, near: .01, far: 60, minY: .12, lim: .9 }) };
}
