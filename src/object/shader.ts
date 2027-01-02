/*
 * Light through one object that is held as distances on a grid: no mesh and no library, so it runs on a phone and in
 * Safari too. Every pass adds one sample to a pixel; what the object does not cover stays clear.
 */
export const VERTEX = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`

/** Chance, the grid, and the way to the next surface. */
const WALK = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;precision highp sampler3D;
uniform sampler2D uPrev;uniform sampler3D uField;uniform vec3 uFrom,uDim;uniform float uCell;
uniform vec4 uAbsent,uCrop;uniform vec2 uAll,uPlace;uniform int uFrame;uniform mat3 uRot;uniform float uFar;
out vec4 o;
const float PI=3.14159265;
// Each pixel has its own start, and every pass moves on by a fixed step that fills the range evenly.
uint sh(uint s){s=s*747796405u+2891336453u;uint w=((s>>((s>>28u)+4u))^s)*277803737u;return (w>>22u)^w;}
uint st;int dims;
float rnd(){st=sh(st);float r=float(st)/4294967296.;dims++;if(dims<13){const float G[12]=float[12](.6180339887,.7548776662,.5698402910,.8191725134,.6710436067,.5497004779,.8566748839,.7338918566,.6287067210,.5385972572,.8812714616,.7766393890);return fract(r+float(uFrame)*G[dims-1]);}return fract(r+.5*fract(float(uFrame)*.618034));}
mat3 basis(vec3 n){vec3 a=abs(n.z)<.9?vec3(0,0,1):vec3(1,0,0);vec3 t=normalize(cross(a,n));return mat3(t,cross(n,t),n);}
float h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}

// A part that is not there is far away.
vec4 field(vec3 p){return textureLod(uField,((p-uFrom)/uCell+.5)/uDim,0.)+uAbsent;}
float low4(vec4 d){return min(min(d.x,d.y),min(d.z,d.w));}
int which(vec4 d){float m=low4(d);return d.x==m?0:d.y==m?1:d.z==m?2:3;}
// The field read through a cubic filter, so that a mirror shows no trace of the grid.
vec4 cubic(vec3 p){vec3 q=(p-uFrom)/uCell,i=floor(q),f=q-i,f2=f*f,f3=f2*f;
 vec3 w0=(1.-3.*f+3.*f2-f3)/6.,w1=(4.-6.*f2+3.*f3)/6.,w3=f3/6.,w2=1.-w0-w1-w3;vec3 a=w0+w1,b=w2+w3,ca=(i-1.+w1/a+.5)/uDim,cb=(i+1.+w3/b+.5)/uDim;
 #define T(x,y,z) textureLod(uField,vec3(x,y,z),0.)
 return a.z*(a.y*(a.x*T(ca.x,ca.y,ca.z)+b.x*T(cb.x,ca.y,ca.z))+b.y*(a.x*T(ca.x,cb.y,ca.z)+b.x*T(cb.x,cb.y,ca.z)))+b.z*(a.y*(a.x*T(ca.x,ca.y,cb.z)+b.x*T(cb.x,ca.y,cb.z))+b.y*(a.x*T(ca.x,cb.y,cb.z)+b.x*T(cb.x,cb.y,cb.z)));}
vec3 normalAt(vec3 p,int k,float e){return normalize(vec3(cubic(p+vec3(e,0,0))[k]-cubic(p-vec3(e,0,0))[k],cubic(p+vec3(0,e,0))[k]-cubic(p-vec3(0,e,0))[k],cubic(p+vec3(0,0,e))[k]-cubic(p-vec3(0,0,e))[k])+1e-9);}
bool inBox(vec3 ro,vec3 rd,out float a,out float b){vec3 lo=uFrom,hi=uFrom+(uDim-1.)*uCell,m=1./rd,s=(lo-ro)*m,t=(hi-ro)*m,n=min(s,t),f=max(s,t);a=max(0.,max(n.x,max(n.y,n.z)));b=min(f.x,min(f.y,f.z));return b>a;}
// To the next surface. med is the clear part the ray is inside of, or -1.
float march(vec3 ro,vec3 rd,int med,out int part){float a,b;part=-1;if(!inBox(ro,rd,a,b))return -1.;float t=a+1e-5,eps=uCell*.03;
 for(int i=0;i<260&&t<b;i++){vec4 f=field(ro+rd*t);if(med>=0){f[med]=-f[med];}float d=low4(f);if(d<eps){part=which(f);return t;}t+=max(d*.92,uCell*.06);}
 return -1.;}
`

