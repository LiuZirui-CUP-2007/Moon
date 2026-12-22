import * as THREE from 'three';
import { BAR, CUT, kick } from '../timeline.js';
import { framed, progress, STROKES, timeAt, pointAt } from '../path.js';
import { PATHG } from '../glsl.js';
import { rng } from '../lib.js';
// A furnace whose burners are the line itself: flame stands on every stroke that has been drawn.
const K = 4.12;
const frag = PATHG + /* glsl */`
uniform float uPulse;
vec3 fireRamp(float x){x=max(x,0.);return vec3(1.,.16,.006)*x*1.5+vec3(1.,.40,.045)*x*x*2.6+vec3(.9,.72,.5)*x*x*x*x*2.2;}
float dens(vec3 p){
  vec3 q=vec3(p.xy*1.55-vec2(0.,uTime*3.3),p.z*1.9+uTime*.7);float w=fbm3(q);float w2=noise(q*3.1+vec3(0.,-uTime*3.,0.));
  // flames climb: look for their burner below and a little to the side
  vec2 lick=vec2((noise(q*.8+11.)-.5)*.75,-(.06+1.05*w*w));
  vec3 a=pathMap((p.xy+lick*.45)/KS),b=pathMap((p.xy+lick*1.25)/KS);
  float da=length(vec2(a.y*KS,p.z*1.1)),db=length(vec2(b.y*KS,p.z*1.3));
  float fa=smoothstep(.30,.0,da+(w-.5)*.30)*drawn(a.z,.05),fb=smoothstep(.27,-.02,db+(.60-w)*.46+(w2-.5)*.12)*drawn(b.z,.05);
  return max(fa*(.42+1.0*w),fb*(.25+1.1*w*w2*2.1))*(1.+.35*uPulse);}
float brick(vec2 p,out float id){p*=vec2(1.55,3.4);float r=floor(p.y);p.x+=.5*mod(r,2.);vec2 c=floor(p),f=fract(p);id=h12(c+3.);vec2 e=min(f,1.-f)*vec2(1.,.46);return smoothstep(.012,.035,min(e.x,e.y));}
void main(){
  vec3 ro=uCam,rd=rayDir();float W=-1.25;float tw=(W-ro.z)/rd.z;vec3 pw=ro+rd*tw;
  // refractory brick wall behind the burners, lit by the fire in front of it
  float id;float m=brick(pw.xy,id);float n=fbm5(vec3(pw.xy*2.3,2.));vec2 s=pw.xy/KS;float gl=0.;
  for(int i=0;i<4;i++){float r=.03+.085*float(i);for(int k=0;k<5;k++){float a=float(k)*1.2566+float(i)*.7;vec3 q=pathMap(s+vec2(cos(a),sin(a))*r);gl+=drawn(q.z,.05)*exp(-q.y*13.)*.05*(1.6-.3*float(i));}}
  float fl=.82+.30*noise(vec3(uTime*7.,3.,1.))+.25*uPulse;vec3 alb=mix(vec3(.10,.085,.075),mix(vec3(.30,.17,.10),vec3(.44,.28,.17),id),m)*(.45+.9*n);alb*=1.-.55*smoothstep(.55,.72,fbm3(vec3(pw.xy*.9,7.)));
  float bump=.75+.5*smoothstep(.3,.7,noise(vec3(pw.xy*17.,1.)));vec3 col=alb*(vec3(1.,.36,.09)*gl*2.3*fl+vec3(.006,.009,.015)+vec3(1.,.36,.10)*.10*exp(-dot(s,s)*1.6)*fl)*bump;col+=vec3(1.,.13,.01)*m*smoothstep(.35,1.1,gl)*.16*(.4+id);
  float T=1.;float t0=(.62-ro.z)/rd.z,t1=(-.62-ro.z)/rd.z;float st=(t1-t0)/34.;float t=t0+st*ign(gl_FragCoord.xy+fract(uTime*3.7)*97.);vec3 F=vec3(0.);
  if(abs(ro.x+rd.x*t0)<3.4&&abs(ro.y+rd.y*t0)<3.4)for(int i=0;i<34;i++){if(T<.03)break;float d=dens(ro+rd*t);if(d>.004){float e=d*d*.62+d*.05;float a=1.-exp(-d*1.9*st*2.2);F+=T*fireRamp(e)*a*1.15;T*=1.-a*.86;}t+=st;}
  outColor=vec4(col*T+F,1.);gl_FragDepth=.99999;writeDepth(pw);
}`.replaceAll('KS', K.toFixed(4));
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
export function fireScene(E, A) {
  const march = E.march(frag, { uPulse: { value: 0 }, tP: { value: A.pathd }, uD: { value: new THREE.Vector4() } }), scene = new THREE.Scene();
  // embers rise from points on the strokes
  const N = 2600, emb = sparks(N, `float per=.55+a.y*.9;float k=(t+a.z*per)/per;float cyc=floor(k),f=fract(k)*per;if(t-f<b.w)return vec4(0.);vec3 r=fract(sin(vec3(a.x*91.7+cyc*3.1,a.w*57.3+cyc*7.7,a.y*33.1+cyc*1.3))*4371.5)-.5;
    vec3 p=vec3(b.y,b.z,0.)+vec3(r.x*.25,0.,r.z*.6)+vec3(r.x*1.5*f+sin(f*7.+a.x*40.)*.12*f,(1.1+1.9*a.w)*f,r.y*1.1*f);col=mix(vec3(1.,.62,.24),vec3(1.,.28,.05),clamp(f*1.7,0.,1.))*(5.+20.*b.x*b.x);size=.5+a.w*.7;return vec4(p,smoothstep(0.,.05,f)*smoothstep(per,per*.35,f));`, { width: .0075, streak: .035, seed: 5 });
  { const b = emb.geometry.attributes.b.array, R = rng(3), ks = ['larc', 'rarc', 'hookL', 'hookU']; for (let i = 0; i < N; i++) { const k = ks[R() * 4 | 0], u = R(), p = pointAt(k, u); b[i * 4 + 1] = p[0] * K; b[i * 4 + 2] = p[1] * K; b[i * 4 + 3] = timeAt(k, u); } }
  scene.add(emb);
  return { name: 'fire', march, scene, camera: framed({ K }, CUT.fire), update(T, t) { const U = march.uniforms; U.uPulse.value = kick(t, 7); U.uD.value.set(progress('larc', t), progress('rarc', t), progress('hookL', t), progress('hookU', t)); emb.material.uniforms.t.value = t; } };
}
