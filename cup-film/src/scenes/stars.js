import * as THREE from 'three';
import { BAR, CUT, ss } from '../timeline.js';
import { framed, progress, R_IN } from '../path.js';
import { V3, mergeGeometries } from '../lib.js';
// Night over the oil field. The pole star sits on the emblem's centre, so every star trail is concentric with the ring being drawn.
const frag = /* glsl */`
uniform float uL,uP;
vec3 trails(vec2 s,float px){float r=length(s),a=atan(s.y,s.x);vec3 c=vec3(0.);
  for(int l=0;l<3;l++){float W=l==0?.0105:l==1?.0068:.0045;float k=r/W;float i0=floor(k);
    for(int j=0;j<1;j++){float id=i0+float(l)*713.;float rr=(i0+.25+.5*h11(id*1.7))*W;float w=max(px*.8,.00055+.0008*h11(id*3.1));float lineK=exp(-pow((r-rr)/w,2.))*min(1.,(.0009+.0006*h11(id*3.1))/w*1.1);
      float n=1.+floor(rr*(l==0?3.:5.)+h11(id*5.)*2.);float sec=6.2831853/n;float A=a-uT*.46+h11(id*9.1)*6.2832;float ci=floor(A/sec),f=(fract(A/sec))*sec;vec3 h=h13(id*13.+mod(ci,n)*7.);
      float len=min(uL*(.75+.5*h.x),sec*.96);float on=smoothstep(sec-len-.01,sec-len+.02+len*.35,f)*smoothstep(sec,sec-.004-px*.5/max(r,.01),f);
      float head=exp(-(sec-f)*r/.006);vec3 tint=h.y>.72?vec3(1.,.66,.34):h.y>.4?vec3(.72,.84,1.):vec3(.36,.58,1.);float m=pow(h.z,6.)*(l==0?2.6:1.3)+.022;c+=tint*lineK*on*m*(1.+4.*head);}}
  return c;}
float hill(float x,float s,float a,float b){return a+b*(noise(vec3(x*1.3+s,s,1.))-.5)+b*.35*(noise(vec3(x*4.1+s,s,2.))-.5)+b*.06*(noise(vec3(x*21.,s,3.))-.5);}
void main(){
  vec3 ro=uCam,rd=rayDir();float t=-ro.z/rd.z;vec3 p=ro+rd*t;vec2 s=p.xy;float px=t*uTanFov*2./uRes.y;
  float y=s.y+.60;vec3 col=mix(vec3(.026,.044,.082),vec3(.0026,.0060,.019),smoothstep(-.05,1.1,y));col+=vec3(.50,.20,.06)*.34*exp(-max(y,0.)*4.2)*(.6+.4*noise(vec3(s.x*2.,0.,uT*.1)));
  // the Milky Way turns with the sky
  float ma=-uT*.46;vec2 q=mat2(cos(ma),-sin(ma),sin(ma),cos(ma))*s;float band=exp(-pow((q.y-.28*q.x-.42)*2.7,2.));float mw=fbm5(vec3(q*3.1,3.));float dk=fbm3(vec3(q*5.3,9.));col+=mix(vec3(.10,.13,.22),vec3(.26,.19,.15),mw)*band*mw*mw*.55*smoothstep(.72,.35,dk*band);
  col+=trails(s,px)*smoothstep(-.02,.25,y)*.95;
  for(int i=0;i<4;i++){float f=float(i),u=(uT-.10-f*.33)/.42;if(u>0.&&u<1.){vec3 r=h13(f*7.3+2.);vec2 a=vec2(-1.5+1.9*r.x+f*.35,.62+.40*r.y),v=normalize(vec2(.86,-.36-.2*r.z));vec2 q=s-a;float x=dot(q,v)-u*(.62+.3*r.z),yy=dot(q,vec2(-v.y,v.x));col+=vec3(.78,.90,1.)*exp(-yy*yy/(px*px*1.6+1e-6*(1.+60.*sat(-x))))*exp(x*9.)*step(x,0.)*sin(PI*u)*1.9;}}col+=vec3(.9,.95,1.)*.00010/(dot(s,s)+.00006);
  col+=vec3(1.,.55,.2)*uP*.0009/(pow(length(s)-RIN,2.)+.004)*.25;
  for(int i=0;i<3;i++){float f=float(i);float h=hill(s.x*(1.-.2*f)+f*3.,f*5.+2.,-.56-.055*f,.13-.02*f);float d=s.y-h;float m=smoothstep(px,-px,d);vec3 c=mix(vec3(.011,.013,.019),vec3(.0035,.0035,.0045),f/2.);c+=vec3(1.,.42,.12)*.010*exp(d*14.)*(2.-f)*.5;c+=vec3(1.,.5,.18)*uP*.0016/(pow(length(s)-RIN,2.)+.01)*(.10+.1*noise(vec3(s*40.,f)));
    // distant well lights
    if(f<2.){vec2 g=vec2(s.x*46.+f*9.,floor(-d*70.));float id=h12(vec2(floor(g.x),g.y+f*31.));float l=step(.93,id)*step(0.,-d)*step(-d,.05);vec2 e=vec2(fract(g.x)-.5,(fract(-d*70.)-.5));c+=mix(vec3(1.,.52,.18),vec3(.7,.85,1.),step(.985,id))*l*exp(-dot(e,e)*26.)*1.6*(.75+.25*sin(uTime*9.+id*90.));}
    col=mix(col,c,m);}
  outColor=vec4(col,1.);gl_FragDepth=.9999;
}`.replaceAll('RIN', R_IN.toFixed(4));
export function starsScene(E) {
  const march = E.march(frag, { uL: { value: 0 }, uP: { value: 0 } }), scene = new THREE.Scene();
  const m = new THREE.MeshStandardMaterial({ color: 0x23262c, roughness: .45, metalness: .7 }), box = (w, h, d, x, y, z = 0, r = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.rotateZ(r); g.translate(x, y, z); return g; };
  const beam = (a, b, w, z = 0) => box(Math.hypot(b[0] - a[0], b[1] - a[1]), w, w, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z, Math.atan2(b[1] - a[1], b[0] - a[0]));
  const jacks = [[-1.02, -.70, .30, 1, 0], [1.08, -.69, .27, -1, 1.7], [.72, -.63, .13, 1, 3.1], [-.70, -.625, .12, -1, 4.4]].map(([x, y, s, f, ph], i) => {
    const G = new THREE.Group(); G.position.set(x, y, i < 2 ? .02 : -.02); G.scale.set(s * f, s, s); scene.add(G);
    G.add(new THREE.Mesh(mergeGeometries([beam([-.30, 0], [0, 1], .05, -.16), beam([-.30, 0], [0, 1], .05, .16), beam([.26, 0], [0, 1], .05, -.16), beam([.26, 0], [0, 1], .05, .16), beam([-.17, .42], [.14, .42], .03, .16), box(1.9, .07, .42, .22, 0), box(.36, .24, .3, .88, .14), beam([-.88, -.05], [-.88, .16], .06)]), m));
    const arm = new THREE.Group(); arm.position.y = 1.03; const horse = new THREE.Shape(); horse.moveTo(-.80, -.05); horse.lineTo(-.86, .27); horse.quadraticCurveTo(-1.03, .02, -.99, -.30); horse.lineTo(-.80, -.05); const hg = new THREE.ExtrudeGeometry(horse, { depth: .10, bevelEnabled: false }); hg.translate(0, 0, -.05); arm.add(new THREE.Mesh(mergeGeometries([box(1.66, .085, .09, -.02, 0).toNonIndexed(), hg]), m)); G.add(arm);
    const crank = new THREE.Group(); crank.position.set(.62, .33, 0); crank.add(new THREE.Mesh(mergeGeometries([box(.52, .10, .07, .14, 0, .13), new THREE.CylinderGeometry(.16, .16, .07, 24).rotateX(Math.PI / 2).translate(.36, 0, .13)].map(g => g.toNonIndexed())), m)); G.add(crank);
    const rod = new THREE.Mesh(new THREE.BoxGeometry(1, .035, .035), m), wire = new THREE.Mesh(new THREE.BoxGeometry(.014, 1, .014), m); G.add(rod, wire); return { arm, crank, rod, wire, ph };
  });
  const L = new THREE.PointLight(0xffa850, .9, 6, 1.2); scene.add(L); const moon = new THREE.DirectionalLight(0x7fa6e6, 1.1); moon.position.set(-2, 3, -1.2); scene.add(moon, new THREE.AmbientLight(0x20304a, .5));
  return { name: 'stars', march, scene, camera: framed({ K: 1 }, CUT.stars), update(T, t) {
    march.uniforms.uL.value = .04 + 1.6 * (1 - Math.exp(-Math.max(T + .32, 0) * 1.35)); march.uniforms.uP.value = progress('inner', t); L.position.set(0, -.45, .5); L.intensity = .25 + 1.1 * ss(0, BAR * .5, T);
    for (const j of jacks) { const a = t * 4.6 + j.ph, th = Math.sin(a) * .26; j.arm.rotation.z = th; j.crank.rotation.z = a; const p = [.62 + Math.cos(a) * .30, .33 + Math.sin(a) * .30], q = [Math.cos(th) * .78, 1.03 + Math.sin(th) * .78], d = [q[0] - p[0], q[1] - p[1]]; j.rod.position.set((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, .13); j.rod.rotation.z = Math.atan2(d[1], d[0]); j.rod.scale.x = Math.hypot(...d); const y = 1.03 - Math.sin(th) * .92 - .25; j.wire.position.set(-.95, y / 2 + .06, 0); j.wire.scale.y = Math.max(.05, y - .10); } } };
}
