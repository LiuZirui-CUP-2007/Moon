import * as THREE from 'three';
import { HEAD, VERT } from './glsl.js';

const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const qCam = new THREE.Camera(), qScene = new THREE.Scene(), qMesh = new THREE.Mesh(tri);
qMesh.frustumCulled = false; qScene.add(qMesh);

export function pass(fragmentShader, uniforms = {}, opt = {}) {
  return new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...opt });
}
const u = v => ({ value: v });

// 32^3 half-float value-noise lattice
function noiseTexture() {
  const n = 32, d = new Uint16Array(n * n * n * 4); let s = 1234567;
  const r = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
  for (let i = 0; i < d.length; i++) d[i] = THREE.DataUtils.toHalfFloat(r());
  const t = new THREE.Data3DTexture(d, n, n, n);
  t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.needsUpdate = true; return t;
}

const PH = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tA,tB,tC,tD; uniform vec2 px; uniform float uTime;
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}\n`;

export class Engine {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.autoClear = false; r.info.autoReset = false;
    this.noise = noiseTexture();
    this.cam = new THREE.PerspectiveCamera(35, 16 / 9, .05, 1200); this.prevCam = this.cam.clone();
    this.ocam = this.cam.clone(); this.overlay = null; this.scenes = {}; this.w = this.h = 0; this.orbit = { yaw: 0, pitch: 0, zoom: 1 };
    this._passes();
  }
  // a ray-marched shot: fragment code gets HEAD prepended, must define main()
  march(frag, uniforms = {}, opt = {}) {
    const m = pass(HEAD + frag, { uT: u(0), uTime: u(0), uAspect: u(1), uTanFov: u(.3), uCam: u(new THREE.Vector3()), uCamMat: u(new THREE.Matrix3()), uVP: u(new THREE.Matrix4()), uRes: u(new THREE.Vector2()), uNoise: u(this.noise), ...uniforms },
      { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth, ...opt });
    return m;
  }
  _rt(w, h, o = {}) {
    return new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false, ...o });
  }
  resize(w, h) {
    w = Math.max(16, w | 0); h = Math.max(16, h | 0); if (w === this.w && h === this.h) return;
    this.w = w; this.h = h; this.r.setPixelRatio(1); this.r.setSize(w, h, false);
    for (const k of ['ms', 'plain', 'small', 'ov', 'mix', 'mb', 'ldr', 'ao', 'ao2']) this[k]?.dispose(); this.bl?.forEach(t => t.dispose()); this.st?.forEach(t => t.dispose());
    const dt = () => { const d = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); d.minFilter = d.magFilter = THREE.NearestFilter; return d; };
    this.ms = this._rt(w, h, { samples: this.samples ?? 4, depthBuffer: true, depthTexture: dt() });
    this.plain = this._rt(w, h, { depthBuffer: true, depthTexture: dt() });
    this.small = this._rt(w, h, { depthBuffer: true, depthTexture: dt() });
    this.ov = this._rt(w, h, { samples: this.samples ?? 4 });
    this.mix = this._rt(w, h); this.mb = this._rt(w, h); this.ldr = this._rt(w, h, { type: THREE.UnsignedByteType });
    this.ao = this._rt(w >> 1, h >> 1, { type: THREE.UnsignedByteType }); this.ao2 = this._rt(w >> 1, h >> 1, { type: THREE.UnsignedByteType });
    this.bl = []; let a = w, b = h; for (let i = 0; i < 7; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.bl.push(this._rt(a, b)); }
    this.up = []; this.st = [0, 1].map(() => this._rt(w >> 2, h >> 2));
  }
  blit(mat, target) { qMesh.material = mat; this.r.setRenderTarget(target); this.r.render(qScene, qCam); }
  _passes() {
    const P = PH;
    // ray-marched shots may run at a reduced internal size; this resolves colour + depth back to full size
    this.pUpres = pass(P + `uniform vec2 k;void main(){vec2 q=min(vUv*k,k-.5*px);vec3 c=texture(tA,q).rgb;o=vec4(c,1.);gl_FragDepth=texture(tB,q).r;}`, { tA: u(null), tB: u(null), px: u(new THREE.Vector2()), k: u(new THREE.Vector2(1, 1)) }, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth });
    this.pOver = pass(P + `void main(){o=texture(tA,vUv);}`, { tA: u(null) }, { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.pMix = pass(P + `uniform float k;uniform int mode;void main(){vec3 a=texture(tA,vUv).rgb,b=texture(tB,vUv).rgb;o=vec4(mode==1?a+b*k:mix(a,b,k),1.);}`, { tA: u(null), tB: u(null), k: u(0), mode: u(0) });
    // screen-space AO for mesh shots
    this.pAO = pass(P + `uniform mat4 iP,Pm;uniform float rad;vec3 vp(vec2 q){float d=texture(tB,q).r;vec4 c=iP*vec4(vec3(q,d)*2.-1.,1.);return c.xyz/c.w;}
    void main(){float d0=texture(tB,vUv).r;if(d0>=.99999){o=vec4(1.);return;}vec3 p=vp(vUv);vec3 dx=dFdx(p),dy=dFdy(p);
      vec2 e=px;vec3 r1=vp(vUv+vec2(e.x,0))-p,l1=p-vp(vUv-vec2(e.x,0)),u1=vp(vUv+vec2(0,e.y))-p,d1=p-vp(vUv-vec2(0,e.y));
      dx=abs(r1.z)<abs(l1.z)?r1:l1;dy=abs(u1.z)<abs(d1.z)?u1:d1;vec3 n=normalize(cross(dx,dy));
      float R=rad*(-p.z)*.06;float a=ign(gl_FragCoord.xy)*6.283,oc=0.;const int N=14;
      for(int i=0;i<N;i++){float f=(float(i)+.5)/float(N);float r=f*f*.9+.04;float th=a+float(i)*2.39996;vec2 q=vUv+vec2(cos(th),sin(th))*r*rad*.06*vec2(Pm[0][0],Pm[1][1])*.5;
        vec3 v=vp(q)-p;float l=length(v);oc+=max(0.,dot(n,v/l)-.08)*smoothstep(R*1.4,0.,l);}
      o=vec4(pow(clamp(1.-oc/float(N)*2.6,0.,1.),1.3));}`, { tB: u(null), px: u(new THREE.Vector2()), iP: u(new THREE.Matrix4()), Pm: u(new THREE.Matrix4()), rad: u(1) });
    this.pAOb = pass(P + `uniform vec2 dir;void main(){float c=texture(tB,vUv).r,s=0.,w=0.;for(int i=-3;i<=3;i++){vec2 q=vUv+dir*px*float(i);float d=texture(tB,q).r;float k=exp(-abs(d-c)*4000.*(1.-c+1e-4)/(1e-3+1.-c))*exp(-float(i*i)*.12);s+=texture(tA,q).r*k;w+=k;}o=vec4(s/w);}`, { tA: u(null), tB: u(null), px: u(new THREE.Vector2()), dir: u(new THREE.Vector2()) });
    // camera-reprojection motion blur + bokeh DOF, one gather
    this.pMB = pass(P + `uniform mat4 iVP,pVP;uniform float shut,focus,aper,nearZ,farZ,useAO,spin;uniform vec2 aspect;
    float lz(float d){float z=d*2.-1.;return 2.*nearZ*farZ/(farZ+nearZ-z*(farZ-nearZ));}
    float coc(vec2 q){float z=lz(texture(tB,q).r);return clamp(aper*abs(z-focus)/max(z,.01),0.,.022);}
    vec3 src(vec2 q){vec3 c=texture(tA,q).rgb;if(useAO>.5)c*=mix(1.,texture(tC,q).r,.85);return c;}
    void main(){float d=texture(tB,vUv).r;vec4 w=iVP*vec4(vec3(vUv,d)*2.-1.,1.);w/=w.w;vec4 q=pVP*w;vec2 v=(vUv-(q.xy/q.w*.5+.5))*shut;
      float l=length(v);v*=min(1.,.09/max(l,1e-5));float j=ign(gl_FragCoord.xy);vec3 c=src(vUv);
      if(length(v/px)>1.){vec3 s=vec3(0.);float W=0.;for(int i=0;i<14;i++){float f=(float(i)+j)/14.-.5;vec3 k=src(vUv+v*f);s+=min(k,vec3(60.));W+=1.;}c=s/W;}
      if(aper>0.){float r0=max(coc(vUv),1e-4);vec3 s=c;float W=1.;float R=.0;const int N=30;for(int i=0;i<N;i++){float th=(float(i)+j)*2.39996;float r=sqrt((float(i)+.5)/float(N));vec2 of=vec2(cos(th),sin(th))*r*.022*aspect;
          float cr=coc(vUv+of);float need=r*.022;float a=smoothstep(need-.004,need+.001,max(cr,0.));if(lz(texture(tB,vUv+of).r)>lz(d)+.2)a=min(a,smoothstep(need-.004,need+.001,r0));
          vec3 k=min(src(vUv+of),vec3(40.));float b=1.+lum(k)*.15;s+=k*a*b;W+=a*b;}c=s/W;}
      o=vec4(max(c,0.),1.);}`, { tA: u(null), tB: u(null), tC: u(null), px: u(new THREE.Vector2()), iVP: u(new THREE.Matrix4()), pVP: u(new THREE.Matrix4()), shut: u(1), focus: u(5), aper: u(0), nearZ: u(.05), farZ: u(1000), useAO: u(0), spin: u(0), aspect: u(new THREE.Vector2(1, 1)) });
    this.pDown = pass(P + `uniform int first;vec3 S(vec2 q){return min(texture(tA,q).rgb,vec3(80.));}
    vec3 g(vec3 a,vec3 b,vec3 c,vec3 d){if(first==1){vec4 w=1./(1.+vec4(lum(a),lum(b),lum(c),lum(d)));return (a*w.x+b*w.y+c*w.z+d*w.w)/dot(w,vec4(1.));}return .25*(a+b+c+d);}
    void main(){vec2 e=px;vec3 A=S(vUv+e*vec2(-2,2)),B=S(vUv+e*vec2(0,2)),C=S(vUv+e*vec2(2,2)),D=S(vUv+e*vec2(-2,0)),E=S(vUv),F=S(vUv+e*vec2(2,0)),G=S(vUv+e*vec2(-2,-2)),H=S(vUv+e*vec2(0,-2)),I=S(vUv+e*vec2(2,-2)),J=S(vUv+e*vec2(-1,1)),K=S(vUv+e*vec2(1,1)),L=S(vUv+e*vec2(-1,-1)),M=S(vUv+e*vec2(1,-1));
      o=vec4(.5*g(J,K,L,M)+.125*(g(A,B,D,E)+g(B,C,E,F)+g(D,E,G,H)+g(E,F,H,I)),1.);}`, { tA: u(null), px: u(new THREE.Vector2()), first: u(0) });
    this.pUp = pass(P + `uniform float k;void main(){vec2 e=px;vec3 s=texture(tA,vUv).rgb*4.;s+=2.*(texture(tA,vUv+vec2(e.x,0)).rgb+texture(tA,vUv-vec2(e.x,0)).rgb+texture(tA,vUv+vec2(0,e.y)).rgb+texture(tA,vUv-vec2(0,e.y)).rgb);
      s+=texture(tA,vUv+e).rgb+texture(tA,vUv-e).rgb+texture(tA,vUv+vec2(e.x,-e.y)).rgb+texture(tA,vUv+vec2(-e.x,e.y)).rgb;o=vec4(s/16.*k,1.);}`, { tA: u(null), px: u(new THREE.Vector2()), k: u(1) }, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    this.pStreak = pass(P + `uniform float s;uniform int first;void main(){vec3 c=vec3(0.);float W=0.;for(int i=-7;i<=7;i++){float w=exp(-float(i*i)*.045);vec3 k=texture(tA,vUv+vec2(px.x*s*float(i),0.)).rgb;if(first==1)k=max(k-3.,0.)/(1.+lum(k)*.04);c+=k*w;W+=w;}o=vec4(c/W,1.);}`, { tA: u(null), px: u(new THREE.Vector2()), s: u(1), first: u(0) });
    this.pFinal = pass(P + `uniform float bloom,streak,ca,vig,grain,expo,fade,flash,satu;uniform vec3 flashCol,tintS,tintH;
    vec3 aces(vec3 c){const mat3 a=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);c=a*c;c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);return clamp(b*c,0.,1.);}
    void main(){vec2 d=vUv-.5;float r2=dot(d,d);vec3 c;vec2 k=d*r2*ca;c.r=texture(tA,vUv-k).r;c.g=texture(tA,vUv).g;c.b=texture(tA,vUv+k).b;
      vec3 b=texture(tB,vUv).rgb;c=mix(c,b,bloom);c+=texture(tC,vUv).rgb*streak*vec3(1.,.72,.42);
      c*=expo;c*=1.-vig*smoothstep(.05,.62,r2);c+=flashCol*flash;float l=lum(c);c=max(mix(vec3(l),c,satu),0.);c*=mix(tintS,tintH,smoothstep(.0,.6,l));
      c=aces(c)*fade;c=pow(c,vec3(1./2.2));
      float g=fract(sin(dot(gl_FragCoord.xy+fract(uTime*7.13)*311.,vec2(12.9898,78.233)))*43758.5453)-.5;c+=g*grain*(1.-.6*lum(c))*fade;c+=(ign(gl_FragCoord.xy)-.5)/255.;o=vec4(c,1.);}`,
      { tA: u(null), tB: u(null), tC: u(null), uTime: u(0), bloom: u(.12), streak: u(.1), ca: u(.02), vig: u(.45), grain: u(.03), expo: u(1), fade: u(1), flash: u(0), satu: u(1.05), flashCol: u(new THREE.Vector3(1, .8, .5)), tintS: u(new THREE.Vector3(.94, 1, 1.08)), tintH: u(new THREE.Vector3(1.03, 1, .96)) });
    // FXAA + light contrast-adaptive sharpen + upscale to canvas
    this.pOut = pass(P + `uniform float sharp;vec3 T(vec2 q){return texture(tA,q).rgb;}void main(){vec3 m=T(vUv),nw=T(vUv+vec2(-1,-1)*px),ne=T(vUv+vec2(1,-1)*px),sw=T(vUv+vec2(-1,1)*px),se=T(vUv+vec2(1,1)*px);
      float a=lum(nw),b=lum(ne),c=lum(sw),d=lum(se),e=lum(m);float lo=min(e,min(min(a,b),min(c,d))),hi=max(e,max(max(a,b),max(c,d)));vec3 r=m;
      if(hi-lo>max(.03,hi*.1)){vec2 v=vec2(-((a+b)-(c+d)),((a+c)-(b+d)));float rd=max((a+b+c+d)*.03125,.0078);v=clamp(v/(min(abs(v.x),abs(v.y))+rd),-8.,8.)*px;vec3 A=.5*(T(vUv+v*(1./3.-.5))+T(vUv+v*(2./3.-.5)));vec3 B=A*.5+.25*(T(vUv-v*.5)+T(vUv+v*.5));float lb=lum(B);r=(lb<lo||lb>hi)?A:B;}
      else{vec3 n=T(vUv+vec2(0,px.y)),s=T(vUv-vec2(0,px.y)),w=T(vUv-vec2(px.x,0)),q=T(vUv+vec2(px.x,0));r=m+(m*4.-n-s-w-q)*sharp;}o=vec4(clamp(r,0.,1.),1.);}`, { tA: u(null), px: u(new THREE.Vector2()), sharp: u(.08) });
  }
  setCam(cam, c, orbit) {
    const pos = c.pos.clone(), tar = c.tar.clone(), up = (c.up ?? new THREE.Vector3(0, 1, 0)).clone();
    if (orbit && (orbit.yaw || orbit.pitch || orbit.zoom !== 1)) {
      const lim = c.lim ?? 1, d = c.look ? tar.clone().sub(pos) : pos.clone().sub(tar), f = d.clone().normalize();
      const cap = (x, m) => m && m < 9 ? m * Math.tanh(x / m) : x, yaw = cap(orbit.yaw * lim, c.caps?.[0]), pitch = cap(orbit.pitch * lim, c.caps?.[orbit.pitch > 0 ? 1 : 2]);
      const right = new THREE.Vector3().crossVectors(c.look ? f : f.clone().negate(), up).normalize();
      const q = new THREE.Quaternion().setFromAxisAngle(up.clone().normalize(), yaw * (c.look ? 1 : -1)); q.multiply(new THREE.Quaternion().setFromAxisAngle(right, pitch * (c.look ? 1 : -1)));
      d.applyQuaternion(q); if (c.look) { tar.copy(pos).add(d); c.fov *= Math.sqrt(orbit.zoom); } else { d.multiplyScalar(orbit.zoom); pos.copy(tar).add(d); if (c.minY !== undefined) pos.y = Math.max(pos.y, c.minY); }
    }
    cam.fov = c.fov; cam.aspect = this.aspect ?? this.w / this.h; cam.near = c.near ?? .05; cam.far = c.far ?? 1000;
    cam.up.copy(up); cam.position.copy(pos); cam.lookAt(tar); if (c.roll) cam.rotateZ(c.roll);
    if (this.jitter) cam.setViewOffset(this.w, this.h, this.jitter[0], this.jitter[1], this.w, this.h); else cam.clearViewOffset();
    cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  }
  drawScene(s, T, t) {
    const c = s.camera(T); this.setCam(this.cam, c, this.orbit); s.update?.(T, t, this.cam);
    const target = s.march ? this.plain : this.ms;
    if (s.march) {
      const U = s.march.uniforms, e = this.cam.matrixWorld.elements;
      U.uT.value = T; U.uTime.value = t; U.uAspect.value = this.cam.aspect; U.uTanFov.value = Math.tan(this.cam.fov * Math.PI / 360); U.uCam.value.copy(this.cam.position);
      U.uCamMat.value.set(e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]); U.uVP.value.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse); const k = Math.min(1, s.res ?? 1), a = Math.max(16, Math.round(this.w * k)), b = Math.max(16, Math.round(this.h * k)), low = k < .99; U.uRes.value.set(low ? a : this.w, low ? b : this.h);
      if (low) { const q = this.small, V = this.pUpres.uniforms; q.viewport.set(0, 0, a, b); q.scissor.set(0, 0, a, b); this.blit(s.march, q); V.tA.value = q.texture; V.tB.value = q.depthTexture; V.px.value.set(1 / this.w, 1 / this.h); V.k.value.set(a / this.w, b / this.h); this.blit(this.pUpres, target); }
      else { this.r.setRenderTarget(target); this.r.clear(true, true, false); this.blit(s.march, target); }
      if (s.scene) { this.r.setRenderTarget(target); this.r.render(s.scene, this.cam); }
    } else { this.r.setRenderTarget(target); this.r.setClearColor(s.bg ?? 0x000000, 1); this.r.clear(true, true, false); this.r.render(s.scene, this.cam); }
    return { rt: target, c };
  }
  // layers: [{s, T, k}] back-to-front, g: grade
  render(t, layers, g, shutter) {
    const r = this.r; r.info.reset(); let main = null, color = null, rt = null;
    layers.forEach((L, i) => {
      const d = this.drawScene(L.s, L.T, t);
      if (i === 0) { main = d; main.L = L; rt = d.rt; color = d.rt.texture; if (layers.length > 1) { this.pMix.uniforms.tA.value = color; this.pMix.uniforms.tB.value = color; this.pMix.uniforms.k.value = 0; this.pMix.uniforms.mode.value = 0; this.blit(this.pMix, this.mix); color = this.mix.texture; } }
      else { const U = this.pMix.uniforms; U.tA.value = this.mix.texture; U.tB.value = d.rt.texture; U.k.value = L.k; U.mode.value = 0; this.blit(this.pMix, this.mb); const x = this.mix; this.mix = this.mb; this.mb = x; color = this.mix.texture; if (L.k > .5 || d.rt === rt) { main = d; main.L = L; rt = d.rt; } }
    });
    // camera now holds the last drawn layer; rebuild for main
    const cam = this.cam, c = main.c, s = main.L.s; if (layers.length > 1) this.setCam(cam, c, this.orbit);
    const pc = s.camera(main.L.T - shutter * (main.L.rate ?? 1)); this.setCam(this.prevCam, pc, this.orbit);
    const M = this.pMB.uniforms; const useAO = !s.march && s.ao && this.quality !== 'low';
    if (useAO) {
      const A = this.pAO.uniforms; A.tB.value = rt.depthTexture; A.px.value.set(1 / this.w, 1 / this.h); A.iP.value.copy(cam.projectionMatrixInverse); A.Pm.value.copy(cam.projectionMatrix); A.rad.value = s.ao; this.blit(this.pAO, this.ao);
      const B = this.pAOb.uniforms; B.tB.value = rt.depthTexture; B.px.value.set(2 / this.w, 2 / this.h); B.tA.value = this.ao.texture; B.dir.value.set(1, 0); this.blit(this.pAOb, this.ao2); B.tA.value = this.ao2.texture; B.dir.value.set(0, 1); this.blit(this.pAOb, this.ao); M.tC.value = this.ao.texture;
    }
    M.tA.value = color; M.tB.value = rt.depthTexture; M.useAO.value = useAO ? 1 : 0; M.px.value.set(1 / this.w, 1 / this.h);
    M.iVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); M.pVP.value.multiplyMatrices(this.prevCam.projectionMatrix, this.prevCam.matrixWorldInverse);
    M.shut.value = shutter > 0 ? 1 : 0; M.focus.value = c.focus ?? 5; M.aper.value = this.quality === 'low' ? 0 : (c.aper ?? 0); M.nearZ.value = cam.near; M.farZ.value = cam.far; M.aspect.value.set(1 / cam.aspect, 1);
    this.blit(this.pMB, this.mb);
    // the emblem line: its own world, laid over the graded-to-be picture after blur so it never smears
    const O2 = this.overlay; if (O2 && O2.update(t, this)) { this.setCam(this.ocam, O2.camera(t), this.orbit); r.setRenderTarget(this.ov); r.setClearColor(0x000000, 0); r.clear(true, false, false); r.render(O2.scene, this.ocam); this.pOver.uniforms.tA.value = this.ov.texture; this.blit(this.pOver, this.mb); }
    let src = this.mb; const D = this.pDown.uniforms;
    for (let i = 0; i < this.bl.length; i++) { D.tA.value = src.texture; D.px.value.set(1 / src.width, 1 / src.height); D.first.value = i === 0 ? 1 : 0; this.blit(this.pDown, this.bl[i]); src = this.bl[i]; }
    const S = this.pStreak.uniforms; S.tA.value = this.bl[1].texture; S.px.value.set(1 / this.st[0].width, 0); S.first.value = 1; S.s.value = 1.5; this.blit(this.pStreak, this.st[0]);
    S.first.value = 0; S.tA.value = this.st[0].texture; S.s.value = 7; this.blit(this.pStreak, this.st[1]); S.tA.value = this.st[1].texture; S.s.value = 21; this.blit(this.pStreak, this.st[0]);
    const Q = this.pUp.uniforms; for (let i = this.bl.length - 1; i > 0; i--) { Q.tA.value = this.bl[i].texture; Q.px.value.set(1 / this.bl[i].width, 1 / this.bl[i].height); Q.k.value = i > 3 ? 1.0 : .9; this.blit(this.pUp, this.bl[i - 1]); }
    const F = this.pFinal.uniforms; F.tA.value = this.mb.texture; F.tB.value = this.bl[0].texture; F.tC.value = this.st[0].texture; F.uTime.value = t;
    for (const k of ['bloom', 'streak', 'ca', 'vig', 'grain', 'expo', 'fade', 'flash', 'satu']) F[k].value = g[k]; if (g.flashCol) F.flashCol.value.set(...g.flashCol);
    F.bloom.value = g.bloom / this.bl.length * 2.2;
    this.blit(this.pFinal, this.ldr);
    const O = this.pOut.uniforms; O.tA.value = this.ldr.texture; O.px.value.set(1 / this.w, 1 / this.h); O.sharp.value = .06; this.blit(this.pOut, this.outTarget ?? null);
  }
}
