// Shared GLSL chunks for full-screen ray-marched shots
export const HEAD = /* glsl */`
precision highp float; precision highp sampler3D;
in vec2 vUv; out vec4 outColor;
uniform float uT, uTime, uAspect, uTanFov; uniform vec3 uCam; uniform mat3 uCamMat; uniform mat4 uVP; uniform vec2 uRes;
uniform sampler3D uNoise;
const float PI=3.14159265;
#define sat(x) clamp(x,0.,1.)
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 h13(float p){vec3 q=fract(vec3(p)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
float noise(vec3 p){vec3 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return textureLod(uNoise,(i+f+.5)/32.,0.).x;}
vec4 noise4(vec3 p){vec3 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return textureLod(uNoise,(i+f+.5)/32.,0.);}
const mat3 M3=mat3(.00,.80,.60,-.80,.36,-.48,-.60,-.48,.64);
float fbm3(vec3 p){float a=.5,s=0.;for(int i=0;i<3;i++){s+=a*noise(p);p=M3*p*2.03;a*=.5;}return s/.875;}
float fbm5(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*noise(p);p=M3*p*2.03;a*=.5;}return s/.96875;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float smax(float a,float b,float k){return -smin(-a,-b,k);}
float ease(float a,float b,float x){x=sat((x-a)/(b-a));return x*x*(3.-2.*x);}
vec3 rayDir(){vec2 p=(vUv*2.-1.)*vec2(uAspect,1.)*uTanFov;return normalize(uCamMat*vec3(p,-1.));}
void writeDepth(vec3 p){vec4 c=uVP*vec4(p,1.);gl_FragDepth=clamp(c.z/c.w*.5+.5,0.,1.);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
const vec3 GOLD=vec3(1.,.58,.20);
`;
export const VERT = /* glsl */`
in vec3 position; out vec2 vUv; void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;

// light thrown by the drawn part of the emblem line; s in seal units, z = distance from its plane
export const PATHG = /* glsl */`
uniform sampler2D tP;uniform vec4 uD;
vec3 pathMap(vec2 s){vec2 u=s/1.5+.5;vec2 o=max(abs(u-.5)-.498,0.);vec3 c=textureLod(tP,clamp(u,.002,.998),0.).rgb;return vec3(c.r*c.r*.6,c.g*c.g*.6+length(o)*1.5,c.b);}
float drawn(float par,float soft){float i=min(floor(par*4.),3.),f=par*4.-i;float d=i<.5?uD.x:i<1.5?uD.y:i<2.5?uD.z:uD.w;return d<=0.?0.:d>=1.?1.:smoothstep(-soft,0.,d-f);}
float lineGlow(vec2 s,float z){vec3 m=pathMap(s);float q=m.y*m.y+z*z;return drawn(m.z,.03)*.0011/(q+.0009);}
`;
