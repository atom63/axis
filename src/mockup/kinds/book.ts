import type { MockupKind, Setting, View } from '../kind'
import type { Light, Thing } from '../scene'
import { bookBack, SPINE, spine } from '../sidePages'

/* A book: cover, spine and back round a block of pages. Lengths are in half its height. */

/** How it is bound, by the shader's number. */
const BINDINGS = ['soft', 'hard', 'cloth'] as const
const FINISHES = ['matte', 'gloss'] as const

const GLSL = `
#define HX uD[0].x
#define TH uD[0].y
#define KIND int(uD[0].z)
#define ROUGH uD[0].w
const float BOARD=.016,INSET=.03,STRIP=${(SPINE.width / SPINE.height).toFixed(4)};
float bulge(){return TH*.42;}
// 0 cover, 1 back, 2 spine, 3 pages, 4 the edge of a board, 5 the band at the head, 6 inside a board
float bookT(vec3 O,vec3 D,out vec3 lp,out int f){int ax;float t;vec3 q;
 if(KIND==0){t=box(O,D,vec3(HX,1,TH),ax);lp=O+D*t;f=ax==2?(lp.z>0.?0:1):ax==0&&lp.x<0.?2:3;return t;}
 float b=bulge(),x0=-HX+b,best=1e9,mid=(x0+HX)*.5,w=(HX-x0)*.5;
 for(int s=-1;s<2;s+=2){vec3 c=vec3(mid,0,float(s)*(TH-BOARD*.5));t=box(O-c,D,vec3(w,1,BOARD*.5),ax);if(t<best){best=t;lp=O+D*t;f=ax==2?((lp.z-c.z)*float(s)>0.?(s>0?0:1):6):4;}}
 vec3 c=vec3(mid-INSET*.5,0,0);t=box(O-c,D,vec3(w-INSET*.5,1.-INSET,TH-BOARD),ax);if(t<best){best=t;lp=O+D*t;f=3;}
 // the spine is half a tube
 vec2 r=vec2(b,TH),o=(O.xz-vec2(x0,0))/r,d=D.xz/r;float A=dot(d,d),B=dot(o,d),C=dot(o,o)-1.,k=B*B-A*C;if(k>0.){t=(-B-sqrt(k))/A;if(t>0.&&t<best){q=O+D*t;if(q.x<x0&&abs(q.y)<1.){best=t;lp=q;f=2;}}}
 for(int e=0;e<2;e++){float y=e==0?1.:1.-INSET;t=(y*-sign(D.y)-O.y)/D.y;if(t>0.&&t<best){q=O+D*t;if(q.x<=x0){vec2 v=vec2(q.x-x0,q.z);float in0=length(v/r),in1=length(v/(r-BOARD*.8));if(in0<1.&&(e==1||in1>1.)){best=t;lp=q;f=e==0?4:5;}}}}
 return best;}
void find(vec3 ro,vec3 rd,inout Hit h){vec3 lp;int f;for(int i=0;i<uN;i++){float t=bookT(uR[i]*(ro-uP[i]),uR[i]*rd,lp,f);if(t<h.t){h.t=t;h.id=2+i;h.q=lp;h.face=f;}}}
vec3 spineAt(vec2 p,float lod){return lin(textureLod(s_spine,vec2(p.x/STRIP,p.y)*.5+.5,lod).rgb);}
// threads over and under each other
vec3 weave(vec2 p,inout vec3 n,vec3 u,vec3 v){vec2 k=p*230.;float over=mod(floor(k.x)+floor(k.y),2.);vec2 f=fract(k)-.5;float bump=over>.5?f.x:f.y;n+=(over>.5?u:v)*bump*.5;return vec3((.72+.3*(1.-4.*f.x*f.x*f.y*f.y))*(.86+.24*vn(vec2(over>.5?k.x:k.y,7.)*1.3)));}
void dress(inout Hit h,vec3 rd){int i=h.id-2;vec3 p=h.q,n,g;float lod=max(0.,log2(wide(h.t)*1000.)*.8);h.tan=vec3(0,1,0);h.ax=h.ay=ROUGH;float x0=KIND==0?-HX:-HX+bulge();
 if(h.face<2){float s=h.face==0?1.:-1.;n=g=vec3(0,0,s);vec2 uv=vec2(p.x/HX*s,p.y)*.5+.5;h.alb=lin(h.face==0?textureLod(s_front,uv,lod).rgb:textureLod(s_back,uv,lod).rgb);
  float a=p.x-x0;vec2 e=max(vec2(KIND==0?0.:p.x-HX+.008,abs(p.y)-.992),0.)/.008;n.xy+=vec2(e.x*e.x,sign(p.y)*e.y*e.y)*.7;
  if(KIND==0){n.x+=-.16*smoothstep(.006,0.,abs(a-.075))*sign(a-.075);n.x-=.5*smoothstep(.01,0.,a);} // where it is scored to open
  else{float c=.045,w=.03;float k=clamp((a-c)/w,-1.,1.);n.x+=-sin(k*3.1416)*.42;h.alb*=1.-.3*(1.-k*k)*(1.-k*k);} // the joint
  // all of it in cloth: the back is printed on that, and the whole cover lies on the front as a smaller sheet, let in a little
  if(KIND==2){float l=x0+.1,hw=(HX-l)*.5-.09,k=hw/HX;vec2 c=vec2((HX+l)*.5,0),d=p.xy-c,b=vec2(hw,k);vec2 m=abs(d)-b;float e=max(m.x,m.y);
   if(h.face==0&&e<0.)h.alb=lin(textureLod(s_front,d/b*.5+.5,lod).rgb);
   else{vec3 cloth=h.face==0?spineAt(vec2(0.,.985),5.):h.alb;h.alb=cloth*weave(p.xy,n,vec3(1,0,0),vec3(0,1,0))*(h.face==0?1.-.25*smoothstep(.012,0.,e):1.);h.ax=h.ay=.6;}
   if(h.face==0){float w=smoothstep(.007,0.,abs(e));n.xy-=(m.x>m.y?vec2(sign(d.x),0):vec2(0,sign(d.y)))*w*.5;}}
  n.xy+=.012*(vec2(vn(p.xy*1.7+3.),vn(p.xy*1.7+20.))-.5)+(ROUGH>.2?.008:.002)*(vec2(vn(p.xy*90.),vn(p.xy*90.+9.))-.5);}
 else if(h.face==2){float u=p.z;if(KIND==0){n=vec3(-1,0,0);float e=smoothstep(TH-.008,TH,abs(p.z));n.z+=sign(p.z)*e*.8;}
  else{vec2 r=vec2(bulge(),TH);n=normalize(vec3((p.x-x0)/(r.x*r.x),0,p.z/(r.y*r.y)));u=asin(clamp(p.z/TH,-1.,1.))/1.5708*TH*1.08;}
  g=n;h.alb=spineAt(vec2(u,p.y),lod);if(KIND==2){h.alb*=weave(vec2(u,p.y),n,vec3(0,0,1),vec3(0,1,0));h.ax=h.ay=.6;}}
 else if(h.face==3||h.face==6){vec3 a=abs(p);if(h.face==6)n=vec3(0,0,-sign(p.z));else{float top=KIND==0?1.:1.-INSET;n=abs(a.y-top)<1e-3?vec3(0,sign(p.y),0):vec3(1,0,0);}g=n;
  float s=n.y!=0.?p.x:p.y,l=vn(vec2(p.z*720.,s*1.5))*.6+vn(vec2(p.z*210.+5.,s*.7))*.4;h.alb=vec3(.8,.76,.67)*(.74+.34*l);if(h.face==6)h.alb=vec3(.8,.77,.7);n.z+=(l-.5)*.5;h.ax=h.ay=.6;
  if(KIND==0&&a.z>TH-.0065)h.alb=lin(textureLod(s_front,vec2(p.x/HX,p.y)*.49+.5,3.).rgb)*.4+.42;}
 else if(h.face==4){n=abs(abs(p.y)-1.)<1e-3?vec3(0,sign(p.y),0):vec3(sign(p.x-x0-.1),0,0);g=n;float s=p.z>0.?1.:-1.;vec2 uv=clamp(vec2(p.x/HX*s,p.y),-.985,.985)*.5+.5;h.alb=lin(s>0.?textureLod(s_front,uv,3.).rgb:textureLod(s_back,uv,3.).rgb);
  if(p.x<x0||KIND==2)h.alb=spineAt(vec2(0.,.985),5.);if(KIND==2)h.ax=h.ay=.6;float e=(abs(p.z)-TH+BOARD*.5)/(BOARD*.5);if(p.x>x0)n.z+=sign(p.z)*e*.6;}
 else{n=g=vec3(0,sign(p.y),0);float k=step(.5,fract(p.z*46.));float ring=length(vec2(p.x-x0,p.z)/vec2(bulge(),TH));h.alb=ring>.5?mix(vec3(.72,.1,.07),vec3(.82,.78,.68),k):vec3(.06);h.ax=h.ay=.6;}
 if(g.y!=0.)h.tan=vec3(1,0,0);
 h.g=g*uR[i];h.n=normalize(n)*uR[i];h.tan=h.tan*uR[i];}
vec3 pass(vec3 ro,vec3 rd){vec3 lp;int f;for(int i=0;i<uN;i++)if(bookT(uR[i]*(ro-uP[i]),uR[i]*rd,lp,f)<1e8)return vec3(0);return vec3(1);}
`