/** One sample for a pixel, added to those before it. */
const SAMPLE = `void main(){ivec2 here=ivec2(gl_FragCoord.xy),px=here+ivec2(uPlace);st=sh(uint(px.x)+sh(uint(px.y)+77u));dims=0;
 vec2 j=vec2(rnd()+rnd(),rnd()+rnd())-1.;
 // uCrop: what the whole picture shows of the plane through the object, as a middle and a half size; this may be one tile of it.
 vec2 s=uCrop.xy+((gl_FragCoord.xy+uPlace+j*.7)/uAll*2.-1.)*uCrop.zw;
 vec3 ro=vec3(0,0,uFar),rd=normalize(vec3(s,0)-ro);ro=ro*uRot;rd=rd*uRot;
 vec4 c=path(ro,rd);if(any(isnan(c))||any(isinf(c)))c=vec4(0,0,0,c.w>0.?1.:0.);
 o=vec4(min(c.rgb,vec3(40)),c.a)+(uFrame>0?texelFetch(uPrev,here,0):vec4(0));}`

/** Things in materials of their own, under lamps: light is followed until it is used up. */
export const THINGS = `${WALK}uniform int uKind[4],uDeep;uniform vec3 uCol[4],uMate[4],uThird;
uniform vec3 uTop,uLow,uUp,uFront,uBack;uniform int uLamps;uniform vec3 uLD[4],uLR[4],uLU[4],uLC[4];uniform vec2 uLS[4];
bool clear(int k){return uKind[k]==3;}
vec3 soak(int k){return -log(mix(uCol[k],vec3(1),.05))/.95;}
// How much of a lamp comes through: nothing past a solid part, coloured light through a clear one.
vec3 shade(vec3 ro,vec3 rd){float a,b;if(!inBox(ro,rd,a,b))return vec3(1);float t=a+1e-4;vec3 T=vec3(1);
 for(int i=0;i<110&&t<b;i++){vec4 f=field(ro+rd*t);float d=9.;for(int k=0;k<4;k++){if(clear(k)){if(f[k]<0.){float s=max(-f[k],uCell*.5);T*=exp(-soak(k)*s*.8);d=min(d,s);}else d=min(d,f[k]+uCell*.2);}else{if(f[k]<uCell*.02)return vec3(0);d=min(d,f[k]);}}t+=max(d*.95,uCell*.08);}
 return T;}

// Dark at the horizon, brightest high up, so that a mirror has something to show.
vec3 sky(vec3 d){float y=dot(d,uUp);return y>0.?uTop*mix(.55,1.75,smoothstep(.02,.75,y)):mix(uTop*.55,uLow*mix(.4,1.25,smoothstep(.1,.8,-y)),smoothstep(0.,.16,-y));}
vec3 lamps(vec3 d){vec3 c=vec3(0);for(int i=0;i<uLamps;i++){float f=dot(d,uLD[i]);if(f<=0.)continue;vec2 q=vec2(dot(d,uLR[i]),dot(d,uLU[i]))/f;vec2 e=smoothstep(uLS[i]+.015,uLS[i]-.015,abs(q));c+=uLC[i]*e.x*e.y;}return c;}

// The lamps as a face mirrors them, looked up at every hit: left to chance, a weak mirror shows a bright lamp as loose dots.
vec3 glint(vec3 p,vec3 d,int med){vec3 c=lamps(d);if(c.x+c.y+c.z<=0.)return c;int k;return march(p,d,med,k)<0.?c:vec3(0);}
struct Mat{vec3 col;float rough,metal,coat,sheen;vec3 n;};
float relief(int kind,vec3 p){if(kind==1)return .6*vn(p*150.)+.4*vn(p*70.);if(kind==2)return vn(p*5.);if(kind==6)return pow(abs(sin(p.y*34.+.25*vn(p*3.))),.7)+.12*vn(p*90.);return 0.;}
Mat look(int k,vec3 p,vec3 n){int kind=uKind[k];vec3 c=uCol[k];Mat m=Mat(c,.28,0.,0.,0.,n);
 if(kind==0){m.rough=.32;m.coat=.05;}
 if(kind==1){m.rough=.55;m.sheen=.1;}
 if(kind==2){m.rough=.4;m.coat=.03;float pool=vn(p*3.1+7.);m.col=c*mix(.86,1.06,pool);vec3 q=p*13.,i=floor(q);float s=0.;for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){vec3 g=i+vec3(x,y,z);vec3 r=h33(g);if(r.x*.5+r.y*.5<.52)continue;s=max(s,smoothstep(.22*r.z*r.z+.07,.1*r.z*r.z+.02,length(q-g-.2-.6*h33(g+9.))));}m.col=mix(m.col,dot(c,vec3(.3,.6,.1))<.05?vec3(.8,.72,.58):vec3(.06,.035,.02),s*.85);}
 if(kind==4){m.metal=1.;m.rough=.07;m.col=mix(c,vec3(.95),.12+.5*pow(1.-max(c.r,max(c.g,c.b)),2.));}
 if(kind==5){m.metal=1.;m.rough=.36;m.col=mix(c,vec3(.9),.15);}
 if(kind==6){m.rough=.9;m.sheen=.6;}
 if(kind==7){m.rough=.3;m.coat=.12;vec3 q=p*4.6,i=floor(q);float a=9.,b=9.;vec3 w=vec3(0);for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){vec3 g=i+vec3(x,y,z);vec3 r=h33(g);vec3 v=q-g-r;v*=.8+.5*h33(g+3.);float d=max(length(v),.9*max(abs(v.x+.4*v.y),max(abs(v.y-.3*v.z),abs(v.z))))/(.55+.75*h3(g+5.));if(d<a){b=a;a=d;w=r;}else b=min(b,d);}
  float chip=smoothstep(.02,.05,b-a)*smoothstep(.56,.53,a);vec3 cc=w.x<.42?uMate[k]:w.x<.72?uThird:mix(c,vec3(1),.5)*.8;m.col=mix(c,cc,chip);}
 if(kind==8){m.rough=.3;m.coat=.05;float s=(p.x*.62+p.y*.78)*4.6;float e=smoothstep(.46,.5,abs(fract(s)-.5)*2.);m.col=mix(c,uThird,e);}
 if(kind==9){m.metal=1.;m.rough=.08;}
 float e=kind==1?.0035:kind==2?.02:kind==6?.008:0.;
 if(e>0.){float s=kind==1?.0011:kind==2?.006:.016,h=relief(kind,p);vec3 g=vec3(relief(kind,p+vec3(e,0,0)),relief(kind,p+vec3(0,e,0)),relief(kind,p+vec3(0,0,e)))-h;g*=s/e;m.n=normalize(n-(g-n*dot(g,n)));}
 return m;}
vec3 film(float c,vec3 p){float t=c*1.05+.35*vn(p*1.6)+.1*p.y;return .5+.5*cos(6.2832*(vec3(0.,.33,.62)+t*1.3));}
// A microfacet seen from v, GGX
vec3 facet(vec3 v,float a){vec3 h=normalize(vec3(a*v.x,a*v.y,v.z));float l=h.x*h.x+h.y*h.y;vec3 t=l>0.?vec3(-h.y,h.x,0)/sqrt(l):vec3(1,0,0),b=cross(h,t);float r=sqrt(rnd()),f=6.2832*rnd(),x=r*cos(f),y=r*sin(f),s=.5*(1.+h.z);y=(1.-s)*sqrt(1.-x*x)+s*y;vec3 n=x*t+y*b+sqrt(max(0.,1.-x*x-y*y))*h;return normalize(vec3(a*n.x,a*n.y,max(0.,n.z)));}
float lam(float c,float a){float t=(1.-c*c)/max(c*c,1e-5);return (-1.+sqrt(1.+a*a*t))*.5;}
float fr(float c,float f0){return f0+(1.-f0)*pow(clamp(1.-c,0.,1.),5.);}

vec4 path(vec3 ro,vec3 rd){vec3 L=vec3(0),T=vec3(1);int med=-1;bool boxes=true,glass=false;float alpha=0.;
 for(int b=0;b<uDeep;b++){int k;float t=march(ro,rd,med,k);
  if(k<0){if(b==0)return vec4(0);vec3 e=sky(rd)+(boxes?lamps(rd):vec3(0));if(glass)e+=uBack*smoothstep(.1,-.5,dot(rd,uFront)); /* behind a clear object hangs a white sheet */ L+=T*(b>1?min(e,vec3(6)):e);break;}
  alpha=1.;vec3 p=ro+rd*t;if(med>=0)T*=exp(-soak(med)*t);
  bool out_=k==med;vec3 g=normalAt(p,k,uCell*.5);if(out_)g=-g;
  if(clear(k)){ // through the face of a clear part, or off it
   vec3 n=g;float eta=out_?1.48:1./1.48;vec3 v=-rd;mat3 B=basis(n);vec3 lv=v*B;if(lv.z<.01){lv.z=.01;lv=normalize(lv);}vec3 h=B*facet(lv,.0025);float c=dot(v,h);float s2=eta*eta*(1.-c*c);float F=1.;if(s2<1.){float ct=sqrt(1.-s2);float rs=(eta*c-ct)/(eta*c+ct),rp=(c-eta*ct)/(c+eta*ct);F=.5*(rs*rs+rp*rp);}
   bool own=!out_&&b<2;if(own)L+=T*F*glint(p+g*uCell*.3,reflect(rd,h),-1);bool off=rnd()<F;
   if(off){rd=reflect(rd,h);ro=p+g*uCell*.25;}
   else{rd=normalize(refract(rd,h,eta));ro=p-g*uCell*.25;med=out_?-1:k;glass=true;}
   boxes=!(own&&off);if(b>5){float q=max(T.x,max(T.y,T.z));if(rnd()>q)break;T/=q;}continue;}
  glass=false;Mat m=look(k,p,g);vec3 n=m.n,v=-rd;if(dot(n,v)<.02)n=normalize(n+v*(.03-dot(n,v)));
  vec3 at=p+g*uCell*.3;float nv=max(dot(n,v),.02);bool rough=m.rough>.2&&m.coat==0.;float sr=m.coat>0.?m.coat:m.rough,a=sr*sr;
  vec3 f0=m.metal>.5?(uKind[k]==9?mix(film(nv,p),vec3(.9),.22):m.col):vec3(.045);
  // A lamp, straight on.
  {int i=min(uLamps-1,int(rnd()*float(uLamps)));vec2 q=(vec2(rnd(),rnd())*2.-1.)*uLS[i];vec3 l=uLD[i]+uLR[i]*q.x+uLU[i]*q.y;float r2=dot(l,l);l/=sqrt(r2);float nl=dot(n,l);
   if(nl>0.&&dot(g,l)>0.){float w=4.*uLS[i].x*uLS[i].y/(r2*sqrt(r2))*float(uLamps);vec3 f=vec3(0);vec3 h=normalize(l+v);float hv=max(dot(h,v),0.);
    if(m.metal<.5){f=m.col/PI*(1.-fr(nv,.045));if(m.sheen>0.)f+=m.sheen*mix(m.col,vec3(1),.35)*pow(1.-nv,3.)*.35;}
    if(rough){float hz=dot(h,n),d=hz*hz*(a*a-1.)+1.,D=a*a/(PI*d*d),G=1./(1.+lam(nv,a)+lam(nl,a));f+=mix(f0,vec3(1),pow(1.-hv,5.))*D*G/(4.*nv*nl);}
    if(f.x+f.y+f.z>0.){vec3 s=shade(at,l);L+=T*min(s*uLC[i]*f*nl*w,vec3(b==0?60.:8.));}}}
  bool shown=false;if(m.metal<.5&&!rough&&b<2){shown=true;mat3 B=basis(n);vec3 lv=normalize(v*B);lv.z=max(lv.z,.01);vec3 h=facet(lv,a),l=reflect(-lv,h);if(l.z>0.){vec3 d=B*l;if(dot(d,g)>0.)L+=T*fr(max(dot(lv,h),0.),.045)*glint(at,d,med);}}
  float ps=1.;if(m.metal<.5){float F=fr(nv,.045);ps=clamp(F*3.,.22,.8);}
  if(rnd()<ps){mat3 B=basis(n);vec3 lv=normalize(v*B);lv.z=max(lv.z,.01);vec3 h=facet(lv,a);vec3 l=reflect(-lv,h);if(l.z<=0.)break;float hv=max(dot(lv,h),0.);vec3 F=mix(f0,vec3(1),pow(1.-hv,5.));T*=F*(1.+lam(lv.z,a))/(1.+lam(lv.z,a)+lam(l.z,a))/ps;rd=B*l;if(dot(rd,g)<=0.)rd=reflect(rd,g);boxes=!rough&&!shown;}
  else{float f=6.2832*rnd(),z=rnd(),r=sqrt(z);rd=basis(n)*vec3(r*cos(f),r*sin(f),sqrt(1.-z));if(dot(rd,g)<=0.)rd=reflect(rd,g);T*=(m.col*(1.-fr(nv,.045))+m.sheen*mix(m.col,vec3(1),.35)*pow(1.-nv,3.)*1.1)/(1.-ps);boxes=false;}
  ro=at;if(b>2){float q=min(.98,max(T.x,max(T.y,T.z)));if(rnd()>q)break;T/=q;}}
 return vec4(L,alpha);}
${SAMPLE}`

