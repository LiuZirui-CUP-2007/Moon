import * as THREE from 'three';
import { BAR, BEAT, bar, CUT, kick } from '../timeline.js';
import { CL, CR, RR, framed, toFrame, headLight, progress } from '../path.js';
import { PATHG } from '../glsl.js';
// Rock bore -> steel casing.  The bore's cross-section IS the pair of circles being drawn, and it rushes past the still line.
const K = 1.55 / RR, SP = 3.75, V = SP / BEAT;
const frag = PATHG + /* glsl */`
uniform float uZs,uTr,uPulse,uSp;uniform vec3 uHead;uniform vec2 cL,cR; // casing start, travel, ring spacing
#define RAD 1.55
float camZ;
vec2 ctr(vec2 q){return dot(q-cL,q-cL)<dot(q-cR,q-cR)?cL:cR;}
float r8(vec2 q){return smin(length(q-cL),length(q-cR),.42);}
vec3 sparkP(){return vec3(uHead.xy,uTr-uHead.z);}
float strata(vec3 p){return p.z*.55+p.y*.42+p.x*.16+1.1*noise(p*.35)+.35*noise(p*1.1);}
float rock(vec3 p){float r=r8(p.xy);
  float s=strata(p);float ly=floor(s*2.6),f=fract(s*2.6);float led=(h11(ly)*.30+.10*h11(ly+7.7))*smoothstep(0.,.10,f)*smoothstep(1.,.82,f);
  float n=noise(p*1.7)*.42+noise(p*4.1)*.18+noise(vec3(p.xy*9.,p.z*7.))*.075+noise(p*21.)*.022;
  return RAD+.52-r-led*.8-n*.62;}
float map(vec3 p){vec2 c=ctr(p.xy);float r=r8(p.xy);
  float d=9.;
  if(p.z<uZs+.5)d=rock(p);
  if(p.z>uZs-1.5){float z=p.z-uZs;float cell=mod(z+uSp*.5,uSp)-uSp*.5;float id=floor((z+uSp*.5)/uSp);
    float st=RAD-r;                                // plate
    float fl=max(abs(cell)-.11,RAD-.15-r);fl=max(fl,-(RAD-.15-r)-.4);st=smin(st,max(abs(cell)-.13,(RAD-.13)-r<0.?-1.:(RAD-.13)-r),.03);
    float a=atan(p.y-c.y,p.x-c.x);float N=24.;float la=(fract(a/6.2832*N)-.5)*6.2832/N*r;
    float bolt=length(vec2(la,abs(cell)-.075));bolt=max(bolt-.026,(RAD-.165)-r);if(abs(p.z-camZ)<14.)st=min(st,max(bolt,-(r-RAD+.4)));
    float seam=abs(mod(a+id*1.7,6.2832)-3.1416)*r;st+=.012*exp(-seam*seam*900.);
    st=max(st,(uZs-.05-p.z)*.8+.0*r);
    float lip=max(abs(p.z-uZs)-.10,(RAD-.10)-r);
    d=z<.0?min(d,max(lip,-(r-RAD-.3))):st; if(z<.12)d=min(d,max(abs(z)-.12,RAD-.12-r));
  }
  return d;}
vec3 nrm(vec3 p,float e){vec2 k=vec2(1,-1);return normalize(k.xyy*map(p+k.xyy*e)+k.yyx*map(p+k.yyx*e)+k.yxy*map(p+k.yxy*e)+k.xxx*map(p+k.xxx*e));}
// analytic light field of the ring lamps for a direction inside the pipe
float ringEmit(float z,float w){float c=mod(z-uZs,uSp)-uSp*.5;return exp(-c*c/(w*w));}
float ringOn(float z){float c=floor((z-uZs)/uSp);float near=smoothstep(30.,5.,abs(z-camZ-13.));return .35+.65*near;}
vec3 pipeEnv(vec3 p,vec3 d,float rough){vec2 q=p.xy-ctr(p.xy);q*=min(1.,RAD*.985/length(q));float a=dot(d.xy,d.xy)+1e-4,b=dot(q,d.xy),c=dot(q,q)-RAD*RAD;float s=(-b+sqrt(max(b*b-a*c,0.)))/a;s=min(s,24.);vec3 h=p+d*s;
  float w=.05+rough*s*.5;vec3 e=vec3(1.,.66,.32)*ringEmit(h.z,w)*.05/w*4.2*ringOn(h.z);e+=vec3(.10,.24,.42)*ringEmit(h.z+uSp*.5,.5+rough*s)*.55;
  vec3 L=sparkP();float dl=length(cross(d,L-p));float f=max(dot(d,L-p),0.);e+=GOLD*step(.01,f)*.10/(dl*dl+.012+rough*.6*f*f*.08);
  e+=vec3(.010,.022,.040)*(.6+.8*sat(d.y));return e*exp(-s*.03);}
void main(){
  vec3 ro=uCam,rd=rayDir();ro.z=uTr-ro.z;rd.z=-rd.z;camZ=ro.z;vec3 L=sparkP();float t=.02,d;bool hit=false;
  for(int i=0;i<150;i++){vec3 p=ro+rd*t;d=map(p);if(d<.0012*(1.+t*.4)){hit=true;break;}t+=d*(p.z<uZs+.6?.62:.85);if(t>60.)break;}
  vec3 p=ro+rd*t,col=vec3(0.);
  if(hit){
    {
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
        float z=p.z-uZs;float c=mod(z,uSp)-uSp*.5;vec2 q=p.xy-ctr(p.xy);float r=length(q);float an=atan(q.y,q.x);
        float br=noise(vec3(an*5.,p.z*38.,1.))*.5+noise(vec3(an*18.,p.z*9.,4.))*.5;
        float fd=1./(1.+t*t*.03);br=mix(.5,br,fd);vec3 nb=normalize(n+vec3(0.,0.,(noise(vec3(an*3.,p.z*46.,2.))-.5)*.045*fd));
        float rough=.030+.050*br*br;vec3 F0=vec3(.40,.47,.56);float fr=pow(1.-max(dot(n,-rd),0.),5.);
        col=pipeEnv(p+n*.01,reflect(rd,nb),rough)*mix(F0,vec3(1.),fr)*ao;
        col+=F0*GOLD*max(dot(n,l),0.)*at*.35*ao;
        float aw=.004*t;float lamp=smoothstep(.034+aw,.024-min(aw,.02),abs(c))*(.030/(.030+aw*.5))*ringOn(p.z);col+=vec3(1.,.72,.40)*lamp*(10.+9.*uPulse);
        col*=.75+.5*br;
      }
      col+=mix(vec3(.9,.42,.13),vec3(.55,.40,.26),step(uZs,p.z))*lineGlow(p.xy/KS,(uTr-p.z)/KS)*(.35+.65*ao)*(.10+.9*sat(.5+n.z*-.5+.5));
    }
  }
  // dust-lit volume around the spark
  float tm=min(t,60.);vec3 q=ro-L;float b=dot(rd,q),c=dot(q,q)-b*b;float is=inversesqrt(c+.01);float vol=is*(atan((tm+b)*is)-atan(b*is));
  float dust=.6+.8*fbm3(ro+rd*min(tm,6.)*.7+uT*.2);col+=GOLD*vol*.018*dust;
  float f=1.-exp(-tm*.045);col=mix(col,vec3(.0030,.0036,.0050),f*(p.z>uZs?0.35:.75));
  outColor=vec4(col,1.);writeDepth(vec3(p.xy,uTr-p.z));
}`.replaceAll('KS', K.toFixed(5));
export function tunnelScene(E, A) {
  const Z3 = 40, ZS = Z3 - SP * .5, v2 = c => ({ value: new THREE.Vector2(c[0] * K, c[1] * K) }), frame = { K }, h = new THREE.Vector3(); // a lamp ring crosses the line's plane on every beat
  const march = E.march(frag, { uZs: { value: ZS }, uTr: { value: 0 }, uPulse: { value: 0 }, uSp: { value: SP }, uHead: { value: new THREE.Vector3() }, cL: v2(CL), cR: v2(CR), tP: { value: A.pathd }, uD: { value: new THREE.Vector4() } });
  return { name: 'tunnel', march, camera: framed(frame, CUT.bore), update(T, t) { const U = march.uniforms; U.uTr.value = Z3 + (t - CUT.pipe) * V; U.uPulse.value = kick(t, 8); toFrame(frame, headLight(t, h), U.uHead.value); U.uD.value.set(progress('larc', t), progress('rarc', t), progress('hookL', t), progress('hookU', t)); } };
}
