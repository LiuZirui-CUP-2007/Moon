import * as THREE from 'three';
import { BAR, BEAT, key, ss, lerp } from '../timeline.js';
import { V3, rng } from '../lib.js';
const TB = BAR * 1.75; // bloom of the firework (lyric "绽放")
const frag = /* glsl */`
uniform float uTB;
vec3 fireRamp(float x){x=max(x,0.);return vec3(1.,.16,.006)*x*1.5+vec3(1.,.40,.045)*x*x*2.6+vec3(.9,.72,.5)*x*x*x*x*2.2;}
float ring(vec2 p,float s,float t,float z,out float a){float r=length(p);a=atan(p.y,p.x);float sp=a*s-log(max(r,.05))*2.6-t*5.;vec3 q=vec3(cos(sp)*r*1.5,sin(sp)*r*1.5,z*1.6+t*.8);
  float w=fbm3(q*1.7);float R=1.02+.10*sin(sp*2.);float th=.30+.30*w;float d=length(vec2(r-R,z*1.25))-th*.55;float body=smoothstep(.26,-.10,d+(w-.5)*.55);
  // tongues peeling off along the spiral
  float arm=pow(.5+.5*sin(sp*3.+w*4.),3.)*smoothstep(2.1,1.0,r)*smoothstep(.45,.9,r)*exp(-z*z*5.);return body*(.35+1.1*w)+arm*.35*w;}
float dens(vec3 p,out float sm){
  float t=uT;float fr=1.-smoothstep(-6.5,-2.8,p.z);float d=0.;sm=0.;
  if(fr>0.){float r=length(p.xy);float a=atan(p.y,p.x)+p.z*.28+t*1.3;vec3 q=vec3(cos(a)*r,sin(a)*r,p.z*.62-t*7.5);float n=fbm3(q*1.25+vec3(0,0,fbm3(q*.7)*1.5));float n2=noise(q*5.2);
    float wall=smoothstep(.55,2.0,r+(n-.5)*1.9);d+=fr*wall*smoothstep(.42,.86,n+.12*(n2-.5))*1.5;sm+=fr*wall*.16;}
  float k=smoothstep(-5.,-2.5,p.z)*smoothstep(uTB+.16,uTB-.05,uT);
  if(k>0.&&abs(p.z)<1.4){float a1,a2;float x=ring(p.xy-vec2(-1.07,0.),1.,t,p.z,a1),y=ring(p.xy-vec2(1.07,0.),1.,t+1.7,p.z,a2);d+=k*max(x,y)*1.55;}
  return d;}
void main(){
  vec3 ro=uCam,rd=rayDir();vec3 col=vec3(0.);float T=1.;float j=ign(gl_FragCoord.xy+fract(uTime*3.7)*97.);
  float tb=(-1.5-ro.z)/max(rd.z,.05),te=(1.5-ro.z)/max(rd.z,.05);bool tun=ro.z<-3.;
  float t=tun?.1+j*.15:max(tb,.05)+j*.06;float tm=min(te,22.);
  for(int i=0;i<64;i++){if(t>tm||T<.02)break;vec3 p=ro+rd*t;float sm;float d=dens(p,sm);float st=tun&&p.z<-2.?max(.07,t*.045):.062;
    if(d>.004||sm>0.){float e=d*d*.46+d*.05;vec3 c=fireRamp(e);float a=1.-exp(-(d*1.9+sm*.5)*st*2.2);col+=T*c*a*.95;T*=1.-a*.92;}
    t+=st*(d>.004?1.:1.5);}
  // ignition front
  float ig=exp(-uT*7.);col+=vec3(1.,.55,.24)*ig*5.;
  // twin cores
  float glow=smoothstep(BARF*.55,BARF*1.2,uT);
  for(int s=-1;s<=1;s+=2){vec3 L=vec3(float(s)*1.07,0.,0.)-ro;float b=length(L-rd*dot(L,rd));col+=vec3(1.,.36,.08)*glow*.012/(b*b+.10)*step(uT,uTB+.05);}
  float bu=uT-uTB;if(bu>-.25){float r=length((vUv*2.-1.)*vec2(uAspect,1.));float cr=exp(-max(bu,0.)*7.)*smoothstep(-.25,.0,bu);col+=vec3(1.,.52,.20)*cr*(3.6*exp(-r*2.9)+.02);
    float R=bu*3.4;if(bu>0.)col+=vec3(1.,.42,.12)*exp(-pow((r-R)*7.,2.))*exp(-bu*5.)*2.5;}
  outColor=vec4(col,1.);gl_FragDepth=.99999;
}`.replaceAll('BARF', BAR.toFixed(5));
// sparks as motion streaks: head = trajectory(t), tail = trajectory(t - d)
export function sparks(n, vertexTraj, o = {}) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3)); g.setIndex([0, 2, 1, 1, 2, 3]);
  const R = rng(o.seed ?? 11), a = new Float32Array(n * 4), b = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) { a[i] = R(); b[i] = R(); }
  g.setAttribute('a', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('b', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: o.depthTest ?? true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, w: { value: o.width ?? .008 }, gain: { value: 1 }, ...(o.uniforms ?? {}) },
    vertexShader: `attribute vec4 a,b;uniform float t,w,gain;varying vec2 q;varying vec3 c;${o.head ?? ''}
    vec4 traj(float t,out vec3 col,out float size){${vertexTraj}}
    void main(){vec3 c0,c1;float s0,s1;vec4 h=traj(t,c0,s0);vec4 l=traj(t-${(o.streak ?? .022).toFixed(4)},c1,s1);vec4 A=viewMatrix*vec4(l.xyz,1.),B=viewMatrix*vec4(h.xyz,1.);
      if(h.w<=0.||l.w<=0.||distance(h.xyz,l.xyz)>${(o.maxLen ?? .95).toFixed(3)}||A.z>-.02||B.z>-.02){gl_Position=vec4(2.,2.,2.,1.);return;}
      vec2 sa=A.xy/-A.z,sb=B.xy/-B.z;vec2 d=sb-sa;float L=length(d);d=L>1e-5?d/L:vec2(1.,0.);vec4 P=mix(A,B,position.x);float pw=max(w*s0,-P.z*.0011);P.xy+=vec2(-d.y,d.x)*position.y*pw+d*(position.x*2.-1.)*pw;
      q=vec2(position.x,position.y);c=c0*gain*min(1.,w*s0/pw)*h.w;gl_Position=projectionMatrix*P;}`,
    fragmentShader: `varying vec2 q;varying vec3 c;void main(){float f=1.-abs(q.y);f*=f;gl_FragColor=vec4(c*f*(.15+.85*q.x*q.x),1.);}` });
  const M = new THREE.Mesh(g, m); M.frustumCulled = false; return M;
}
export function fireScene(E) {
  const march = E.march(frag, { uTB: { value: TB } }), scene = new THREE.Scene();
  const emb = sparks(1600, `float id=a.x*40.;float per=.5+a.y*.7;float k=(t+a.z*per)/per;float cyc=floor(k);float f=fract(k)*per;vec3 r=fract(sin(vec3(a.x*91.7+cyc*3.1,a.w*57.3+cyc*7.7,b.x*33.1+cyc*1.3))*4371.5);
    float an=r.x*6.283,ra=.35+1.3*sqrt(r.y);float z=-15.+15.*r.z;vec3 p=vec3(cos(an+f*2.)*ra*(1.+f*.5),sin(an+f*2.)*ra*(1.+f*.5)+f*f*.4,z-f*3.5);col=vec3(1.,.42,.10)*(6.+20.*b.y*b.y);size=.5+b.z;return vec4(p,smoothstep(0.,.08,f)*smoothstep(per,per*.5,f)*step(z,-2.5));`, { width: .007, streak: .03 });
  const orbit = sparks(2600, `float s=a.x<.5?-1.:1.;float per=.7+a.y;float k=(t+a.z*per)/per;float cyc=floor(k);float f=fract(k);float u=fract(sin(a.w*77.7+cyc*5.3)*917.3);float an=u*6.283+f*per*4.6;float ra=1.02+f*f*(.5+1.1*b.x)*(b.y>.5?1.:-.35);vec3 p=vec3(s*1.07+cos(an)*ra,sin(an)*ra,(b.z-.5)*.5+f*(b.w-.5)*1.2);
    col=vec3(1.,.46,.12)*(5.+26.*b.y*b.y);size=.5+b.x*.8;return vec4(p,smoothstep(0.,.1,f)*smoothstep(1.,.4,f)*smoothstep(${(BAR * .5).toFixed(3)},${(BAR * .95).toFixed(3)},t)*step(t,${(TB + .02).toFixed(3)}));`, { width: .0065, streak: .02, seed: 5 });
  const burst = sparks(7000, `float u=t-${TB.toFixed(4)};if(u<.0)return vec4(0.);float z=a.x*2.-1.,an=a.y*6.2832,rr=sqrt(1.-z*z);vec3 d=vec3(rr*cos(an),rr*sin(an),z);float sh=a.z<.55?1.:.55;float v=(13.5+2.6*(b.x-.5))*sh;float kk=4.6;vec3 o=vec3((a.w<.5?-1.07:1.07)*.35,0.,0.);
    vec3 p=o+d*v*(1.-exp(-kk*u))/kk+vec3(0.,-1.1*u*u,0.);float tw=.55+.45*sin(u*60.*(.5+b.y)+b.z*40.);col=mix(vec3(1.,.72,.40),vec3(1.,.36,.07),clamp(u*2.2,0.,1.))*(20.*exp(-u*2.4)*(sh>.9?1.:.8)*mix(1.,tw,clamp(u*3.,0.,1.)));size=.7+b.w*.7;return vec4(p,1.);`, { width: .0085, streak: .045, seed: 9 });
  scene.add(emb, orbit, burst);
  const pz = T => key([[-.1, -15.5], [BAR * .5, -9.5], [BAR, -5.0], [BAR * 1.5, -4.3], [BAR * 2, -5.6]], T);
  return { name: 'fire', march, scene, update(T) { for (const s of [emb, orbit, burst]) s.material.uniforms.t.value = T; },
    camera: T => ({ pos: V3(Math.sin(T * 1.3) * .15 * ss(2.2, .4, T), .05 + Math.sin(T * 2.1) * .1, pz(T)), tar: V3(0, 0, pz(T) + 6), fov: key([[0, 82], [BAR, 60], [BAR * 2, 56]], T), roll: lerp(1.2, 0, ss(0, BAR * .95, T)), near: .02, far: 80, look: true, lim: .7 }) };
}
