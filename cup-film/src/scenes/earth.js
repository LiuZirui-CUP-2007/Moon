import * as THREE from 'three';
import { BAR, CUT, kick, ss, lerp } from '../timeline.js';
import { rig, R_OUT } from '../path.js';
import { V3 } from '../lib.js';
import night from '../../assets/night.jpg'; import day from '../../assets/day.jpg'; import clouds from '../../assets/clouds.jpg';
import { tex } from '../assets.js';
const geo = (lat, lon, r = 1) => { const a = lat * Math.PI / 180, o = lon * Math.PI / 180; return V3(Math.cos(a) * Math.cos(o) * r, Math.sin(a) * r, -Math.cos(a) * Math.sin(o) * r); };
const frag = /* glsl */`
uniform sampler2D tN,tD,tC;uniform vec3 uSun,uLit;uniform float uVis; // uSun: where the sun is seen, uLit: where its light comes from (cheated towards the lens so there is a day side to look at)
vec2 uvOf(vec3 n){return vec2(atan(-n.z,n.x)/PI,asin(clamp(n.y,-1.,1.))/PI+.5);} // the maps hold only the eastern hemisphere
vec2 sph(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;if(h<0.)return vec2(1e9,-1e9);h=sqrt(h);return vec2(-b-h,-b+h);}
const float RA=1.022;
float od(vec3 p,vec3 d){float s=sph(p,d,RA).y/4.;float o=0.;for(int i=0;i<4;i++){vec3 q=p+d*s*(float(i)+.5);o+=exp(-max(length(q)-1.,0.)/.0050);}vec2 g=sph(p,d,.9985);return o*s+(g.x>0.&&g.x<1e8?30.:0.)*.02;}
vec3 atmo(vec3 o,vec3 d,float tm,out vec3 T){vec2 s=sph(o,d,RA);T=vec3(1.);if(s.y<0.||s.x>1e8)return vec3(0.);float a=max(s.x,0.),b=min(s.y,tm);if(b<=a)return vec3(0.);
  float st=(b-a)/12.;vec3 R=vec3(0.),M=vec3(0.);float od0=0.;vec3 bR=vec3(5.8,13.5,33.1)*4.4;float bM=26.;
  for(int i=0;i<12;i++){vec3 p=o+d*(a+st*(float(i)+.5));float h=max(length(p)-1.,0.);float r=exp(-h/.0050)*st,m=exp(-h/.0018)*st;od0+=r;float ol=od(p,uLit);vec3 tr=exp(-bR*(od0+ol)-bM*(od0+ol)*.35);R+=r*tr;M+=m*tr;}
  float mu=dot(d,uLit),g=.80;float pr=.0597*(1.+mu*mu),pm=.0796*(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5);T=exp(-bR*od0);return (R*bR*pr+M*bM*pm)*8.5;}
float stars(vec3 d){vec3 p=d*230.;vec3 i=floor(p),f=fract(p)-.5;float h=h12(i.xy+i.z*17.31);float s=step(.9965,h);vec3 o=(h13(h*917.)-.5)*.6;return s*smoothstep(.13,.0,length(f-o))*(.3+3.*pow(fract(h*771.),6.));}
void main(){
  vec3 ro=uCam,rd=rayDir();vec2 h=sph(ro,rd,1.);vec3 col=vec3(0.);float t=h.x;vec3 T;bool hit=h.x>0.&&h.x<1e8;
  if(hit){vec3 p=ro+rd*t,n=normalize(p);vec2 uv=uvOf(n);float px=t*uTanFov*2./uRes.y/ max(dot(n,-rd),.15);
    vec3 ea=normalize(vec3(n.z,0.,-n.x)),no=cross(n,ea);float ph=PI*max(sqrt(1.-n.y*n.y),.2);vec2 e=vec2(1./2048.,0.);
    vec3 m0=texture(tC,uv,-.7).rgb;float bx=texture(tC,uv+e.xy,-.7).r-texture(tC,uv-e.xy,-.7).r,by=texture(tC,uv+e.yx,-.7).r-texture(tC,uv-e.yx,-.7).r;vec3 nb=normalize(n-(ea*bx+no*by)*.85);
    float mu=dot(n,uLit),mb=dot(nb,uLit);vec3 dc=texture(tD,uv,-.7).rgb;dc=pow(dc,vec3(1.95));float cl=m0.b;
    vec3 lt=uLit-n*mu;vec2 sh=vec2(dot(lt,ea)/ph,dot(lt,no)/PI);float cfar=texture(tC,uv+sh*.006).b,csh=smoothstep(.12,.85,texture(tC,uv+sh*.010).b);cl=smoothstep(.10,.80,cl);
    float day=smoothstep(-.04,.30,mu);col=dc*(max(mb,0.)*3.7*(1.-.62*csh)+day*.30)*mix(vec3(1.,.62,.36),vec3(1.,.96,.90),smoothstep(.02,.42,mu));
    // sun glitter on water
    float water=smoothstep(.10,.03,dc.r+dc.g*.6-dc.b*.25);vec3 hv=normalize(uLit-rd);col+=water*vec3(1.,.70,.42)*(pow(max(dot(n,hv),0.),90.)*2.2+pow(max(dot(n,hv),0.),14.)*.10)*smoothstep(-.03,.10,mu);
    vec3 nt=texture(tN,uv,-.7).rgb;float l=max(max(nt.r,nt.g)-.075,0.);l=pow(l,1.35)*2.2;
    // break the 10-km texels into streets when we get close
    float close=smoothstep(.0032,.0006,px);vec2 g=vec2(uv.x*2.,uv.y)*vec2(cos(.68),1.);float det=1.;
    if(close>0.){vec3 q=n*1700.;float a=noise(q),b=noise(q*2.7+5.),c=noise(q*6.1+9.);float roads=smoothstep(.055,.0,abs(a-.5))+.8*smoothstep(.05,.0,abs(b-.5));float pts=smoothstep(.72,.95,c)*2.2;det=mix(1.,.22+2.1*roads+pts,close);}
    vec3 lc=mix(vec3(1.,.46,.13),vec3(1.,.80,.52),sat(l*1.1));col+=lc*l*det*(1.-smoothstep(-.08,.10,mu))*(1.-cl*.70)*15.;
    // moonlit clouds and twilight
    vec3 cc=vec3(.040,.064,.110)*(.55+.45*dot(n,normalize(vec3(.3,.8,-.6))))+vec3(1.,.50,.24)*smoothstep(-.10,.06,mu)*smoothstep(.22,.02,mu)*.55+mix(vec3(1.,.66,.40),vec3(1.,.96,.92),smoothstep(.02,.45,mu))*max(mu,0.)*2.5;float rel=sat(.8+(cl-smoothstep(.12,.85,cfar))*1.6);
    col=mix(col,cc*rel,cl*.86);col+=dc*vec3(.07,.11,.19)*1.5+vec3(.0016,.0030,.0060);
  }
  vec3 sc=atmo(ro,rd,hit?t:1e9,T);col=col*T+sc;
  {float b=length(cross(ro,rd));vec3 q=normalize(ro+rd*dot(-ro,rd));vec3 sp=normalize(uSun-normalize(ro)*dot(uSun,normalize(ro)));float w=pow(sat(.5+.5*dot(q,sp)),3.);float h=b-1.;float rim=h<0.?exp(h*46.)*.55:exp(-h*78.);
    col+=(vec3(.10,.30,.95)*rim*.26+vec3(.30,.55,1.)*exp(-abs(h)*150.)*.28)*(.45+1.4*w)+vec3(1.,.50,.18)*(h<0.?exp(h*120.):exp(-h*105.))*w*w*1.7;}
  if(!hit){col+=vec3(.75,.85,1.)*stars(rd)*T*.55;float mw=fbm3(rd*3.+4.)*exp(-pow(dot(rd,normalize(vec3(.35,.75,.45))),2.)*9.);col+=vec3(.016,.018,.028)*mw*mw*2.;
}
  // the sun on the edge: a clean disc, a corona, six soft rays and a ring of light around it, all of it spilling over the limb
  {float a=acos(clamp(dot(rd,uSun),-1.,1.));vec3 X=normalize(cross(uSun,vec3(0.,1.,0.))),Y=cross(X,uSun);float f=atan(dot(rd,Y),dot(rd,X));
    if(!hit)col+=vec3(1.,.94,.82)*smoothstep(.0165,.0145,a)*46.*T;float ray=pow(abs(cos(f*3.+.35)),70.)*exp(-a*13.)*.75+pow(abs(cos(f*7.+1.1)),26.)*exp(-a*24.)*.35;
    vec3 k=vec3(1.,.74,.42)*(.00062/(a*a+.00042)+exp(-a*26.)*.85+ray)+vec3(1.,.50,.20)*exp(-a*7.5)*.26;vec3 q=(vec3(a)-vec3(.1500,.1545,.1590))/.0065;k+=vec3(1.,.80,.55)*exp(-q*q)*.16+vec3(1.,.55,.25)*smoothstep(.150,.05,a)*.035;col+=k*uVis*(hit?.72:1.);}
  outColor=vec4(col,1.);if(hit)writeDepth(ro+rd*t);else gl_FragDepth=.99999;
}`;
export async function earthScene(E) {
  const o = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8, wrapS: THREE.RepeatWrapping };
  const [n, d, c] = await Promise.all([tex(night, o), tex(day, o), tex(clouds, o)]); 
  const march = E.march(frag, { tN: { value: n }, tD: { value: d }, tC: { value: c }, uSun: { value: V3(0, 0, 1) }, uLit: { value: V3(0, 0, 1) }, uVis: { value: 0 } });
  // seal axes -> globe axes: China faces the lens, north is up, the planet turns slowly under the fixed line
  const M = new THREE.Matrix4(), basis = T => { const z = geo(lerp(20, 27, ss(-.3, 2.1 * BAR, T)), 90 + T * 6.5), x = V3(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x); return M.makeBasis(x, y, z); };
  // radius that puts the limb of a sphere exactly behind the ring, given the camera distance
  const cam = T => { const q = rig(CUT.earth + T), rs = R_OUT * q.dist / Math.hypot(q.dist, R_OUT), m = basis(T); q.pos.applyMatrix4(m).multiplyScalar(1 / rs); q.up.applyMatrix4(m); q.near = .05; q.far = 30; q.focus = q.dist / rs; return q; };
  return { name: 'earth', march, camera: cam, update(T, t) { // sunrise at two o'clock, exactly where the pen will be when the next world arrives
      const q = rig(t), B = basis(T), U = march.uniforms, up = ss(-.35, .75, T), k = R_OUT * lerp(.985, 1.052, up), a = .80; U.uSun.value.set(Math.cos(a) * k, Math.sin(a) * k, 0).sub(q.pos).applyMatrix4(B).normalize();
      U.uLit.value.set(Math.cos(a) * .80, Math.sin(a) * .80, lerp(-.14, .22, up)).normalize().applyMatrix4(B); U.uVis.value = lerp(.25, 1, up) * (1 + .14 * kick(t, 6)); } };
}