function arrange({ view, choices, amount: thick, shape: wide }: Setting) {
  const half: Thing['half'] = [wide, 1, thick]
  const standing = (x: number, y: number, turn: number, over = false): Thing => ({ shape: 0, pos: [x, y, 1.0005], turn, tilt: 90, over, half })
  const lying = (x: number, y: number, turn: number, over = false, z = 0): Thing => ({ shape: 0, pos: [x, y, thick * (2 * z + 1) + 0.0005 * (z + 1)], turn, over, half })
  const things: Record<string, () => Thing[]> = {
    stand: () => [standing(0, 0, 33)],
    lie: () => [lying(0, 0, 12)],
    // The one that shows its back has its spine on the other side.
    both: () => [standing(-wide * 0.98, 0, 20), standing(wide * 1.02, 0.35, -20, true)],
    stack: () => [91, 88, 93, 89].map((turn, z) => lying([0, 0.03, -0.02, 0.02][z], [0, 0.01, -0.01, 0.01][z], turn, false, z)),
    flat: () => [lying(-wide - 0.14, 0, 0), lying(wide + 0.14, 0, 0, true)],
  }
  return { things: things[view](), numbers: [wide, thick, BINDINGS.indexOf(choices.binding as 'soft'), choices.finish === 'gloss' ? 0.07 : 0.34] }
}

