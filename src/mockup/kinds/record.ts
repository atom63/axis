import { RATIO_SIZES } from '../../tools/ratios'
import type { Choices, MockupKind, View } from '../kind'
import type { Light, Thing } from '../scene'
import { NOISE } from '../shader'
import { label, sleeveBack } from '../sidePages'

/* A vinyl record: the sleeve, the disc pulled out of it, and its two labels. Lengths are in half the side of a sleeve. */

/** What the vinyl is pressed from, by the shader's number. */
const PRESSINGS = ['black', 'solid', 'clear', 'burst', 'splatter', 'smoke'] as const

/** What the vinyl is pressed from: rgb is its colour, linear, and alpha how much light goes through. */
const PRESS = `#version 300 es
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

const GLSL = `
const float HZ=.0125,DR=.952,DH=.0055,LR=.317,HOLE=.0235;
float discT(int i,vec3 ro,vec3 rd,out vec3 lp,out int side){vec3 O=uR[i]*(ro-uP[i]),D=uR[i]*rd;float best=1e9;
 for(int s=-1;s<2;s+=2){float t=(float(s)*DH-O.z)/D.z;if(t>0.&&t<best&&D.z*float(s)<0.){vec3 q=O+D*t;float r=length(q.xy);if(r<DR&&r>HOLE){best=t;lp=q;side=s;}}}
 float A=dot(D.xy,D.xy),B=dot(O.xy,D.xy),C=dot(O.xy,O.xy)-DR*DR,d=B*B-A*C;if(d>0.){float t=(-B-sqrt(d))/A;if(t>0.&&t<best){vec3 q=O+D*t;if(abs(q.z)<DH){best=t;lp=q;side=0;}}}
 return best;}
float tracks(float r,out float a){ // how rough the grooves are at this radius, smooth in the gaps
 float u=(r-LR)/(DR-LR);a=.05;if(u<.13||u>.975)return 0.;float g=0.;for(int i=1;i<5;i++){float c=.13+.845*float(i)/5.+.02*sin(float(i)*4.);g=max(g,smoothstep(.0045,.002,abs(u-c)));}
 float l=vn(vec2(r*90.,1.))*.5+vn(vec2(r*420.,4.))*.5;a=mix(mix(.3,.62,l),.035,g);return 1.-g;}
void find(vec3 ro,vec3 rd,inout Hit h){for(int i=0;i<uN;i++){vec3 lp;int f;float t;
 if(uK[i].x<.5){vec3 O=uR[i]*(ro-uP[i]),D=uR[i]*rd;t=box(O,D,vec3(1,1,HZ),f);lp=O+D*t;}else t=discT(i,ro,rd,lp,f);
 if(t<h.t){h.t=t;h.id=2+i;h.q=lp;h.face=f;}}}
void dress(inout Hit h,vec3 rd){
 float lod=log2(max(1.,wide(h.t)*1024.))*.8;vec3 bp=h.q;int i=h.id-2;
 if(uK[i].x<.5){int bax=h.face;vec3 n=vec3(0);if(bax==0)n.x=sign(bp.x);else if(bax==1)n.y=sign(bp.y);else n.z=sign(bp.z);vec3 g=n;
  vec2 uv=vec2(bp.z>0.?bp.x:-bp.x,bp.y)*.5+.5;h.tan=vec3(1,0,0);
  if(bax==2){h.alb=lin(bp.z>0.?textureLod(s_front,uv,lod).rgb:textureLod(s_back,uv,lod).rgb);
   vec2 e=max(abs(bp.xy)-(1.-.011),0.)/.011;n.xy+=sign(bp.xy)*e*e*.8; // folded board: the edge rounds off
   // the board lies over a disc and is never quite flat
   n.xy+=.022*(vec2(vn(bp.xy*2.1+5.),vn(bp.xy*2.1+25.))-.5)*2.+.01*(vec2(vn(bp.xy*60.),vn(bp.xy*60.+9.))-.5);}
  else{h.tan=vec3(0,0,1);vec2 q=clamp(bp.xy,-.985,.985);h.alb=lin(textureLod(s_front,q*.5+.5,4.).rgb);
   if(bax==0&&bp.x>0.){float z=abs(bp.z);h.alb=z<HZ*.62?vec3(.01):vec3(.72,.68,.6);}
   else if(bax==1){float z=abs(bp.z);h.alb*=z<.0012?.35:1.;}}
  h.g=g*uR[i];h.n=normalize(n)*uR[i];h.tan=h.tan*uR[i];h.ax=h.ay=.2;return;}
 int bsd=h.face;float r=length(bp.xy);vec3 R=vec3(bp.xy/r,0),n=bsd==0?R:vec3(0,0,float(bsd)),g=n;vec2 q=vec2(bsd<0?-bp.x:bp.x,bp.y);
 if(bsd!=0&&r<LR){h.alb=lin(bsd>0?textureLod(s_a,q/LR*.5+.5,max(0.,lod-2.)).rgb:textureLod(s_b,q/LR*.5+.5,max(0.,lod-2.)).rgb);h.ax=h.ay=.34;h.f0=.03;
  n.xy+=R.xy*(smoothstep(.008,0.,abs(r-.118))*.16*sign(.118-r)+smoothstep(.012,0.,LR-r)*.5);h.tan=vec3(1,0,0);}
 else{vec4 v=textureLod(uPlate,(bsd==0?q*.99:q)/DR*.5+.5,max(0.,lod-1.));h.alb=v.rgb;h.tr=v.a;h.deep=2.*DH;h.f0=.05;float a;float m=tracks(r,a);h.tan=R;h.ax=a;h.ay=mix(.03,.045,m);
  if(bsd==0){h.ax=h.ay=.06;h.tan=vec3(0,0,1);}
  else{float e=smoothstep(DR-.014,DR,r);n.xy+=R.xy*(e*e*.9-.14*smoothstep(.0,.012,DR-.016-r)*smoothstep(.02,.012,DR-.016-r));
   n.xy+=R.xy*(vn(vec2(r*700.,2.))-.5)*.05*m+.004*(vec2(vn(bp.xy*3.),vn(bp.xy*3.+8.))-.5);}}
 h.g=g*uR[i];h.n=normalize(n)*uR[i];h.tan=h.tan*uR[i];return;}
