import * as THREE from 'three';
import { rng } from './lib.js';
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
