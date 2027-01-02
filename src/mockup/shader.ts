/*
 * A record as an object, sleeve, disc and labels, by tracing paths through a scene of exact shapes: no model files. Each
 * pass adds one sample a pixel to those before it, so the picture is there at once and grows clean while it rests.
 * Lengths are in half the side of a sleeve.
 */

export const VERTEX = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`

const NOISE = `
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
`

/** What the vinyl is pressed from: rgb is its colour, linear, and alpha how much light goes through. */
export const PRESS = `#version 300 es
precision highp float;uniform int uKind;uniform float uSize;uniform bool uSwatch;uniform vec3 uC1,uC2,uC3;out vec4 o;${NOISE}
// drops flung from the middle: n is how many fit round, lo and hi their sizes
float drops(vec2 p,float n,float lo,float hi,float sd){float r=length(p),a=atan(p.y,p.x);vec2 q=vec2(a*n/6.2832,log(r+.15)*n*.16);vec2 i=floor(q);float m=0.;
 for(int x=-1;x<2;x++)for(int y=-1;y<2;y++){vec2 c=i+vec2(x,y);vec2 w=vec2(mod(c.x,n),c.y)+sd;float k=h1(w);if(k<.45)continue;vec2 d=q-c-vec2(h1(w+3.1),h1(w+7.7));d.y*=mix(.25,.9,h1(w+5.));float R=mix(lo,hi,pow(h1(w+9.),3.));m=max(m,smoothstep(R,R*.8,length(d)+.12*(vn(q*6.+sd)-.5)));}return m;}
