import * as THREE from 'three';
import { BAR, key, ss, sss, lerp } from '../timeline.js';
import { V3 } from '../lib.js';
import night from '../../assets/night.jpg'; import day from '../../assets/day.jpg'; import clouds from '../../assets/clouds.jpg';
import { tex } from '../assets.js';
const geo = (lat, lon, r = 1) => { const a = lat * Math.PI / 180, o = lon * Math.PI / 180; return V3(Math.cos(a) * Math.cos(o) * r, Math.sin(a) * r, -Math.cos(a) * Math.sin(o) * r); };
const BJ = geo(39.9, 116.4);
const frag = /* glsl */`
uniform sampler2D tN,tD,tC;uniform vec3 uSun,uBJ;uniform vec3 uTrail[24];uniform float uOrb;
vec2 uvOf(vec3 n){return vec2(atan(-n.z,n.x)/6.2831853+.5,asin(clamp(n.y,-1.,1.))/PI+.5);}
vec2 sph(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;if(h<0.)return vec2(1e9,-1e9);h=sqrt(h);return vec2(-b-h,-b+h);}
const float RA=1.022;
float od(vec3 p,vec3 d){float s=sph(p,d,RA).y/4.;float o=0.;for(int i=0;i<4;i++){vec3 q=p+d*s*(float(i)+.5);o+=exp(-max(length(q)-1.,0.)/.0050);}vec2 g=sph(p,d,.9985);return o*s+(g.x>0.&&g.x<1e8?30.:0.)*.02;}
vec3 atmo(vec3 o,vec3 d,float tm,out vec3 T){vec2 s=sph(o,d,RA);T=vec3(1.);if(s.y<0.||s.x>1e8)return vec3(0.);float a=max(s.x,0.),b=min(s.y,tm);if(b<=a)return vec3(0.);
  float st=(b-a)/12.;vec3 R=vec3(0.),M=vec3(0.);float od0=0.;vec3 bR=vec3(5.8,13.5,33.1)*4.4;float bM=26.;
  for(int i=0;i<12;i++){vec3 p=o+d*(a+st*(float(i)+.5));float h=max(length(p)-1.,0.);float r=exp(-h/.0050)*st,m=exp(-h/.0018)*st;od0+=r;float ol=od(p,uSun);vec3 tr=exp(-bR*(od0+ol)-bM*(od0+ol)*.35);R+=r*tr;M+=m*tr;}
  float mu=dot(d,uSun),g=.80;float pr=.0597*(1.+mu*mu),pm=.0796*(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5);T=exp(-bR*od0);return (R*bR*pr+M*bM*pm)*8.5;}
float stars(vec3 d){vec3 p=d*230.;vec3 i=floor(p),f=fract(p)-.5;float h=h12(i.xy+i.z*17.31);float s=step(.9965,h);vec3 o=(h13(h*917.)-.5)*.6;return s*smoothstep(.13,.0,length(f-o))*(.3+3.*pow(fract(h*771.),6.));}
void main(){
  vec3 ro=uCam,rd=rayDir();vec2 h=sph(ro,rd,1.);vec3 col=vec3(0.);float t=h.x;vec3 T;bool hit=h.x>0.&&h.x<1e8;
  if(hit){vec3 p=ro+rd*t,n=normalize(p);vec2 uv=uvOf(n);float px=t*uTanFov*2./uRes.y/ max(dot(n,-rd),.15);
    float mu=dot(n,uSun);float dayK=smoothstep(-.02,.16,mu);vec3 dc=texture(tD,uv).rgb;dc*=dc;float cl=texture(tC,uv).r;
    float cfar=texture(tC,uv+vec2(-.0016,.0006)).r;cl=smoothstep(.12,.85,cl);
    col=dc*max(mu,0.)*3.2*vec3(1.,.9,.75);
    // sun glitter on water
    float water=smoothstep(.10,.03,dc.r+dc.g*.6-dc.b*.25);vec3 hv=normalize(uSun-rd);col+=water*vec3(1.,.62,.32)*pow(max(dot(n,hv),0.),220.)*9.*smoothstep(-.03,.05,mu);
    vec3 nt=texture(tN,uv).rgb;float l=max(max(nt.r,nt.g)-.075,0.);l=pow(l,1.35)*2.2;
    // break the 10-km texels into streets when we get close
    float close=smoothstep(.0032,.0006,px);vec2 g=vec2(uv.x*2.,uv.y)*vec2(cos(.68),1.);float det=1.;
    if(close>0.){vec3 q=n*1700.;float a=noise(q),b=noise(q*2.7+5.),c=noise(q*6.1+9.);float roads=smoothstep(.055,.0,abs(a-.5))+.8*smoothstep(.05,.0,abs(b-.5));float pts=smoothstep(.72,.95,c)*2.2;det=mix(1.,.22+2.1*roads+pts,close);}
    vec3 lc=mix(vec3(1.,.46,.13),vec3(1.,.80,.52),sat(l*1.1));col+=lc*l*det*(1.-smoothstep(-.08,.10,mu))*(1.-cl*.75)*6.5;
    // moonlit clouds and twilight
    vec3 cc=vec3(.020,.032,.055)*(.55+.45*dot(n,normalize(vec3(.3,.8,-.6))))+vec3(1.,.50,.24)*smoothstep(-.10,.06,mu)*smoothstep(.22,.02,mu)*.55+vec3(1.,.92,.82)*max(mu,0.)*1.7;float rel=sat(.8+(cl-smoothstep(.12,.85,cfar))*1.6);
    col=mix(col,cc*rel,cl*.86);col+=vec3(.0016,.0030,.0060);
    // arrival ripple over Beijing
    float ar=acos(clamp(dot(n,uBJ),-1.,1.));float au=uT-uOrb;if(au>0.){float R=au*.10;col+=vec3(1.,.58,.22)*(exp(-pow((ar-R)/(.0022+R*.05),2.))*4.*exp(-au*3.)+.00005/(ar*ar+.00002)*exp(-au*1.5));}
  }
  vec3 sc=atmo(ro,rd,hit?t:1e9,T);col=col*T+sc;
  if(!hit){col+=vec3(.75,.85,1.)*stars(rd)*T*.55;float mw=fbm3(rd*3.+4.)*exp(-pow(dot(rd,normalize(vec3(.35,.75,.45))),2.)*9.);col+=vec3(.016,.018,.028)*mw*mw*2.;
    float s=dot(rd,uSun);col+=vec3(1.,.90,.74)*smoothstep(.99996,.99999,s)*240.*T;col+=vec3(1.,.60,.28)*(.0009/(1.-s+.0009))*1.2*T.g;}
  // spark and its trail
  vec3 pa=uTrail[0];for(int i=0;i<24;i++){vec3 q=uTrail[i]-ro;float s=dot(q,rd);if(s>0.&&(!hit||s<t+.02)){float b=length(q-rd*s);float k=float(i)/23.;float w=.00000012+.0000012*k;col+=(i==0?vec3(1.,.72,.40)*.0000040/(b*b+.0000009):vec3(1.,.42,.10)*.00000085*pow(1.-k,2.)/(b*b+w))*step(uT,uOrb+.03);}}
  outColor=vec4(col,1.);if(hit)writeDepth(ro+rd*t);else gl_FragDepth=.99999;
}`;
export async function earthScene(E) {
  const o = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8, wrapS: THREE.RepeatWrapping };
  const [n, d, c] = await Promise.all([tex(night, o), tex(day, o), tex(clouds, o)]); const D = 2 * BAR, TO = BAR * 1.62;
  const sun = geo(24, -9).normalize();
  const march = E.march(frag, { tN: { value: n }, tD: { value: d }, tC: { value: c }, uSun: { value: sun }, uBJ: { value: BJ }, uTrail: { value: Array.from({ length: 24 }, () => V3(0, 0, 0)) }, uOrb: { value: TO } });
  const cam = T => { const lat = key([[-.1, 17], [BAR * .8, 25], [BAR * 1.5, 34.5], [D, 39.6]], T), lon = key([[-.1, 131], [BAR * .8, 128], [BAR * 1.5, 119], [D, 116.6]], T), r = key([[-.1, 1.62], [BAR * .7, 1.60], [BAR * 1.35, 1.36], [BAR * 1.75, 1.115], [D, 1.012]], T); return geo(lat, lon, r); };
  const tar = T => geo(key([[-.1, 33], [BAR * .7, 36], [D, 39.9]], T), key([[-.1, 84], [BAR * .7, 100], [BAR * 1.4, 116.4], [D, 116.4]], T), key([[-.1, 1.0], [BAR * .6, 1.0], [BAR * 1.2, 1], [D, 1]], T));
  const orb = T => { const f = Math.min(1, Math.max(0, T / TO)), e = f * f * (1.6 - .6 * f); const a = geo(lerp(24, 39.9, e), lerp(141, 116.4, Math.pow(e, .85)), 1 + .42 * Math.pow(1 - e, 1.25)); return a; };
  return { name: 'earth', march, update(T) { const U = march.uniforms.uTrail.value; for (let i = 0; i < 24; i++) U[i].copy(orb(T - i * .011)); },
    camera: T => ({ pos: cam(T), tar: tar(T), up: geo(90, 0).lerp(cam(T).normalize(), .35), fov: key([[0, 40], [BAR, 38], [D, 58]], T), roll: lerp(-.32, .0, ss(0, BAR * 1.4, T)) + ss(BAR * 1.5, D, T) * .5, near: .0005, far: 20, lim: .35 }) };
}