/** What stands is seen from the side the sun does not come from in a room with a table, so it comes from behind the eye. */
const before = (light: Light): Light => ({ ...light, az: light.az > 0 ? 150 : -172, box: [-1.3, -0.5, 0.45, 0.8] })

const VIEWS: Record<string, View> = {
  stand: { camera: { dist: 9, el: 15, az: 0, lens: 0.02 }, air: 0.2, amount: 0.11, light: before },
  lie: { camera: { dist: 8, el: 44, az: -26, lens: 0.025 }, air: 0.16, amount: 0.11 },
  both: { camera: { dist: 10, el: 13, az: 0, lens: 0.02 }, air: 0.14, amount: 0.11, light: before },
  stack: { camera: { dist: 8, el: 30, az: 14, lens: 0.03 }, air: 0.16, amount: 0.12 },
  flat: { camera: { dist: 16, el: 90, az: 0 }, air: 0.12, amount: 0.11 },
}

export const book: MockupKind = {
  id: 'book',
  sides: [{ id: 'front' }, { id: 'spine', size: SPINE, made: spine }, { id: 'back', made: bookBack }],
  choices: [
    { id: 'binding', values: BINDINGS, tiles: true },
    { id: 'finish', values: FINISHES },
  ],
  views: VIEWS,
  slider: { min: 0.05, max: 0.22, own: true },
  start: { choices: { binding: 'hard', finish: 'matte' }, view: 'stand', light: 'sun', ground: 'auto' },
  arrange,
  glsl: GLSL,
}
