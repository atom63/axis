/*
 * The mockups by tracing paths through a scene of exact shapes: no model files. Each pass adds one sample a pixel to
 * those before it, so the picture is there at once and grows clean while it rests. What the things are is in `kinds/`;
 * here is what they all have: the camera, the light, the table or the wall, and how light is thrown back.
 */
import type { MockupKind } from './kind'

export const VERTEX = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`

/** Most things in one scene. */
export const THINGS = 8

export const NOISE = `
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
`

const HEAD = `precision highp float;precision highp int;precision highp sampler2D;
uniform sampler2D uPrev,uPlate;uniform vec2 uRes;uniform int uFrame,uSeed;
uniform vec3 uEye,uAt,uUp;uniform float uFov,uLens,uFocus;
uniform int uN;uniform mat3 uR[${THINGS}];uniform vec3 uP[${THINGS}];uniform vec4 uK[${THINGS}];uniform vec4 uD[4];
uniform vec3 uGround,uSun,uSunC,uSky,uBoxC;uniform float uSunR,uFloor;uniform int uGobo,uWall;uniform vec4 uBox;
out vec4 o;${NOISE}
uint st;float rnd(){st=st*747796405u+2891336453u;uint w=((st>>((st>>28u)+4u))^st)*277803737u;w=(w>>22u)^w;return float(w)/4294967296.;}
mat3 basis(vec3 n){vec3 a=abs(n.z)<.9?vec3(0,0,1):vec3(1,0,0);vec3 t=normalize(cross(a,n));return mat3(t,cross(n,t),n);}
// n the normal that is lit, g the one of the shape; tr how much goes through, and deep how far to the other side; ax and ay the roughness along tan and across it
struct Hit{float t;vec3 n,g,tan;vec3 alb;float tr,ax,ay,f0,deep;int id,face;vec3 q;};
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
// a box about the origin: how far to it, and through which axis
float box(vec3 O,vec3 D,vec3 b,out int ax){vec3 m=1./D,k=abs(m)*b,a=-m*O-k,c=-m*O+k;float n=max(a.x,max(a.y,a.z)),f=min(c.x,min(c.y,c.z));if(n>f||f<0.||n<0.)return 1e9;ax=a.x>a.y?(a.x>a.z?0:2):(a.y>a.z?1:2);return n;}
// how wide a pixel is at the hit
float wide(float t){return t*uFov/uRes.y;}
`

const TAIL = `
bool trace(vec3 ro,vec3 rd,out Hit h){h.t=1e9;h.id=-1;h.tr=0.;h.f0=.04;h.deep=0.;
 if(rd.z<0.){h.t=-ro.z/rd.z;h.id=0;}
 if(uFloor<0.&&rd.y<0.){float t=(uFloor-ro.y)/rd.y;if(t>0.&&t<h.t){h.t=t;h.id=1;}}
 find(ro,rd,h);
 if(h.id<0)return false;
 if(h.id>1){dress(h,rd);return true;}
 vec3 p=ro+rd*h.t;
 if(h.id==1){vec2 f=p.xz;h.alb=uGround*.62*(.9+.16*fbm(f*vec2(3.,5.))+.05*(vn(f*240.)-.5));h.g=vec3(0,1,0);h.n=normalize(vec3((vn(f*90.)-.5)*.03,1.,(vn(f*90.+40.)-.5)*.03));h.tan=vec3(1,0,0);h.ax=h.ay=.3;return true;}
 float n=fbm(p.xy*9.),m=vn(p.xy*260.);h.alb=uGround*(.93+.1*n+.06*(m-.5));h.g=vec3(0,0,1);h.n=normalize(vec3((vn(p.xy*190.)-.5)*.05,(vn(p.xy*190.+40.)-.5)*.05,1.));h.tan=vec3(1,0,0);h.ax=h.ay=.4;
 if(uWall==1){vec2 e=vec2(.004,0);float b=fbm(p.xy*17.);h.n=normalize(vec3((b-fbm((p.xy+e.xy)*17.))*.16,(b-fbm((p.xy+e.yx)*17.))*.16,.1)+vec3(h.n.xy,0.)*.05);h.ax=h.ay=.55;}
 if(uWall==2){float b=fbm(p.xy*1.7+3.),k=fbm(p.xy*7.+9.);h.alb=uGround*(.62+.5*b+.22*(k-.5)+.1*(m-.5));float pit=smoothstep(.83,.9,vn(p.xy*38.))*step(.5,vn(p.xy*3.));h.alb*=1.-.22*pit;h.n=normalize(h.n+vec3((fbm(p.xy*30.)-.48)*.16,(fbm(p.xy*30.+20.)-.48)*.16,0.));h.ax=h.ay=.6;}
 return true;}
