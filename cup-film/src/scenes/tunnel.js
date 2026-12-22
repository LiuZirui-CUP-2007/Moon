import * as THREE from 'three';
import { BAR, BEAT, bar, key, ss, lerp, clamp, KICKS } from '../timeline.js';
// Strata bore -> steel casing: one continuous tube, one shader.
const frag = /* glsl */`
uniform float uZs,uZo,uPulse,uSp,uZe; // casing start z, spark z, ring spacing, exit z
#define RAD 1.55
vec2 path(float z){float k=smoothstep(4.,16.,z)*(1.-smoothstep(uZe-14.,uZe-3.,z));return vec2(sin(z*.115)*1.9+sin(z*.047)*1.1,cos(z*.091)*1.3)*k;}
vec3 sparkP(){float a=uT*5.2;return vec3(path(uZo)+vec2(cos(a),sin(a))*.36,uZo);}
float strata(vec3 p){return p.z*.55+p.y*.42+p.x*.16+1.1*noise(p*.35)+.35*noise(p*1.1);}
float rock(vec3 p){vec2 c=path(p.z);vec2 q=p.xy-c;float r=length(q);
  float s=strata(p);float ly=floor(s*2.6),f=fract(s*2.6);float led=(h11(ly)*.30+.10*h11(ly+7.7))*smoothstep(0.,.10,f)*smoothstep(1.,.82,f);
  float n=noise(p*1.7)*.42+noise(p*4.1)*.18+noise(vec3(p.xy*9.,p.z*7.))*.075+noise(p*21.)*.022;
  return RAD+.52-r-led*.8-n*.62;}
float map(vec3 p){vec2 c=path(p.z);float r=length(p.xy-c);
  float d=9.;
  if(p.z<uZs+.5)d=rock(p);
  if(p.z>uZs-1.5){float z=p.z-uZs;float cell=mod(z+uSp*.5,uSp)-uSp*.5;float id=floor((z+uSp*.5)/uSp);
    float st=RAD-r;                                // plate
    float fl=max(abs(cell)-.11,RAD-.15-r);fl=max(fl,-(RAD-.15-r)-.4);st=smin(st,max(abs(cell)-.13,(RAD-.13)-r<0.?-1.:(RAD-.13)-r),.03);
    float a=atan(p.y-c.y,p.x-c.x);float N=24.;float la=(fract(a/6.2832*N)-.5)*6.2832/N*r;
    float bolt=length(vec2(la,abs(cell)-.075));bolt=max(bolt-.026,(RAD-.165)-r);if(abs(p.z-uCam.z)<14.)st=min(st,max(bolt,-(r-RAD+.4)));
    float seam=abs(mod(a+id*1.7,6.2832)-3.1416)*r;st+=.012*exp(-seam*seam*900.);
    st=max(st,(uZs-.05-p.z)*.8+.0*r);
    float lip=max(abs(p.z-uZs)-.10,(RAD-.10)-r);
    d=z<.0?min(d,max(lip,-(r-RAD-.3))):st; if(z<.12)d=min(d,max(abs(z)-.12,RAD-.12-r));
  }
  return d;}
vec3 nrm(vec3 p,float e){vec2 k=vec2(1,-1);return normalize(k.xyy*map(p+k.xyy*e)+k.yyx*map(p+k.yyx*e)+k.yxy*map(p+k.yxy*e)+k.xxx*map(p+k.xxx*e));}
// analytic light field of the ring lamps for a direction inside the pipe
float ringEmit(float z,float w){float c=mod(z-uZs,uSp)-uSp*.5;return exp(-c*c/(w*w));}
float ringOn(float z){float c=floor((z-uZs)/uSp);float near=smoothstep(26.,4.,abs(z-uCam.z-6.));return .35+.65*near;}
vec3 pipeEnv(vec3 p,vec3 d,float rough){vec2 q=p.xy-path(p.z);float a=dot(d.xy,d.xy)+1e-4,b=dot(q,d.xy),c=dot(q,q)-RAD*RAD;float s=(-b+sqrt(max(b*b-a*c,0.)))/a;s=min(s,24.);vec3 h=p+d*s;
  float w=.05+rough*s*.5;vec3 e=vec3(1.,.66,.32)*ringEmit(h.z,w)*.05/w*4.2*ringOn(h.z);e+=vec3(.10,.24,.42)*ringEmit(h.z+uSp*.5,.5+rough*s)*.55;
  vec3 L=sparkP();float dl=length(cross(d,L-p));float f=max(dot(d,L-p),0.);e+=GOLD*step(.01,f)*.10/(dl*dl+.012+rough*.6*f*f*.08);
  e+=vec3(.010,.022,.040)*(.6+.8*sat(d.y));return e*exp(-s*.03);}
void main(){
  vec3 ro=uCam,rd=rayDir();vec3 L=sparkP();float t=.02,d;bool hit=false;
  for(int i=0;i<130;i++){vec3 p=ro+rd*t;d=map(p);if(d<.0012*(1.+t*.4)){hit=true;break;}t+=d*(p.z<uZs+.6?.62:.85);if(t>48.)break;}
  vec3 p=ro+rd*t,col=vec3(0.);
  // crude running along the pipe floor
  bool oil=false;if(p.z>uZs+.3){float s=t;for(int i=0;i<1;i++){}
    float y0=path(ro.z+rd.z*t*.5).y; // march against the oil sheet
    float tt=.02;float pd=1.;for(int i=0;i<36;i++){vec3 q=ro+rd*tt;float h=path(q.z).y-RAD*.60+.10*sin(q.z*1.3-uT*9.+q.x)+.06*sin(q.z*2.9+q.x*2.3-uT*13.)+.05*(noise(vec3(q.x*2.,q.z*1.4-uT*8.,uT))-.5);float dd=q.y-h;if(q.z<uZs+.3){tt+=.25;pd=dd;if(tt>t)break;continue;}if(dd<.004){oil=true;t=tt;p=q;hit=true;break;}tt+=max(dd*.7,.02);if(tt>t)break;}}
  if(hit){
    if(oil){float e=.02;
      #define H(x,z) (path(z).y-RAD*.60+.10*sin((z)*1.3-uT*9.+(x))+.06*sin((z)*2.9+(x)*2.3-uT*13.)+.05*(noise(vec3((x)*2.,(z)*1.4-uT*8.,uT))-.5))
      vec3 n=normalize(vec3(H(p.x-e,p.z)-H(p.x+e,p.z),2.*e,H(p.x,p.z-e)-H(p.x,p.z+e)));
      float F=.05+.95*pow(1.-sat(-dot(n,rd)),5.);col=pipeEnv(p,reflect(rd,n),.012)*F*1.6;float dl=length(p-L);col+=vec3(1.,.36,.05)*.12*exp(-dl*1.4)*(1.-F);
    }else{
      vec3 n=nrm(p,.0018*(1.+t*.5));vec3 l=L-p;float dl=length(l);l/=dl;float at=1./(1.+dl*dl*.42);
      float ao=sat(.35+map(p+n*.22)/.22*.65)*sat(.5+map(p+n*.6)/.6*.5);
      if(p.z<uZs-.10){
        float s=strata(p);float ly=floor(s*2.6);float hh=h11(ly);
        vec3 a=mix(vec3(.045,.040,.038),vec3(.30,.17,.085),hh*hh);a=mix(a,vec3(.36,.27,.18),step(.80,h11(ly+3.1))*.8);a=mix(a,vec3(.012,.011,.012),step(.72,h11(ly+9.3)));
        float gr=fbm5(p*vec3(6.,6.,11.));a*=.25+1.5*gr*gr*1.6;a*=.7+.6*noise(p*37.);
        float vein=smoothstep(.035,.0,abs(noise(p*1.35+4.)-.5))*smoothstep(.45,.7,noise(p*.7+9.));
        float wet=smoothstep(.45,.75,noise(p*.9+2.))*.8+vein;
        float dif=max(dot(n,l),0.);col=a*GOLD*vec3(1.1,1.1,1.25)*dif*at*5.5;
        vec3 h=normalize(l-rd);float nh=max(dot(n,h),0.);float gl=mix(26.,190.,sat(wet));col+=GOLD*pow(nh,gl)*at*mix(.25,6.,sat(wet))*step(0.,dif);
        float sp=step(.985,noise(p*46.))*pow(max(dot(n,h),0.),7.);col+=GOLD*sp*at*26.;
        col+=vein*vec3(1.,.50,.10)*(.30+2.2*at)*(.6+uPulse);
        col+=a*vec3(.10,.24,.44)*2.2*max(dot(n,-rd),0.)/(1.+t*t*.12);           // cool head-lamp fill
        col+=vec3(.05,.12,.22)*pow(1.-max(dot(n,-rd),0.),4.)*.45;
      }else{
        float z=p.z-uZs;float c=mod(z,uSp)-uSp*.5;vec2 q=p.xy-path(p.z);float r=length(q);float an=atan(q.y,q.x);
        float br=noise(vec3(an*5.,p.z*70.,1.))*.5+noise(vec3(an*18.,p.z*9.,4.))*.5;
        vec3 nb=normalize(n+vec3(0.,0.,(noise(vec3(an*3.,p.z*160.,2.))-.5)*.10));
        float rough=.012+.045*br*br;vec3 F0=vec3(.40,.47,.56);float fr=pow(1.-max(dot(n,-rd),0.),5.);
        col=pipeEnv(p+n*.01,reflect(rd,nb),rough)*mix(F0,vec3(1.),fr)*ao;
        col+=F0*GOLD*max(dot(n,l),0.)*at*.35*ao;
        float aw=.004*t;float lamp=smoothstep(.030+aw,.022-min(aw,.02),abs(c))*(.030/(.030+aw*.5))*ringOn(p.z);col+=vec3(1.,.72,.40)*lamp*(9.+34.*uPulse);
        col*=.75+.5*br;
      }
      col*=1.;
    }
  }
  // dust-lit volume around the spark
  float tm=min(t,48.);vec3 q=ro-L;float b=dot(rd,q),c=dot(q,q)-b*b;float is=inversesqrt(c+.01);float vol=is*(atan((tm+b)*is)-atan(b*is));
  float dust=.6+.8*fbm3(ro+rd*min(tm,6.)*.7+uT*.2);col+=GOLD*vol*.018*dust;
  float f=1.-exp(-tm*.045);col=mix(col,vec3(.0030,.0036,.0050),f*(p.z>uZs?0.35:.75));
  vec3 oc=L-ro;float tc=dot(oc,rd);if(tc>0.&&tc<tm+.1){float bb=length(oc-rd*tc);col+=GOLD*vec3(1.,1.15,1.6)*(.010/(bb*bb+.0012)+.010/(bb*bb+.12));
  }
  // trail
  for(int i=1;i<14;i++){float k=float(i);float zz=uZo-k*.16;float a=(uT-k*.012)*5.2;vec3 q=vec3(path(zz)+vec2(cos(a-k*.10),sin(a-k*.10))*.36,zz)-ro;float s=dot(q,rd);if(s>0.&&s<tm){float bb=length(q-rd*s);col+=vec3(1.,.42,.10)*.0016/(bb*bb+.0010+k*.0004)*exp(-k*.22);}}
  float ex=smoothstep(8.,1.,uZe-uCam.z);col+=vec3(1.,.78,.52)*ex*ex*3.*smoothstep(.6,1.,dot(rd,normalize(vec3(path(uZe),uZe)-ro)));
  outColor=vec4(col,1.);writeDepth(p);
}`;
export function tunnelScene(E) {
  const T1 = BAR, T2 = 2 * BAR; // rock bar, pipe bar
  const z = T => key([[-.2, .2], [.0, 0.6], [T1 * .5, 8], [T1, 19.5], [T1 + .3, 26], [T2, 56]], T);
  const sp = 7.6; // one lamp ring per beat at pipe speed
  const march = E.march(frag, { uZs: { value: 21 }, uZo: { value: 0 }, uPulse: { value: 0 }, uSp: { value: 30 / 4 / 1 }, uZe: { value: 60 } });
  march.uniforms.uSp.value = 3.75;
  const pth = zz => { const k = ss(4, 16, zz) * (1 - ss(46, 57, zz)); return [(Math.sin(zz * .115) * 1.9 + Math.sin(zz * .047) * 1.1) * k, Math.cos(zz * .091) * 1.3 * k]; };
  return {
    name: 'tunnel', march,
    update(T, t) { const U = march.uniforms; U.uZo.value = z(T) + lerp(2.6, 5.2, ss(0, T1, T)) + Math.sin(T * 3) * .3; let p = 0; for (const k of KICKS) if (k <= t) p = Math.exp(-(t - k) * 8); U.uPulse.value = p; },
    camera: T => { const a = z(T), b = a + 3.2, p = pth(a), q = pth(b); return { pos: new THREE.Vector3(p[0], p[1] + .12, a), tar: new THREE.Vector3(q[0], q[1], b), fov: lerp(64, 74, ss(T1, T2, T)), roll: -.8 + ss(0, 1.2, T) * .8 + Math.sin(T * 1.7) * .22 + ss(T1, T2, T) * .5, near: .02, far: 80, look: true, lim: .8 }; }
  };
}