void main(){vec2 p=gl_FragCoord.xy/uSize*2.-1.;float r=length(p),a=atan(p.x,p.y);vec3 c=vec3(.012);float t=0.;
 if(uKind==1){c=uC1*(.94+.1*fbm(p*3.));}
 else if(uKind==2){float d=clamp(p.y*.5+.5+.25*(fbm(p*2.)-.5),0.,1.);c=uC1*mix(.3,1.,d);t=mix(.45,.86,d);}
 else if(uKind==3){float s=vn(vec2(a*26.,r*1.5))*.6+vn(vec2(a*70.+9.,r*3.))*.4;s=mix(s,fbm(p*5.),.25);float h=(r-.3)/.7+(s-.5)*.62;c=mix(uC2,uC1,smoothstep(0.,.4,h));c=mix(c,uC1*.25,smoothstep(.45,.75,h));c=mix(c,vec3(.01),smoothstep(.72,.96,h));}
 else if(uKind==4){float b=max(drops(p,46.,.1,.62,1.),drops(p,110.,.08,.5,8.));c=mix(uC1,uC2,b);c=mix(c,uC3,drops(p,60.,.05,.42,21.)*(1.-b));}
 else if(uKind==5){float s=fbm(p*1.9+2.2*vec2(fbm(p*1.6+5.),fbm(p*1.6+1.)));s=smoothstep(.38,.7,s);c=mix(mix(vec3(.8,.84,.88),uC1,.2),uC1,s);t=mix(.84,.16,s);}
 // For a tile: the disc as an eye sees it, its label and the edge.
 if(uSwatch){c=mix(c,vec3(.8),t*.3);c*=.92+.16*smoothstep(.1,.9,abs(sin(a+.6)));float e=3./uSize;c=mix(uC2,c,smoothstep(.33-e,.33+e,r));o=vec4(pow(c,vec3(1./2.2)),1.)*(1.-smoothstep(1.-2.*e,1.,r))*smoothstep(.03-e,.03+e,r);return;}
 o=vec4(c,t);}`

export const TRACE = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
uniform sampler2D uPrev,uFront,uBack,uA,uB,uVinyl;uniform vec2 uRes;uniform int uFrame,uSeed;
uniform vec3 uEye,uAt,uUp;uniform float uFov,uLens,uFocus;
uniform int uNS,uND;uniform mat3 uSR[2];uniform vec3 uSP[2];uniform mat3 uDR[2];uniform vec3 uDP[2];
uniform vec3 uGround,uSun,uSunC,uSky,uBoxC;uniform float uSunR,uGroundRough;uniform int uGobo;uniform vec4 uBox;
out vec4 o;${NOISE}
const float HZ=.0125,DR=.952,DH=.0055,LR=.317,HOLE=.0235;
uint st;float rnd(){st=st*747796405u+2891336453u;uint w=((st>>((st>>28u)+4u))^st)*277803737u;w=(w>>22u)^w;return float(w)/4294967296.;}
mat3 basis(vec3 n){vec3 a=abs(n.z)<.9?vec3(0,0,1):vec3(1,0,0);vec3 t=normalize(cross(a,n));return mat3(t,cross(n,t),n);}
struct Hit{float t;vec3 n,g,tan;vec3 alb;float tr,ax,ay,f0;int id;};
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
// nearest thing along the ray: 0 ground, 1.. sleeves, 11.. discs
float sleeveT(int i,vec3 ro,vec3 rd,out vec3 lp,out int ax){vec3 O=uSR[i]*(ro-uSP[i]),D=uSR[i]*rd;vec3 b=vec3(1,1,HZ);vec3 m=1./D,k=abs(m)*b,a=-m*O-k,c=-m*O+k;float n=max(a.x,max(a.y,a.z)),f=min(c.x,min(c.y,c.z));if(n>f||f<0.||n<0.)return 1e9;ax=a.x>a.y?(a.x>a.z?0:2):(a.y>a.z?1:2);lp=O+D*n;return n;}
float discT(int i,vec3 ro,vec3 rd,out vec3 lp,out int side){vec3 O=uDR[i]*(ro-uDP[i]),D=uDR[i]*rd;float best=1e9;
 for(int s=-1;s<2;s+=2){float t=(float(s)*DH-O.z)/D.z;if(t>0.&&t<best&&D.z*float(s)<0.){vec3 q=O+D*t;float r=length(q.xy);if(r<DR&&r>HOLE){best=t;lp=q;side=s;}}}
 float A=dot(D.xy,D.xy),B=dot(O.xy,D.xy),C=dot(O.xy,O.xy)-DR*DR,d=B*B-A*C;if(d>0.){float t=(-B-sqrt(d))/A;if(t>0.&&t<best){vec3 q=O+D*t;if(abs(q.z)<DH){best=t;lp=q;side=0;}}}
 return best;}
float tracks(float r,out float a){ // how rough the grooves are at this radius, smooth in the gaps
 float u=(r-LR)/(DR-LR);a=.05;if(u<.13||u>.975)return 0.;float g=0.;for(int i=1;i<5;i++){float c=.13+.845*float(i)/5.+.02*sin(float(i)*4.);g=max(g,smoothstep(.0045,.002,abs(u-c)));}
 float l=vn(vec2(r*90.,1.))*.5+vn(vec2(r*420.,4.))*.5;a=mix(mix(.3,.62,l),.035,g);return 1.-g;}
bool trace(vec3 ro,vec3 rd,out Hit h){h.t=1e9;h.id=-1;vec3 lp,bp;int ax,sd,bax=0,bsd=0;
 if(rd.z<0.){h.t=-ro.z/rd.z;h.id=0;}
 for(int i=0;i<uNS;i++){float t=sleeveT(i,ro,rd,lp,ax);if(t<h.t){h.t=t;h.id=1+i;bp=lp;bax=ax;}}
 for(int i=0;i<uND;i++){float t=discT(i,ro,rd,lp,sd);if(t<h.t){h.t=t;h.id=11+i;bp=lp;bsd=sd;}}
 if(h.id<0)return false;h.tr=0.;h.f0=.04;
 if(h.id==0){vec3 p=ro+rd*h.t;float n=fbm(p.xy*9.),m=vn(p.xy*260.);h.alb=uGround*(.93+.1*n+.06*(m-.5));h.g=vec3(0,0,1);h.n=normalize(vec3((vn(p.xy*190.)-.5)*.05,(vn(p.xy*190.+40.)-.5)*.05,1.));h.tan=vec3(1,0,0);h.ax=h.ay=uGroundRough;return true;}
 float lod=log2(max(1.,h.t*uFov/uRes.y*1024.))*.8;
 if(h.id<10){int i=h.id-1;vec3 n=vec3(0);if(bax==0)n.x=sign(bp.x);else if(bax==1)n.y=sign(bp.y);else n.z=sign(bp.z);vec3 g=n;
  vec2 uv=vec2(bp.z>0.?bp.x:-bp.x,bp.y)*.5+.5;h.tan=vec3(1,0,0);
  if(bax==2){h.alb=lin(bp.z>0.?textureLod(uFront,uv,lod).rgb:textureLod(uBack,uv,lod).rgb);
   vec2 e=max(abs(bp.xy)-(1.-.011),0.)/.011;n.xy+=sign(bp.xy)*e*e*.8; // folded board: the edge rounds off
   // the board lies over a disc and is never quite flat
   n.xy+=.022*(vec2(vn(bp.xy*2.1+5.),vn(bp.xy*2.1+25.))-.5)*2.+.01*(vec2(vn(bp.xy*60.),vn(bp.xy*60.+9.))-.5);}
  else{h.tan=vec3(0,0,1);vec2 q=clamp(bp.xy,-.985,.985);h.alb=lin(textureLod(uFront,q*.5+.5,4.).rgb);
   if(bax==0&&bp.x>0.){float z=abs(bp.z);h.alb=z<HZ*.62?vec3(.01):vec3(.72,.68,.6);}
   else if(bax==1){float z=abs(bp.z);h.alb*=z<.0012?.35:1.;}}
  h.g=g*uSR[i];h.n=normalize(n)*uSR[i];h.tan=h.tan*uSR[i];h.ax=h.ay=.2;return true;}
 int i=h.id-11;float r=length(bp.xy);vec3 R=vec3(bp.xy/r,0),n=bsd==0?R:vec3(0,0,float(bsd)),g=n;vec2 q=vec2(bsd<0?-bp.x:bp.x,bp.y);
 if(bsd!=0&&r<LR){h.alb=lin(bsd>0?textureLod(uA,q/LR*.5+.5,max(0.,lod-2.)).rgb:textureLod(uB,q/LR*.5+.5,max(0.,lod-2.)).rgb);h.ax=h.ay=.34;h.f0=.03;
  n.xy+=R.xy*(smoothstep(.008,0.,abs(r-.118))*.16*sign(.118-r)+smoothstep(.012,0.,LR-r)*.5);h.tan=vec3(1,0,0);}
 else{vec4 v=textureLod(uVinyl,(bsd==0?q*.99:q)/DR*.5+.5,max(0.,lod-1.));h.alb=v.rgb;h.tr=v.a;h.f0=.05;float a;float m=tracks(r,a);h.tan=R;h.ax=a;h.ay=mix(.03,.045,m);
  if(bsd==0){h.ax=h.ay=.06;h.tan=vec3(0,0,1);}
  else{float e=smoothstep(DR-.014,DR,r);n.xy+=R.xy*(e*e*.9-.14*smoothstep(.0,.012,DR-.016-r)*smoothstep(.02,.012,DR-.016-r));
   n.xy+=R.xy*(vn(vec2(r*700.,2.))-.5)*.05*m+.004*(vec2(vn(bp.xy*3.),vn(bp.xy*3.+8.))-.5);}}
 h.g=g*uDR[i];h.n=normalize(n)*uDR[i];h.tan=h.tan*uDR[i];return true;}
// light left over on the way to the lamp; coloured where it goes through the vinyl
vec3 shade(vec3 ro,vec3 rd){vec3 T=vec3(1),lp;int k;for(int i=0;i<uNS;i++)if(sleeveT(i,ro,rd,lp,k)<1e8)return vec3(0);
 for(int i=0;i<uND;i++)if(discT(i,ro,rd,lp,k)<1e8){float r=length(lp.xy);if(r<LR)return vec3(0);vec4 v=textureLod(uVinyl,vec2(k<0?-lp.x:lp.x,lp.y)/DR*.5+.5,2.);T*=v.a*sqrt(v.rgb);}
 return T;}
float gobo(vec3 p,vec3 l){if(uGobo==0)return 1.;vec3 q=p+l*((3.2-p.z)/l.z);vec3 c=uSun*(3.2/uSun.z);vec2 d=q.xy-c.xy;
 if(uGobo==1){d=mat2(.94,.34,-.34,.94)*d;d.y-=.1;vec2 a=abs(d);if(a.x>1.75||a.y>2.3)return 0.;float bx=min(abs(d.x),9.),by=min(abs(d.y-.77),abs(d.y+.77));return bx<.07||by<.07?0.:1.;}
 d=mat2(.9,.43,-.43,.9)*d;if(abs(d.x)>2.6||abs(d.y)>2.6)return 0.;return fract(d.y*2.3)<.62?1.:0.;}
vec3 env(vec3 d,float k){vec3 c=uSky*(.55+.45*d.z)*mix(1.,.05+.33*smoothstep(-.1,.9,dot(d.xy,normalize(uSun.xy))),k);vec3 b=normalize(vec3(uBox.xy,1.));mat3 m=basis(b);vec3 q=d*m;if(q.z>0.){vec2 a=abs(q.xy/q.z)/uBox.zw;float e=smoothstep(1.05,.85,a.x)*smoothstep(1.05,.85,a.y);c+=uBoxC*e;}return c;}
vec3 cosd(vec3 n){float a=6.2832*rnd(),z=rnd(),r=sqrt(z);return basis(n)*vec3(r*cos(a),r*sin(a),sqrt(1.-z));}
vec3 path(vec3 ro,vec3 rd){vec3 L=vec3(0),T=vec3(1);float sp=0.;Hit h;mat3 sb=basis(uSun);
 for(int b=0;b<6;b++){if(!trace(ro,rd,h)){vec3 e=env(rd,sp);L+=T*(b>1?min(e,vec3(5)):e);break;}
  vec3 p=ro+rd*h.t,v=-rd;if(dot(h.n,v)<.02)h.n=normalize(h.n+v*(.04-dot(h.n,v)));vec3 pe=p+h.g*2e-4;
  vec3 tx=normalize(h.tan-h.n*dot(h.tan,h.n)),ty=cross(h.n,tx);
  float a=6.2832*rnd(),r=uSunR*sqrt(rnd());vec3 l=normalize(sb*vec3(r*cos(a),r*sin(a),1.));float nl=dot(h.n,l),nv=max(dot(h.n,v),.02);
  if(nl>0.&&dot(h.g,l)>0.){float g=gobo(p,l);if(g>0.){vec3 s=shade(pe,l)*g*uSunC;if(s.x+s.y+s.z>0.){vec3 H=normalize(l+v);float hx=dot(H,tx)/h.ax,hy=dot(H,ty)/h.ay,hz=max(dot(H,h.n),.01);float D=exp(-(hx*hx+hy*hy)/(hz*hz))/(3.1416*h.ax*h.ay*hz*hz*hz*hz);float F=h.f0+(1.-h.f0)*pow(1.-max(dot(H,v),0.),5.);float G=min(1.,min(2.*hz*nv,2.*hz*nl)/max(dot(H,v),.01));
    L+=T*s*min(h.alb*(1.-h.tr)*nl*(1.-h.f0)+F*D*G*.25/nv,vec3(b==0?40.:4.));}}}
  float q=sqrt(-log(max(rnd(),1e-6))),f=6.2832*rnd();vec3 m=normalize(h.n+tx*h.ax*q*cos(f)+ty*h.ay*q*sin(f));float F=h.f0+(1.-h.f0)*pow(1.-max(dot(m,v),0.),5.);float ps=clamp(F*2.5,.1,.6);
  if(rnd()<ps){rd=reflect(rd,m);if(dot(rd,h.g)<=0.)break;T*=F/ps;ro=pe;sp=1.;continue;}
  T*=(1.-F)/(1.-ps);
  if(h.tr>0.&&rnd()<h.tr){T*=sqrt(h.alb);ro=p-h.g*(2.*DH+4e-4)/max(.3,dot(h.g,v));rd=normalize(rd+.05*(vec3(rnd(),rnd(),rnd())-.5));ro=p+rd*((2.*DH+4e-4)/max(.2,dot(h.g,v)));if(ro.z<1e-4){ro.z=1e-4;}continue;}
  T*=h.alb;sp=0.;rd=cosd(h.n);if(dot(rd,h.g)<=0.)break;ro=pe;
  if(b>2){float k=max(T.x,max(T.y,T.z));if(rnd()>k)break;T/=k;}}
 return L;}
void main(){ivec2 px=ivec2(gl_FragCoord.xy);st=uint(px.x)*1973u+uint(px.y)*9277u+uint(uFrame)*26699u+uint(uSeed)*7919u+1u;rnd();rnd();
 vec3 w=normalize(uAt-uEye),u=normalize(cross(w,uUp)),v=cross(u,w);
 float a=rnd()+rnd()-1.,b=rnd()+rnd()-1.;vec2 s=((gl_FragCoord.xy+vec2(a,b)*.75)-uRes*.5)/uRes.y*uFov;vec3 d=normalize(w+u*s.x+v*s.y);
 float k=uFocus/dot(d,w),A=6.2832*rnd(),R=uLens*sqrt(rnd());vec3 off=(u*cos(A)+v*sin(A))*R;vec3 c=path(uEye+off,normalize(d*k-off));
 if(any(isnan(c))||any(isinf(c)))c=vec3(0);o=vec4(min(c,vec3(30)),1.)+(uFrame>0?texelFetch(uPrev,px,0):vec4(0));}`

/** The sum of the passes as a print: straight up to 0.7 with a soft shoulder above, so the sleeve keeps its colours, and a fine grain. */
export const DEVELOP = `#version 300 es
precision highp float;uniform sampler2D uT;uniform float uExp,uGrain;uniform int uSeed;out vec4 o;${NOISE}
void main(){vec4 t=texelFetch(uT,ivec2(gl_FragCoord.xy),0);vec3 c=t.rgb/t.a*uExp;
 // straight up to 0.7, a soft shoulder above, so the print keeps its colours
 c=mix(c,.7+.3*(1.-exp(-(c-.7)/.3)),step(.7,c));c=pow(max(c,0.),vec3(1./2.2));
 vec2 p=gl_FragCoord.xy;float g=h1(p+float(uSeed)*.37)+h1(p*1.7+3.+float(uSeed)*.37)-1.;float l=dot(c,vec3(.3,.6,.1));o=vec4(c+g*uGrain*(1.-.6*l),1);}`
