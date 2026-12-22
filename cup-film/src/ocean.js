import * as THREE from 'three';
import { pass } from './engine.js';
import { rng } from './lib.js';
// A storm sea the way oceanographers write it down: thousands of small waves, each with the length, height, direction and speed that a wind of
// hurricane strength gives it (JONSWAP spectrum, deep-water dispersion), summed by an inverse Fourier transform on the graphics card every frame.
// Three patches of different size cover everything from 1400 m swell to 30 cm ripples.  Water is also pushed sideways towards the crests, which
// sharpens them; where it piles onto itself the wave breaks, and that is where the foam comes from.  1 unit = 200 m.
const N = 256, SIZES = [7.1, 1.13, .193], CUTS = [0, 39, 224, 1e9], G = 9.81 / 200, SPEED = 2.15, PEAK = 1.55, HS = .165, WIND = [.50, .866], CHOP = 1.30;
export const DRIFT = .142; // how fast the breaking waves travel
export function ocean(E) {
  const big = E.r.getContext().getExtension('EXT_color_buffer_float') ? THREE.FloatType : THREE.HalfFloatType, rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: big, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false, ...o });
  // the spectrum, drawn once with a fixed seed
  const R = rng(20), gauss = () => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(6.2831853 * R()), kp = 2 * Math.PI / PEAK, amp = SIZES.map(() => new Float32Array(N * N * 2)); let sum = 0;
  SIZES.forEach((L, c) => { const dk = 2 * Math.PI / L; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = i < N / 2 ? i : i - N, b = j < N / 2 ? j : j - N, g1 = gauss(), g2 = gauss(); if (a === -N / 2 || b === -N / 2 || (!a && !b)) continue; const kx = a * dk, kz = b * dk, k = Math.hypot(kx, kz); if (k < CUTS[c] || k >= CUTS[c + 1]) continue;
    const cs = (kx * WIND[0] + kz * WIND[1]) / k, s = k < kp ? 9 : Math.max(1.6, 9 * (kp / k) ** .62), dir = Math.max(0, .5 + .5 * cs) ** s * (s + 1) ** .5, w = Math.sqrt(k), wp = Math.sqrt(kp), peak = 2.6 ** Math.exp(-((w - wp) ** 2) / (2 * (w > wp ? .09 : .07) ** 2 * wp * wp)), e = k ** -4 * Math.exp(-1.25 * (kp / k) ** 2) * peak * dir * dk * dk, m = Math.sqrt(e); sum += 2 * e; amp[c][(j * N + i) * 2] = g1 * m * .7071; amp[c][(j * N + i) * 2 + 1] = g2 * m * .7071; } });
  const q = HS / 4 / Math.sqrt(sum), h0 = new Float32Array(3 * N * N * 4); for (let c = 0; c < 3; c++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = (j * N * 3 + c * N + i) * 4, p = (j * N + i) * 2, m = (((N - j) % N) * N + (N - i) % N) * 2; h0[o] = amp[c][p] * q; h0[o + 1] = amp[c][p + 1] * q; h0[o + 2] = amp[c][m] * q; h0[o + 3] = -amp[c][m + 1] * q; }
  const tH = new THREE.DataTexture(h0, 3 * N, N, THREE.RGBAFormat, THREE.FloatType); tH.needsUpdate = true;
  const I = `precision highp float;precision highp int;out vec4 o;uniform sampler2D tA,tB;const int N=${N};const vec3 SZ=vec3(${SIZES.map(v => v.toFixed(4))});vec2 mul(vec2 a,vec2 b){return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);}\n`;
  const evolve = pass(I + `uniform float t;uniform int part;void main(){ivec2 p=ivec2(gl_FragCoord.xy);int c=p.x/N;ivec2 n=ivec2(p.x-c*N,p.y);n-=N*ivec2(greaterThanEqual(n,ivec2(N/2)));vec2 K=6.28318531*vec2(n)/SZ[c];float k=length(K);vec4 h=texelFetch(tA,p,0);if(k<1e-5){o=vec4(0.);return;}
    float w=sqrt(${G.toFixed(6)}*k)*t*${SPEED.toFixed(3)};vec2 e=vec2(cos(w),-sin(w));vec2 H=mul(h.xy,e)+mul(h.zw,vec2(e.x,-e.y));if(part==0)o=vec4(mul(vec2(-K.y,K.x)/k,H),mul(vec2(1.,-K.x*K.y/k),H));else o=vec4(mul(vec2(-K.y,K.x),H),mul(-K*K/k,H));}`, { tA: { value: tH }, t: { value: 0 }, part: { value: 0 } });
  const step = pass(I + `uniform int s;uniform bool hor;void main(){ivec2 p=ivec2(gl_FragCoord.xy);int c=hor?p.x/N:0,i=hor?p.x-c*N:p.y,h=s/2,e=(i/s)*h+i%h;ivec2 a=hor?ivec2(c*N+e,p.y):ivec2(p.x,e),b=hor?ivec2(a.x+N/2,a.y):ivec2(a.x,a.y+N/2);float w=6.28318531*float(i%s)/float(s);vec2 W=vec2(cos(w),sin(w));vec4 A=texelFetch(tA,a,0),B=texelFetch(tA,b,0);o=A+vec4(mul(W,B.xy),mul(W,B.zw));}`, { tA: { value: null }, s: { value: 2 }, hor: { value: true } });
  const split = pass(I + `uniform int c,part;void main(){vec4 v=texelFetch(tA,ivec2(gl_FragCoord.xy)+ivec2(c*N,0),0);o=part==0?v.xzyw:v;}`, { tA: { value: null }, c: { value: 0 }, part: { value: 0 } });
  const buf = [rt(3 * N, N), rt(3 * N, N)], fin = o => SIZES.map(() => rt(N, N, { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, anisotropy: o })), A = fin(4), B = fin(8);
  // foam: a net of bubbles, thick knots and thin threads, as one tiling height map.  Raising the water level of a threshold through it goes from solid froth to lace
  const F = new THREE.WebGLRenderTarget(1024, 1024, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, anisotropy: 8, depthBuffer: false });
  E.blit(pass(`precision highp float;in vec2 vUv;out vec4 o;vec2 h2(vec2 p,float m){p=mod(p,m);vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
    float vn(vec2 p,float m){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(h2(i,m).x,h2(i+vec2(1.,0.),m).x,f.x),mix(h2(i+vec2(0.,1.),m).x,h2(i+1.,m).x,f.x),f.y);}float fb(vec2 p,float m){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p*m,m);m*=2.;a*=.5;}return s/.96875;}
    float net(vec2 u,float m){vec2 p=u*m,i=floor(p),f=p-i;float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y);float d=length(g+h2(i+g,m)*.92+.04-f);if(d<a){b=a;a=d;}else b=min(b,d);}return b-a;}
    void main(){vec2 u=vUv;vec2 w=vec2(fb(u,4.),fb(u+.37,4.))-.5,w2=vec2(fb(u+.11,16.),fb(u+.71,16.))-.5;vec2 q=u+w*.16+w2*.030;float n1=1.-smoothstep(0.,.42,net(q,9.)),n2=1.-smoothstep(0.,.46,net(q+.3,23.)),n3=1.-smoothstep(0.,.55,net(q+.6,61.)),big=fb(u+.5,6.),fine=fb(u+.2,48.);
      float v=.40*big+.24*n1*n1+.20*n2*n2+.12*n3+.22*fine;o=vec4(smoothstep(.20,.86,v),big,fine,1.);}`), F);
  const U = { oA0: { value: A[0].texture }, oA1: { value: A[1].texture }, oB0: { value: B[0].texture }, oB1: { value: B[1].texture }, oB2: { value: B[2].texture }, oF: { value: F.texture } };
  let last = null;
  return { U, A, B, update(t) {
    if (t === last) return; last = t;
    for (let part = 0; part < 2; part++) {
      let a = 0; evolve.uniforms.t.value = t; evolve.uniforms.part.value = part; E.blit(evolve, buf[0]);
      for (const hor of [true, false]) for (let s = 2; s <= N; s *= 2) { const V = step.uniforms; V.tA.value = buf[a].texture; V.s.value = s; V.hor.value = hor; E.blit(step, buf[1 - a]); a = 1 - a; }
      for (let c = 0; c < 3; c++) { split.uniforms.tA.value = buf[a].texture; split.uniforms.c.value = c; split.uniforms.part.value = part; E.blit(split, (part ? B : A)[c]); }
    }
  } };
}
// what a shader needs to read the surface.  x = where the water would lie if it were flat
export const OCEAN = /* glsl */`
uniform sampler2D oA0,oA1,oB0,oB1,oB2,oF;
const float L0=${SIZES[0].toFixed(4)},L1=${SIZES[1].toFixed(4)},L2=${SIZES[2].toFixed(4)},CH=${CHOP.toFixed(3)};const vec2 WD=vec2(${WIND});
// sideways push, height; s = spacing of the samples, so that nothing finer than the mesh gets in
vec3 lift(vec2 x,float s){vec3 a=textureLod(oA0,x/L0,max(0.,log2(s*${(N / SIZES[0]).toFixed(3)}))).xyz+textureLod(oA1,x/L1,max(0.,log2(s*${(N / SIZES[1]).toFixed(3)}))).xyz;return vec3(a.x*CH,a.y,a.z*CH);}
// 1 = undisturbed, 0 and below = the surface has folded over
float fold(vec2 x,float b){vec2 d=textureLod(oB0,x/L0,b*.4).zw+textureLod(oB1,x/L1,b).zw;float c=textureLod(oA0,x/L0,b*.4).w+textureLod(oA1,x/L1,b).w;return (1.+CH*d.x)*(1.+CH*d.y)-CH*CH*c*c;}
`;