float gobo(vec3 p,vec3 l){if(uGobo==0)return 1.;vec3 q=p+l*((3.2-p.z)/l.z);vec3 c=uSun*(3.2/uSun.z);vec2 d=q.xy-c.xy;
 if(uGobo==1){d=mat2(.94,.34,-.34,.94)*d;d.y-=.1;vec2 a=abs(d);if(a.x>1.75||a.y>2.3)return 0.;float bx=min(abs(d.x),9.),by=min(abs(d.y-.77),abs(d.y+.77));return bx<.07||by<.07?0.:1.;}
 d=mat2(.9,.43,-.43,.9)*d;if(abs(d.x)>2.6||abs(d.y)>2.6)return 0.;return fract(d.y*2.3)<.62?1.:0.;}
vec3 env(vec3 d,float k){vec3 c=uSky*(.55+.45*d.z)*mix(1.,.05+.33*smoothstep(-.1,.9,dot(d.xy,normalize(uSun.xy))),k);vec3 b=normalize(vec3(uBox.xy,1.));mat3 m=basis(b);vec3 q=d*m;if(q.z>0.){vec2 a=abs(q.xy/q.z)/uBox.zw;float e=smoothstep(1.05,.85,a.x)*smoothstep(1.05,.85,a.y);c+=uBoxC*e;}return c;}
vec3 cosd(vec3 n){float a=6.2832*rnd(),z=rnd(),r=sqrt(z);return basis(n)*vec3(r*cos(a),r*sin(a),sqrt(1.-z));}
vec3 path(vec3 ro,vec3 rd){vec3 L=vec3(0),T=vec3(1);float sp=0.;Hit h;mat3 sb=basis(uSun);
 for(int b=0;b<6;b++){bool hit=trace(ro,rd,h);
  // a table has no end to be seen: it goes on upwards like the paper behind a photograph
  if(!hit&&b==0&&uFloor>=0.){ro+=rd*30.;rd=normalize(vec3(rd.xy,-.03-max(ro.z,0.)*.01));hit=trace(ro,rd,h);}
  if(!hit){vec3 e=env(rd,sp);L+=T*(b>1?min(e,vec3(5)):e);break;}
  vec3 p=ro+rd*h.t,v=-rd;if(dot(h.n,v)<.02)h.n=normalize(h.n+v*(.04-dot(h.n,v)));vec3 pe=p+h.g*2e-4;
  vec3 tx=normalize(h.tan-h.n*dot(h.tan,h.n)),ty=cross(h.n,tx);
  float a=6.2832*rnd(),r=uSunR*sqrt(rnd());vec3 l=normalize(sb*vec3(r*cos(a),r*sin(a),1.));float nl=dot(h.n,l),nv=max(dot(h.n,v),.02);
  if(nl>0.&&dot(h.g,l)>0.){float g=gobo(p,l);if(g>0.){vec3 s=pass(pe,l)*g*uSunC;if(s.x+s.y+s.z>0.){vec3 H=normalize(l+v);float hx=dot(H,tx)/h.ax,hy=dot(H,ty)/h.ay,hz=max(dot(H,h.n),.01);float D=exp(-(hx*hx+hy*hy)/(hz*hz))/(3.1416*h.ax*h.ay*hz*hz*hz*hz);float F=h.f0+(1.-h.f0)*pow(1.-max(dot(H,v),0.),5.);float G=min(1.,min(2.*hz*nv,2.*hz*nl)/max(dot(H,v),.01));
    L+=T*s*min(h.alb*(1.-h.tr)*nl*(1.-h.f0)+F*D*G*.25/nv,vec3(b==0?40.:4.));}}}
  float q=sqrt(-log(max(rnd(),1e-6))),f=6.2832*rnd();vec3 m=normalize(h.n+tx*h.ax*q*cos(f)+ty*h.ay*q*sin(f));float F=h.f0+(1.-h.f0)*pow(1.-max(dot(m,v),0.),5.);float ps=clamp(F*2.5,.1,.6);
  if(rnd()<ps){rd=reflect(rd,m);if(dot(rd,h.g)<=0.)break;T*=F/ps;ro=pe;sp=1.;continue;}
  T*=(1.-F)/(1.-ps);
  if(h.tr>0.&&rnd()<h.tr){T*=sqrt(h.alb);rd=normalize(rd+.05*(vec3(rnd(),rnd(),rnd())-.5));ro=p+rd*((h.deep+4e-4)/max(.2,dot(h.g,v)));if(ro.z<1e-4){ro.z=1e-4;}continue;}
  T*=h.alb;sp=0.;rd=cosd(h.n);if(dot(rd,h.g)<=0.)break;ro=pe;
  if(b>2){float k=max(T.x,max(T.y,T.z));if(rnd()>k)break;T/=k;}}
 return L;}