// coloured where it goes through the vinyl
vec3 pass(vec3 ro,vec3 rd){vec3 T=vec3(1),lp;int k;for(int i=0;i<uN;i++){
 if(uK[i].x<.5){if(box(uR[i]*(ro-uP[i]),uR[i]*rd,vec3(1,1,HZ),k)<1e8)return vec3(0);}
 else if(discT(i,ro,rd,lp,k)<1e8){float r=length(lp.xy);if(r<LR)return vec3(0);vec4 v=textureLod(uPlate,vec2(k<0?-lp.x:lp.x,lp.y)/DR*.5+.5,2.);T*=v.a*sqrt(v.rgb);}}
 return T;}
`

/** Half the thickness of a sleeve, and a hair. */
const REST = 0.0127
const ON_TOP = 0.0383

/** A sleeve with its disc pulled out to its side by `out`; `over` shows the back of both. */
function record(x: number, y: number, turn: number, out: number, over: boolean, spin: number, z = REST): Thing[] {
  const way = over ? -out : out
  const a = (turn * Math.PI) / 180
  return [{ shape: 0, pos: [x, y, z], turn, over }, { shape: 1, pos: [x + Math.cos(a) * way, y + Math.sin(a) * way, z], turn: turn + spin, over }]
}

function records(view: string, out: number, spin: number): Thing[] {
  // The back turns the other way, as the disc is one.
  if (view === 'angle') return record(-0.62, 0, 8, out, false, -20 + spin)
  if (view === 'label') return record(-0.9, 0.1, 0, out, false, spin)
  if (view === 'both') return [...record(-0.5, 0.78, -9, out * 1.12, false, -8 + spin, ON_TOP), ...record(0.62, -0.86, -9, out, true, 20 - spin)]
  return [...record(-0.62, 1.12, 0, out, false, -14 + spin), ...record(0.62, -1.12, 0, out, true, 12 - spin)]
}

/** So low, the panel would stand mirrored in the whole disc. */
const aside = (light: Light): Light => ({ ...light, box: [1.9, 0.5, 0.35, 0.9], panel: light.panel.map((part) => part * 1.3) as Light['panel'] })

const VIEWS: Record<string, View> = {
  angle: { camera: { at: [-0.12, 0.03, 0], dist: 9, el: 56, az: -14, lens: 0.02 }, frame: { fov: 0.525, width: 0.8 }, amount: 1.28 },
  both: { camera: { at: [0.05, -0.02, 0], dist: 12, el: 66, az: 10, lens: 0.015 }, frame: { fov: 0.44, width: 0.8 }, amount: 1 },
  label: { camera: { at: [0.42, -0.06, 0], dist: 4.2, el: 27, az: 24, lens: 0.035 }, frame: { fov: 0.26, width: 0.56 }, amount: 1.22, light: aside },
  flat: { camera: { dist: 16, el: 90, az: 0 }, frame: { fov: 0.335, width: 0.8 }, amount: 0.94 },
}

const SLEEVE = RATIO_SIZES['1:1']
const LABEL = { width: 1024, height: 1024 }

export const record33: MockupKind = {
  id: 'record',
  sides: [
    { id: 'front', size: SLEEVE },
    { id: 'back', size: SLEEVE, made: sleeveBack },
    { id: 'a', size: LABEL, round: true, made: (cover, name) => label(cover, name, 'a') },
    { id: 'b', size: LABEL, round: true, made: (cover, name) => label(cover, name, 'b') },
  ],
  choices: [{ id: 'pressing', values: PRESSINGS, tiles: true }],
  views: VIEWS,
  slider: { min: 0, max: 1.9 },
  spins: true,
  colored: ({ pressing }: Choices) => pressing !== 'black',
  cut: 1,
  start: { choices: { pressing: 'clear' }, view: 'angle', light: 'window', ground: 'auto' },
  arrange: ({ view, amount, spin }) => ({ things: records(view, amount, spin) }),
  glsl: GLSL,
  plate: { glsl: PRESS, size: 1536, choice: 'pressing' },
}
