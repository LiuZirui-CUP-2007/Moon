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