void main(){ivec2 px=ivec2(gl_FragCoord.xy);st=uint(px.x)*1973u+uint(px.y)*9277u+uint(uFrame)*26699u+uint(uSeed)*7919u+1u;rnd();rnd();
 vec3 w=normalize(uAt-uEye),u=normalize(cross(w,uUp)),v=cross(u,w);
 float a=rnd()+rnd()-1.,b=rnd()+rnd()-1.;vec2 s=((gl_FragCoord.xy+vec2(a,b)*.75)-uRes*.5)/uRes.y*uFov;vec3 d=normalize(w+u*s.x+v*s.y);
 float k=uFocus/dot(d,w),A=6.2832*rnd(),R=uLens*sqrt(rnd());vec3 off=(u*cos(A)+v*sin(A))*R;vec3 c=path(uEye+off,normalize(d*k-off));
 if(any(isnan(c))||any(isinf(c)))c=vec3(0);o=vec4(min(c,vec3(30)),1.)+(uFrame>0?texelFetch(uPrev,px,0):vec4(0));}`

/** The tracer for one kind of mockup. */
export const traceOf = ({ glsl, sides }: MockupKind) => `#version 300 es
${HEAD}uniform sampler2D ${sides.map(({ id }) => `s_${id}`).join()};
${glsl}${TAIL}`

/** The sum of the passes as a print: straight up to 0.7 with a soft shoulder above, so the sleeve keeps its colours, and a fine grain. */
export const DEVELOP = `#version 300 es
precision highp float;uniform sampler2D uT;uniform float uExp,uGrain;uniform int uSeed;out vec4 o;${NOISE}
void main(){vec4 t=texelFetch(uT,ivec2(gl_FragCoord.xy),0);vec3 c=t.rgb/t.a*uExp;
 // straight up to 0.7, a soft shoulder above, so the print keeps its colours
 c=mix(c,.7+.3*(1.-exp(-(c-.7)/.3)),step(.7,c));c=pow(max(c,0.),vec3(1./2.2));
 vec2 p=gl_FragCoord.xy;float g=h1(p+float(uSeed)*.37)+h1(p*1.7+3.+float(uSeed)*.37)-1.;float l=dot(c,vec3(.3,.6,.1));o=vec4(c+g*uGrain*(1.-.6*l),1);}`
