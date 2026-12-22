// The empty quarter at night: a sea of dunes under the Milky Way.  Used as the marched backdrop of the opening; y is up, the drill site is the origin.
export const desertFrag = /* glsl */`
uniform float uGY,uOff,uLamp;
const vec3 MOON=normalize(vec3(-.80,.30,.16));
float n2(vec2 p){return noise(vec3(p,.5));}
// one train of dunes: long windward ramp, knife-edge crest, short slip face
float train(vec2 p,float k,float wob,float s){float x=p.x*k+wob*(n2(p*k*.85+s)-.5)*2.+.35*wob*(n2(p*k*2.3+s+9.)-.5);float c=floor(x),f=x-c;float u=f<.70?f/.70:(1.-f)/.30;float up=u*u*(1.6-.6*u);float am=.35+1.15*n2(vec2(c*3.7+s,p.y*k*.42+n2(vec2(p.y*k*.9,c))*1.1));return mix(up,u,.35)*am;}
float dune(vec2 p,int n){float flat_=smoothstep(26.,190.,length(p*vec2(1.,.8)));float big=n2(p*.00115+4.);
  vec2 a=mat2(.94,.34,-.34,.94)*p;float h=train(a,1./340.,1.10,3.)*62.*(.35+1.1*big);
  vec2 b=mat2(.80,-.60,.60,.80)*p;h+=train(b,1./118.,.95,17.)*13.*(.3+1.2*n2(p*.006+8.));
  if(n>2)h+=(noise(vec3(p*.055,2.))-.5)*1.5+(fbm3(vec3(p*.021,6.))-.5)*3.2*(1.-flat_)*smoothstep(16.,60.,length(p));if(n>3){float w=p.x*.92+p.y*.40+5.*n2(p*.035);h+=.16*pow(.5+.5*sin(w*1.05+2.2*n2(p*.11)),1.6);}
  return h*flat_*(1.-.55*smoothstep(3000.,9000.,length(p)));}
vec3 stars(vec3 d){vec3 c=vec3(0.);for(int i=0;i<3;i++){float s=i==0?95.:i==1?190.:330.;vec3 q=d*s;vec3 id=floor(q);vec3 f=fract(q)-.5;vec3 r=h13(dot(id,vec3(1.,57.,113.))+float(i)*331.);vec3 o=(r-.5)*.6;float m=pow(r.x,i==0?22.:15.);float l=length(f-o);float tw=.8+.2*sin(uTime*(3.+5.*r.y)+r.z*40.);c+=mix(vec3(1.,.76,.52),vec3(.62,.78,1.),r.y)*m*smoothstep(.22,.0,l)*(i==0?9.:3.4)*tw;}return c;}
// the galaxy stands up out of the horizon right behind the one light on the ground
const vec3 GP=vec3(.9145,-.4030,-.0344),GC=normalize(vec3(.087,.279,-.956)),GU=cross(GP,GC);
vec3 air(vec3 d){float h=max(d.y,0.);vec3 col=mix(vec3(.026,.047,.078),vec3(.0030,.0062,.0190),smoothstep(.0,.42,h));return col+vec3(.018,.040,.034)*exp(-pow((h-.075)*11.,2.))*(.5+.6*n2(d.xz*3.));}
vec3 sky(vec3 d){float h=max(d.y,0.);vec3 col=air(d);
  float x=dot(d,GP),l=atan(dot(d,GU),dot(d,GC));vec3 q=vec3(x*6.,l*3.2,1.);float w1=fbm5(q*1.1+2.),w2=fbm5(q*2.6+w1*1.9+7.),w3=fbm5(q*7.+w2*1.4),w4=fbm3(q*24.+w3*2.);
  float core=exp(-pow(l/.34,2.)),wid=.062+.070*core;float y=x+.045*(w1-.5);float band=exp(-pow(y/wid,2.)),wide=exp(-pow(y/(wid*2.4),2.));
  float c0=y+.008+.075*(w2-.5)+.050*(w3-.5)+.020*(w4-.5);float lane=exp(-pow(c0/(.010+.016*w1),2.));   // the great rift, and the feathers that leave it
  float r1=1.-abs(fbm5(vec3(x*15.+l*5.,l*4.-x*7.,4.)+w1*1.6)*2.-1.),r2=1.-abs(fbm5(vec3(x*34.-l*9.,l*9.+x*12.,8.)+w2*1.8)*2.-1.);float near=exp(-pow(c0/(.055+.05*core),2.));
  float vein=(smoothstep(.80,.98,r1)*.85+smoothstep(.84,.99,r2)*.55)*near;float dust=sat(lane*(.55+.9*smoothstep(.30,.62,w3))+vein*.95);
  float glow_=band*(.32+.95*core)*(.30+1.35*smoothstep(.25,.80,w3)*(.7+.6*w4))+wide*.085*(.5+w2);
  vec3 g=mix(vec3(.42,.56,.92),vec3(1.,.70,.42),sat(core*.80+.25*(w2-.4)))*glow_*.78;g*=mix(vec3(1.),vec3(.070,.040,.030),dust);
  g+=vec3(1.,.16,.22)*pow(sat(1.-abs(w3-.62)*9.),2.)*band*.13*(1.-dust);
  float grit=pow(noise(d*420.),9.)*3.2+pow(noise(d*780.+5.),11.)*4.5;g+=mix(vec3(.75,.85,1.),vec3(1.,.82,.62),core)*grit*(band*.9+wide*.35)*(1.-.92*dust);
  col+=g*smoothstep(.0,.10,h);col+=stars(d)*(.8+1.1*band)*(1.-.85*dust)*smoothstep(.0,.10,h);return col;}
float d2_(vec3 p,float g){vec3 L=vec3(0.,g+30.,0.)-p;return dot(L,L);}
vec3 meteor(vec3 d){float u=(uTime-.62)/.55;if(u<0.||u>1.)return vec3(0.);vec2 q=vec2(d.x,d.y)/max(-d.z,.05),a=vec2(-.62,.34),v=normalize(vec2(.90,-.28));q-=a;float x=dot(q,v)-u*.62,y=dot(q,vec2(-v.y,v.x));return vec3(.75,.88,1.)*exp(-y*y*2.2e6/(1.+9.*sat(-x*4.)))*exp(x*13.)*step(x,0.)*sin(PI*u)*5.;}
void main(){
  if(uOff>.5){outColor=vec4(.002,.002,.003,1.);gl_FragDepth=.99999;return;}
  vec3 ro=uCam,rd=rayDir();float top=uGY+125.;float t=ro.y>top?(rd.y<0.?(top-ro.y)/rd.y:1e6):.5;float pt=t;bool hit=false;
  if(rd.y<.02)for(int i=0;i<96;i++){vec3 p=ro+rd*t;float d=p.y-uGY-dune(p.xz,2);if(d<.0008*t){hit=true;break;}pt=t;t+=max(d*.62,.0016*t);if(t>16000.)break;}
  vec3 hz=air(normalize(vec3(rd.x,.030,rd.z)))*.9;hz+=vec3(.9,.66,.44)*.030*exp(-pow((rd.x/max(-rd.z,.05)-.02)/.16,2.));vec3 col;
  if(hit){float a=pt,b=t;for(int i=0;i<5;i++){float m=.5*(a+b);vec3 p=ro+rd*m;if(p.y-uGY-dune(p.xz,3)<.0004*m)b=m;else a=m;}t=b;vec3 p=ro+rd*t;vec2 q=p.xz;int N=t<900.?4:3;float e=max(.25,.0012*t);
    float h=dune(q,N);vec3 n=normalize(vec3(h-dune(q+vec2(e,0.),N),e,h-dune(q+vec2(0.,e),N)));
    float sh=1.;for(int i=1;i<9;i++){float s=5.*float(i)*float(i)+.008*t;vec3 k=p+MOON*s;float d=k.y-uGY-dune(k.xz,2);sh=min(sh,sat(.72+d/(s*.075+.0012*t)));}
    float dif=sat(dot(n,MOON))*sh;vec3 alb=vec3(.52,.30,.150)*(.82+.36*fbm3(vec3(q*.021,1.)))*(t<700.?.62+.76*fbm3(vec3(q*.19,3.)):1.);
    col=alb*(vec3(.58,.78,1.08)*dif*.80+vec3(.022,.040,.090)*(.35+.65*n.y)*.90+vec3(1.,.74,.50)*.040*sat(dot(n,normalize(vec3(.1,.30,-1.)))));
    // the wind: veils of sand racing low over the ground, thickest where they leave a crest
    {vec2 a=vec2(dot(q,vec2(.94,.34)),dot(q,vec2(-.34,.94)));a.y+=16.*(n2(a*.006+3.)-.5);float g=fbm3(vec3(a.x*.013-uTime*1.35,a.y*.060,uTime*.25)),k=noise(vec3(a.x*.045-uTime*3.6,a.y*.21,uTime*.6));float v=smoothstep(.50,.80,g*.80+k*.24)*(.30+.90*smoothstep(4.,40.,h));col=mix(col,vec3(.075,.070,.072)+vec3(.62,.44,.27)*(.070+.42*uLamp*(5200./(d2_(p,uGY)+9000.))),v*.62*exp(-t*.00042));}
    // the one lamp
    vec3 L=vec3(0.,uGY+30.,0.)-p;float d2=dot(L,L);col+=alb*vec3(1.,.56,.22)*uLamp*(.25+.75*sat(dot(n,normalize(L))))*(2600./(d2+1500.)+60000./(d2+60000.)*.62);
    float f=1.-exp(-t*.000135);col=mix(col,hz,f*.92);}
  else{col=sky(rd)+meteor(rd);t=16000.;}
  float ah=atan(rd.x,-rd.z);
  outColor=vec4(col,1.);if(hit)writeDepth(ro+rd*t);else gl_FragDepth=.99999;
}`;