/** Liquid metal in the studios of `tools/object-3d/draw.ts`, which has the same numbers. */
export const METALS = `${WALK}uniform float uBand,uKeen,uSpin;uniform int uRoom,uMetal;uniform vec3 uTint;
float bx(vec3 r){return r.x+.08*sin(r.y*5.+r.z*3.1+.7);}
float by(vec3 r){return r.y+.08*sin(r.z*4.3+r.x*3.7)+bx(r)*.16;}
float bz(vec3 r){return r.z+.08*sin(r.x*4.9+r.y*2.9);}
// The studios, as bright as they are in a direction: a horizon, long boxes, thin bands.
float room(vec3 r){float x=bx(r),y=by(r);
 if(uRoom==0){float sky=1.-.58*smoothstep(.08,.46,y)+.62*smoothstep(.52,.72,y)-.8*smoothstep(.8,.98,y),low=.015+.5*smoothstep(.14,.58,-y)-.47*smoothstep(.62,.86,-y);return low+(sky-low)*smoothstep(-.015,.03,y)+.9*(1.-smoothstep(.02,.07,abs(y+.42-x*.25)));}
 if(uRoom==1)return .03+1.1*(1.-smoothstep(.24,.3,abs(x+.55)))*smoothstep(-.5,-.35,y)+.9*(1.-smoothstep(.07,.1,abs(x-.62)))+.75*smoothstep(.62,.7,y)*(1.-smoothstep(.9,.96,y))+.12*smoothstep(-1.,.8,y);
 return .04+1.02*smoothstep(-.1,.35,sin(y*13.+x*4.+sin(bz(r)*5.)*1.4))*(.45+.55*smoothstep(-.9,.8,y));}
vec3 metal(float v,float edge,vec3 r){
 if(uMetal==0)return v*1.08*vec3(mix(.93,1.,v),mix(.96,1.,v),1.);
 if(uMetal==1)return (pow(v,2.2)*.62+.012)*vec3(.92,.95,1.)+.35*edge*v;
 if(uMetal==2){float b=smoothstep(0.,.72,v),g=smoothstep(.74,1.1,v);return vec3(mix(.1,.93,b)+.5*g,mix(.035,.6,b)+.52*g,.2*b+.5*g);}
 if(uMetal==3)return mix((.5+.5*cos(6.2832*(vec3(0.,.33,.62)+1.15*edge+.22*r.y+.18*r.x+.35*v)))*(.12+.95*v),vec3(v),.16+.35*smoothstep(.8,1.2,v));
 return mix(uTint*uTint*.1,uTint,smoothstep(.02,.62,v))+(1.-uTint)*.92*smoothstep(.72,1.12,v);}
// A mirror with no blur, so nothing is left to chance but the place in the pixel. Where it meets itself it is mirrored once more.
vec4 path(vec3 ro,vec3 rd){int k;float t=march(ro,rd,-1,k);if(k<0)return vec4(0);vec3 p=ro+rd*t,n=normalAt(p,0,uCell*2.);float f=dot(n,rd);if(f>0.){n=normalize(n-1.02*f*rd);f=dot(n,rd);}
 float edge=pow(1.-max(0.,-f),3.),dim=1.;vec3 r=reflect(rd,n);int again;float s=march(p+n*max(uBand*.22,uCell),r,-1,again);
 if(again==0){r=reflect(r,normalAt(p+n*max(uBand*.22,uCell)+r*s,0,uCell*2.));dim=.72;}
 vec3 w=uRot*r,q=vec3(w.x*cos(uSpin)-w.z*sin(uSpin),w.y,w.x*sin(uSpin)+w.z*cos(uSpin));
 float open=clamp(.5+field(p+n*uBand*.9).x/(uKeen*uBand*1.5),0.,1.);
 return vec4(clamp(metal(clamp(room(q)*dim,0.,1.35),edge,w)*mix(.55,1.,open)*(dim<1.?.86:1.),0.,1.),1);}
${SAMPLE}`

/**
 * The sum as a picture, straight or premultiplied. Things go through Khronos' neutral tone curve: colours stay as they
 * were picked, highlights roll off. Metals are worked out as they are shown.
 */
export const DEVELOP = `#version 300 es
precision highp float;uniform sampler2D uT;uniform float uCount;uniform bool uStraight,uPlain;out vec4 o;
vec3 neutral(vec3 c){float x=min(c.r,min(c.g,c.b)),f=x<.08?x-6.25*x*x:.04;c-=f;float p=max(c.r,max(c.g,c.b));if(p<.76)return c;float d=.24,n=1.-d*d/(p+d-.76);c*=n/p;return mix(c,vec3(n),1.-1./(.15*(p-n)+1.));}
void main(){vec4 t=texelFetch(uT,ivec2(gl_FragCoord.xy),0);float a=t.a/uCount;vec3 c=t.a>0.?t.rgb/t.a:vec3(0);if(uPlain)c=pow(clamp(c,0.,1.),vec3(.92));else{c=clamp(neutral(c),0.,1.);c=mix(12.92*c,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}o=vec4(uStraight?c:c*a,a);}`
