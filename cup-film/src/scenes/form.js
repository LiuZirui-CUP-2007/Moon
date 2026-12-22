import { CUT, ss } from '../timeline.js';
import { framed } from '../path.js';
// Lights out: only the line is left, and it grows into the emblem.
const frag = /* glsl */`uniform float uG;void main(){vec3 rd=rayDir();vec3 p=uCam+rd*(-uCam.z/rd.z);float r=length(p.xy);float n=fbm3(vec3(p.xy*1.6,uTime*.25));
  outColor=vec4(vec3(.0016,.0021,.0034)*(1.3-.5*r)+vec3(1.,.30,.07)*uG*(.012+.022*n)*exp(-r*r*1.15),1.);gl_FragDepth=.9999;}`;
export function formScene(E) { const march = E.march(frag, { uG: { value: 0 } }); return { name: 'form', march, camera: framed({ K: 1 }, CUT.form), update(T, t) { march.uniforms.uG.value = ss(CUT.form, CUT.seal, t); } }; }
