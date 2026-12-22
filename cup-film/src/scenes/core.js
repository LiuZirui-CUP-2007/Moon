import * as THREE from 'three';
import { BAR, CUT, bar, clamp, soft, lerp, ss, sss } from '../timeline.js';
import { CL, RR, framed, rig, toFrame, headLight, progress } from '../path.js';
import { PATHG } from '../glsl.js';
// Ten kilometres of rock, then the heart of the planet.  The shaft falls away on the third bar and leaves one thing in the dark:
// a ball of molten iron whose limb is exactly the emblem's left circle.
const frag = PATHG + /* glsl */`
uniform vec3 uHead,uC;uniform float uRc,uX,uEnd,uPul,uHot; // core centre and radius; how far we have fallen, where the shaft ends
const vec2 AX=vec2(-.07,.015);
float strata(vec3 p){return p.z*.62+p.y*.30-p.x*.12+.55*noise(p*.9)+.16*noise(p*3.1);}
float shaft(vec3 p){vec2 q=p.xy-AX;float r=length(q),f=max(p.z-uEnd,0.);
  float s=strata(p)*3.4,l=floor(s),k=fract(s);float led=(h11(l)*.085+.030*h11(l+7.7))*smoothstep(0.,.10,k)*smoothstep(1.,.80,k);
  float n=noise(p*2.6)*.17+noise(p*6.7)*.085+(1.-abs(noise(p*13.)*2.-1.))*.040+noise(p*31.)*.014;
  return .74+.10*sin(p.z*.7)+f*f*1.6+f*.9-r-led-n;}
vec3 nrm(vec3 p,float e){vec2 k=vec2(1,-1);return normalize(k.xyy*shaft(p+k.xyy*e)+k.yyx*shaft(p+k.yyx*e)+k.yxy*shaft(p+k.yxy*e)+k.xxx*shaft(p+k.xxx*e));}
float ember(vec3 rd,float s,float sp){vec3 q=rd*s;q.z*=.35;q+=vec3(uTime*.05,-uTime*.03,uTime*sp);vec3 i=floor(q),f=fract(q)-.5;float h=h12(i.xy+i.z*17.3);vec3 o=(h13(h*917.)-.5)*.7;return step(.965,h)*smoothstep(.075,.0,length(f-o))*fract(h*771.);}
vec3 iron(vec3 n,float mu,float px){ // plates of darker slag riding on white-hot metal
  float t=uTime*.36;vec3 q=n*4.4;vec3 w=vec3(fbm3(q+t),fbm3(q+vec3(5.2,1.3,2.8)-t),fbm3(q+vec3(1.7,9.2,4.1)+t*.7))-.5;vec3 u=q*1.15+w*2.6;
  float a=fbm5(u*1.5+t*.8),c=1.-abs(noise(u*3.1+3.)*2.-1.),d=1.-abs(noise(u*7.3+w*2.+9.)*2.-1.),e=noise(u*23.);
  float big=smoothstep(.34,.70,fbm3(n*1.9+t*.4+w*.25));float heat=pow(c,11.)*.80+pow(d,14.)*.42+smoothstep(.56,.80,a)*.85;heat*=.22+1.25*big;heat+=.045*e;
  float cool=.35+.65*smoothstep(.35,.62,a+.12*e);
  vec3 col=vec3(.055,.0065,.0020)*cool+vec3(1.,.115,.012)*heat*1.15+vec3(1.,.46,.10)*pow(sat(heat),2.4)*2.6+vec3(1.,.80,.46)*pow(sat(heat-.35),3.)*5.5;
  return col*(.50+.62*mu)+vec3(1.,.17,.025)*pow(1.-mu,3.2)*.62;}
void main(){
  vec3 ro=uCam,rd=rayDir();float J=ign(gl_FragCoord.xy+fract(uTime*3.1)*61.);
  // the core
  vec3 oc=ro-uC;float b=dot(oc,rd),cc=dot(oc,oc)-uRc*uRc,h=b*b-cc;float tc=h>0.?-b-sqrt(h):1e9;float miss=sqrt(max(dot(oc,oc)-b*b,0.))/uRc; // 1 = limb
  vec3 col=vec3(0.);float ang=length(cross(normalize(-oc),rd));
  // dark mantle: slow, barely glowing convection far behind
  {vec3 q=rd*2.6+vec3(0.,0.,uTime*.03);float w=fbm3(q+3.);float m=fbm5(q*1.9+w*2.2);float g=smoothstep(.40,.95,m)*.55;float near=exp(-(miss-1.)*.42);col+=(vec3(.050,.0052,.0018)*g*1.1+vec3(.0050,.0016,.0018))*(.25+1.1*near);}
  if(h>0.){vec3 p=ro+rd*tc,n=normalize(p-uC);col=iron(n,sat(dot(n,-rd)),0.);}
  else{ // corona: thin, streaming outwards
    vec3 r3=ro+rd*(-b)-uC;vec3 dir=r3/length(r3);float x=miss-1.;float st=fbm3(dir*5.5+vec3(0.,0.,-uTime*.95)+x*1.5);float ray=fbm3(vec3(dir.xy*13.,x*1.8-uTime*1.7));
    col+=vec3(1.,.20,.032)*(exp(-x*8.5)*.55+exp(-x*2.3)*.105)*(.45+1.1*st)+vec3(1.,.50,.14)*exp(-x*30.)*.85*(.6+.8*ray)+vec3(1.,.16,.03)*exp(-x*1.7)*.10*smoothstep(.45,.85,ray);
    {float H=.55*pow(noise(dir*4.3+vec3(uTime*.42,3.,uTime*.30)),3.2)+.05*ray;float tg=fbm3(vec3(dir*11.)+vec3(0.,0.,x*7.-uTime*2.6));float f=smoothstep(H,H*.25,x+.10*(tg-.5));col+=(vec3(1.,.24,.035)*.85+vec3(1.,.55,.16)*exp(-x*16.))*f*smoothstep(.30,.68,tg)*1.15;}   // flames
    // seismic shells: hair-thin spheres that keep leaving the core
    for(int i=0;i<3;i++){float u=fract(uTime*.352+float(i)/3.);float R=1.04+3.4*u;float dd=abs(miss-R);col+=vec3(1.,.36,.10)*.085*(1.-u)*(1.-u)*smoothstep(0.,.08,u)*exp(-dd*dd*5200.)*(.35+.9*smoothstep(.3,.7,noise(dir*3.+float(i)*7.)));}}
  col*=uHot;
  // the shaft
  float t=.02;bool hit=false;vec3 lit=normalize(uC-ro);
  if(ro.z<uX+1e3){vec3 o=vec3(ro.xy,uX-ro.z),v=vec3(rd.xy,-rd.z);if(o.z<uEnd+.2){for(int i=0;i<90;i++){vec3 p=o+v*t;if(p.z>uEnd+1.2)break;float d=shaft(p);if(d<.0011*t+.0003){hit=true;break;}t+=d*.62;if(t>26.)break;}
    if(hit&&t<tc){vec3 p=o+v*t;float e=max(.0012,.0011*t);vec3 n=nrm(p,e);float ao=sat(shaft(p+n*.05)/.05)*.5+.5*sat(shaft(p+n*.22)/.22);float s=strata(p),l=floor(s*3.4);
      vec3 a=mix(vec3(.105,.064,.040),vec3(.028,.031,.038),smoothstep(.25,.75,h11(l+3.)));a=mix(a,vec3(.16,.115,.075),step(.86,h11(l*1.7)));a*=.6+.8*noise(p*31.);float dp=sat((p.z-uEnd+7.)/7.);a=mix(a,vec3(.040,.016,.011),dp*.7);
      vec3 toC=vec3(uC.xy,uX-uC.z)-p;float dc=length(toC);toC/=dc;                                                 // lit from below by the core
      float dif=sat(dot(n,toC));col=a*vec3(1.,.30,.075)*dif*(.55+5.5*dp*dp)*ao*uHot;col+=a*vec3(1.,.36,.10)*pow(sat(1.-dot(n,-v)),4.)*.8*dp;
      vec3 hl=vec3(uHead.xy,uX-uHead.z)-p;float hd=dot(hl,hl);col+=a*vec3(1.,.55,.20)*(.35+.65*sat(dot(n,normalize(hl))))*.42/(hd+.05)*ao;
      float vein=pow(1.-abs(noise(p*vec3(4.6,4.6,2.9)+noise(p*9.)*.8)*2.-1.),60.)*smoothstep(.42,.62,noise(p*1.7+11.));col+=vec3(1.,.36,.060)*vein*(.05+2.4*dp*dp*dp+.05*uPul);                  // oil high up, magma further down
      float wet=pow(sat(dot(n,normalize(normalize(hl)-v))),42.);col+=vec3(1.,.62,.28)*wet*.055/(hd+.12);
      col=mix(col,vec3(.055,.012,.005)*uHot,1.-exp(-t*(.05+.10*dp)));}else hit=false;}}
  float em=ember(rd,34.,.55)+ember(rd.yxz,61.,.9)*.7;col+=vec3(1.,.42,.10)*em*(hit?.5:1.6)*uHot;
  col+=vec3(1.,.50,.17)*lineGlow((ro+rd*(-ro.z/rd.z)).xy,.10)*.05;
  outColor=vec4(col,1.);if(hit)writeDepth(ro+rd*t);else writeDepth(h>0.?ro+rd*tc:ro+rd*20.);
}`;
export function coreScene(E, A) {
  const END = 34, V = 3.3, OPEN = bar(3) - .42, v = new THREE.Vector3(), march = E.march(frag, { uHead: { value: new THREE.Vector3() }, uC: { value: new THREE.Vector3() }, uRc: { value: 1 }, uX: { value: 0 }, uEnd: { value: END }, uPul: { value: 0 }, uHot: { value: 1 }, tP: { value: A.pathd }, uD: { value: new THREE.Vector4() } }), h = new THREE.Vector3();
  // the fall: fast out of the well, still faster at the end of the shaft, then it eases to rest in front of the core
  const far = t => Math.exp(lerp(Math.log(11), 0, sss(bar(2) - .9, bar(3) + .50, t))); // distance to the core, in units of where it finally stands
  return { name: 'core', march, camera: framed({ K: 1 }, CUT.core), update(T, t) {
    const U = march.uniforms, c = rig(t).pos, s = far(t), d = c.z; v.set(CL[0], CL[1], 0).sub(c).multiplyScalar(s).add(c); U.uC.value.copy(v); U.uRc.value = RR * d / Math.hypot(d, RR) * .992; // seen under exactly the angle of the ring once s = 1
    U.uX.value = END + d + (t - OPEN) * V + 1.6 * Math.max(0, t - OPEN) ** 2 - 1.2 * Math.max(0, OPEN - t) ** 1.5; U.uPul.value = soft(t, 5); U.uHot.value = .55 + .45 * ss(bar(2), bar(3) + .4, t);
    toFrame({}, headLight(t, h), U.uHead.value); U.uD.value.set(progress('larc', t), progress('rarc', t), 0, 0); } };
}
