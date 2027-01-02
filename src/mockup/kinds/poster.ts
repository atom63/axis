import type { MockupKind, Setting, View } from '../kind'
import type { Thing } from '../scene'

/* A poster on a wall: taped, clipped, framed, pasted or unfolded, alone or in a row. The wall is the ground, seen from before it. */

/** How it hangs, by the shader's number. */
const MOUNTS = ['tape', 'clip', 'frame', 'paste', 'fold'] as const
const WOODS = ['black', 'white', 'oak', 'steel'] as const

const GLSL = `
#define HALF uD[0].xy
#define MOUNT int(uD[0].z)
#define LIFT uD[0].w
#define WOOD int(uD[1].x)
const float BAR=.034,DEEP=.05,SUNK=.02;
// how far off the wall the sheet is
float high(vec2 p){vec2 q=p/HALF;float a=LIFT,b=smoothstep(.2,-1.,q.y),all=HALF.x+HALF.y;
 float c=max(0.,(abs(p.x)-p.y-all+.5)/.5),k=max(0.,(abs(p.x)+p.y-all+.45)/.45);c*=c*(p.x>0.?1.:.6);
 if(MOUNT==1)return .036+a*(.055*b*b+.1*c+.02*q.x*q.x*b);
 if(MOUNT==4){float f=1.-abs(fract(q.y+1.)*2.-1.);return .006+a*((.085*(1.-abs(q.x))+.065*f)*(1.-k)+.05*c);}
 return .005+a*(.05*b*b+.15*c+.02*smoothstep(.55,1.,q.y)*(1.-q.x*q.x)+.007*(1.+sin(p.x*2.6+p.y*1.4+1.))*(1.-min(1.,k*1.6)));}
float roof(){return MOUNT==1?.04+.18*LIFT:MOUNT==4?.01+.2*LIFT:.01+.24*LIFT;}
float sheetT(vec3 O,vec3 D,out vec3 lp,out int f){
 if(MOUNT==3){float t=(.0022-O.z)/D.z;lp=O+D*t;f=0;return t>0.&&D.z<0.&&all(lessThan(abs(lp.xy),HALF))?t:1e9;}
 float top=roof();vec3 b=vec3(HALF,top*.5),C=O-vec3(0,0,top*.5),m=1./D,k=abs(m)*b,lo=-m*C-k,hi=-m*C+k;float n=max(0.,max(lo.x,max(lo.y,lo.z))),e=min(hi.x,min(hi.y,hi.z));if(n>=e)return 1e9;
 // as many steps as the way over the sheet asks for: looked at straight on it is hardly any
 int N=int(clamp(ceil(length(D.xy)*(e-n)/.07),1.,26.));float s=(e-n)/float(N),t0=n,z0=O.z+D.z*n-high(O.xy+D.xy*n);
 for(int i=1;i<=N;i++){float t=n+s*float(i);vec3 p=O+D*t;float z=p.z-high(p.xy);if((z<0.)!=(z0<0.)){float a=t0,c=t,za=z0,zc=z,h=t;for(int j=0;j<4;j++){h=a+(c-a)*za/(za-zc);vec3 w=O+D*h;float y=w.z-high(w.xy);if(abs(y)<1e-5)break;if((y<0.)==(z0<0.)){a=h;za=y;zc*=.5;}else{c=h;zc=y;za*=.5;}}
   lp=O+D*h;f=z0<0.?1:0;return h;}t0=t;z0=z;}
 return 1e9;}
// a strip of masking tape over each upper corner, torn at its ends
float tapeT(vec3 O,vec3 D,out vec3 lp){float t=(.0105-O.z)/D.z;if(t<=0.)return 1e9;vec2 p=O.xy+D.xy*t;float s=sign(p.x);vec2 d=p-HALF*vec2(s,1.)+vec2(s,1.)*.012;d.x*=s;
 vec2 q=vec2(d.x-d.y,d.x+d.y)*.7071;q=mat2(.995,.08*s,-.08*s,.995)*q;lp=vec3(q,s);return abs(q.y)<.036&&abs(q.x)<.13+.007*vn(vec2(q.y*190.,s*9.))?t:1e9;}
// a bulldog clip on a nail
float clip(vec3 p){vec3 b=p-vec3(0,-.004,0);float w=.021+.012*smoothstep(.0,.05,b.y)-.01*smoothstep(-.01,-.045,b.y);vec3 d=abs(b)-vec3(.078,.046,w);float body=(length(max(d,0.))+min(max(d.x,max(d.y,d.z)),0.))*.75-.003;
 vec2 l=vec2(abs(p.x),abs(p.y-.085))-vec2(.03-.012*clamp((p.y-.04)/.09,0.,1.),.052);float loop=length(vec2(length(max(l,0.))+min(max(l.x,l.y),0.)-.006,p.z+.004))-.0042;
 float nail=max(length(p.xy-vec2(0,.128))-.009,abs(p.z)-.034);return min(body,min(loop,nail));}
float clipsT(vec3 O,vec3 D,out vec3 lp){float best=1e9;for(int s=-1;s<2;s+=2){vec3 c=vec3(float(s)*HALF.x*.64,HALF.y-.012,.036),P=O-c,C=P-vec3(0,.045,0);vec3 b=vec3(.09,.11,.04),m=1./D,k=abs(m)*b,lo=-m*C-k,hi=-m*C+k;float t=max(0.,max(lo.x,max(lo.y,lo.z))),e=min(hi.x,min(hi.y,hi.z));
  for(int i=0;i<48&&t<e;i++){float d=clip(P+D*t);if(d<2e-4){if(t<best){best=t;lp=vec3(P+D*t);}break;}t+=d;}}
 return best;}
// four mitred bars round the print
float frameT(vec3 O,vec3 D,out vec3 lp,out int f){vec2 outer=HALF+BAR;int ax;float t=box(O-vec3(0,0,DEEP*.5),D,vec3(outer,DEEP*.5),ax);if(t>1e8)return t;lp=O+D*t;if(ax!=2||D.z>0.||any(greaterThan(abs(lp.xy),HALF))){f=10+ax;return t;}
 float back=(SUNK-O.z)/D.z;vec2 m=(HALF*sign(D.xy)-O.xy)/D.xy;float side=min(m.x,m.y);if(back<side){lp=O+D*back;f=2;return back;}lp=O+D*side;f=m.x<m.y?20:21;return side;}
float thing(int i,vec3 ro,vec3 rd,out vec3 lp,out int f){vec3 O=uR[i]*(ro-uP[i]),D=uR[i]*rd,q;if(MOUNT==2)return frameT(O,D,lp,f);float t=sheetT(O,D,lp,f),n;
 if(MOUNT==0||MOUNT==4){n=tapeT(O,D,q);if(n<t){t=n;lp=q;f=3;}}
 if(MOUNT==1){n=clipsT(O,D,q);if(n<t){t=n;lp=q;f=4;}}return t;}
void find(vec3 ro,vec3 rd,inout Hit h){vec3 lp;int f;for(int i=0;i<uN;i++){float t=thing(i,ro,rd,lp,f);if(t<h.t){h.t=t;h.id=2+i;h.q=lp;h.face=f;}}}
vec3 print(float which,vec2 p,float t){vec2 uv=p/HALF*.5+.5;float lod=max(0.,log2(wide(t)*1000./HALF.y)*.8);return lin(which<.5?textureLod(s_front,uv,lod).rgb:which<1.5?textureLod(s_second,uv,lod).rgb:textureLod(s_third,uv,lod).rgb);}
vec3 wood(vec2 p,out float rough){rough=.3;if(WOOD==0)return vec3(.014);if(WOOD==1){rough=.35;return vec3(.78,.77,.74);}if(WOOD==3){rough=.16;return vec3(.5,.5,.51)*(.9+.2*vn(vec2(p.x*3.,p.y*900.)));}
 float g=fbm(vec2(p.x*2.2,p.y*46.)),l=vn(vec2(p.x*14.,p.y*520.));rough=.42;return mix(vec3(.5,.3,.145),vec3(.7,.48,.27),g)*(.84+.22*l);}
void dress(inout Hit h,vec3 rd){int i=h.id-2;vec3 p=h.q,n,g;h.tan=vec3(1,0,0);h.ax=h.ay=.3;
 if(h.face<2){float e=.003;n=g=MOUNT==3?vec3(0,0,1):normalize(vec3(high(p.xy-vec2(e,0))-high(p.xy+vec2(e,0)),high(p.xy-vec2(0,e))-high(p.xy+vec2(0,e)),2.*e));
  n.xy+=.012*(vec2(vn(p.xy*120.),vn(p.xy*120.+9.))-.5);
  if(h.face==1){h.alb=vec3(.76,.75,.72);n=-n;g=-g;}
  else{h.alb=print(uK[i].y,p.xy,h.t);
   if(MOUNT==3){vec2 s=p.xy+uK[i].y*5.;vec2 e=vec2(.003,0);
#define CREASE(a) max(smoothstep(.05,0.,abs(vn(vec2((a).x*4.+1.6*vn((a)*2.1),(a).y*1.1))-.5))*vn((a)*2.7+4.),.7*smoothstep(.04,0.,abs(vn((a).yx*vec2(3.1,1.4)+9.)-.5))*smoothstep(.4,.8,vn((a)*3.3)))
    float w=CREASE(s);n.xy+=vec2(w-CREASE(s+e.xy),w-CREASE(s+e.yx))*1.3+.6*(vec2(fbm(s*26.),fbm(s*26.+7.))-.48)*.34;h.alb*=.95+.08*fbm(s*9.);vec2 edge=HALF-abs(p.xy);h.alb=mix(h.alb,vec3(.7,.68,.64),.6*smoothstep(.01*vn(s*40.),0.,min(edge.x,edge.y)-.002));h.ax=h.ay=.42;}
   if(MOUNT==4){vec2 q=p.xy/HALF;float y=min(abs(q.y),abs(abs(q.y)-.5))*HALF.y,d=min(abs(p.x),y);h.alb=mix(h.alb,vec3(.74,.73,.7),.8*smoothstep(.006,.001,d)*(.35+.65*vn(p.xy*60.)));h.alb*=1.-.1*smoothstep(.03,.0,d);}}}
 else if(h.face==2){n=g=vec3(0,0,1);h.alb=print(uK[i].y,p.xy,h.t);h.ax=h.ay=.012;n.xy+=.0016*(vec2(vn(p.xy*2.3),vn(p.xy*2.3+4.))-.5);}
 else if(h.face==3){n=g=vec3(0,0,1);float c=vn(vec2(p.x*260.,p.y*30.));h.alb=vec3(.74,.62,.4)*(.92+.12*c);h.tr=.3;h.deep=.0006;h.ax=h.ay=.42;n.xy+=.16*(vec2(c,vn(p.xy*70.))-.5);n.xy+=vec2(0,sign(p.y))*.5*smoothstep(.033,.036,abs(p.y));if(rd.z>0.){n=-n;g=-g;}}
 else if(h.face==4){vec2 e=vec2(.0006,0);n=g=normalize(vec3(clip(p+e.xyy)-clip(p-e.xyy),clip(p+e.yxy)-clip(p-e.yxy),clip(p+e.yyx)-clip(p-e.yyx)));bool wire=p.y>.046;h.alb=wire?vec3(.45):vec3(.012);h.f0=wire?.55:.06;h.ax=h.ay=wire?.16:.2;}
 else{vec2 o=abs(p.xy)-HALF;bool up=o.y>o.x;vec2 run=up?p.xy:p.yx;
  if(h.face==12)n=vec3(0,0,sign(-rd.z));else if(h.face==10)n=vec3(sign(p.x),0,0);else if(h.face==11)n=vec3(0,sign(p.y),0);else if(h.face==20)n=vec3(-sign(p.x),0,0);else n=vec3(0,-sign(p.y),0);
  if(h.face==10||h.face==20)h.tan=vec3(0,1,0);if(h.face==11||h.face==21)run=p.xz;if(h.face==10||h.face==20)run=p.yz;g=n;float r;h.alb=wood(run+vec2(up?3.:0.,0.),r);h.ax=h.ay=r;if(WOOD==3)h.f0=.4;
  if(h.face==12){float m=abs(o.x-o.y);if(min(o.x,o.y)>-.001)h.alb*=mix(.35,1.,smoothstep(.0,.0016,m));vec2 s=sign(p.xy);float a=up?o.y:o.x;vec2 side=up?vec2(0,s.y):vec2(s.x,0);n.xy+=side*(smoothstep(BAR-.005,BAR,a)-smoothstep(.005,0.,a))*.7;}}
 if(abs(n.x)>.7)h.tan=vec3(0,1,0);
 h.g=g*uR[i];h.n=normalize(n)*uR[i];h.tan=h.tan*uR[i];}
vec3 pass(vec3 ro,vec3 rd){vec3 T=vec3(1),lp;int f;for(int i=0;i<uN;i++)if(thing(i,ro,rd,lp,f)<1e8){if(f!=3)return vec3(0);vec3 O=uR[i]*(ro-uP[i]),D=uR[i]*rd;if(sheetT(O,D,lp,f)<1e8)return vec3(0);T*=.45;}return T;}
`

/** Half the sheet, all shapes of the same area. */
const half = (shape: number): [number, number] => [0.92 * Math.sqrt(shape), 0.92 / Math.sqrt(shape)]
const ROOM = 0.62
/** How far a frame that leans stands off at its foot, degrees. */
const LEAN = 6

function arrange({ view, choices, amount, shape }: Setting) {
  const [w, h] = half(shape)
  const framed = choices.mount === 'frame'
  const bar = framed ? 0.034 : 0
  const one = (x: number, print: number): Thing => ({ shape: 0, numbers: [print], pos: [x, 0, 0], turn: 0, half: [w + bar, h + bar, 0.05] })
  const step = 2 * (w + bar) + (choices.mount === 'paste' ? 0.012 : 0.24)
  let things = view === 'row' ? [one(-step, 0), one(0, 1), one(step, 2)] : [one(0, 0)]
  const floor = view === 'room' ? -h - bar - (framed ? 0 : ROOM) : undefined
  // A frame stands on the floor and leans on the wall.
  if (view === 'room' && framed) {
    const a = (LEAN * Math.PI) / 180
    const tall = h + bar
    things = [{ ...things[0], tilt: -LEAN, pos: [0, -tall + tall * Math.cos(a), tall * Math.sin(a) + 0.002] }]
  }
  return {
    things,
    numbers: [w, h, MOUNTS.indexOf(choices.mount as 'tape'), amount, WOODS.indexOf(choices.wood as 'oak')],
    wall: choices.mount === 'paste' ? (2 as const) : (1 as const),
    ...(floor === undefined ? {} : { floor }),
  }
}

const VIEWS: Record<string, View> = {
  front: { camera: { dist: 9, el: 0, az: 0, wall: true }, air: 0.16, amount: 0.5 },
  side: { camera: { dist: 7, el: -5, az: -36, wall: true, lens: 0.012 }, air: 0.1, amount: 0.7 },
  row: { camera: { dist: 11, el: 0, az: 0, wall: true }, air: 0.08, amount: 0.5 },
  room: { camera: { dist: 9, el: 6, az: 20, wall: true, low: 0 }, air: 0.42, amount: 0.5 },
  detail: { camera: { at: (shape) => [half(shape)[0] * 0.62, half(shape)[1] * 0.68, 0], dist: 4, el: 10, az: 34, wall: true, lens: 0.03 }, frame: { fov: 0.24, width: 0.6 }, amount: 0.6 },
}

export const poster: MockupKind = {
  id: 'poster',
  sides: [{ id: 'front' }, { id: 'second', made: (cover) => cover }, { id: 'third', made: (cover) => cover }],
  choices: [
    { id: 'mount', values: MOUNTS, tiles: true },
    { id: 'wood', values: WOODS, when: ({ mount }) => mount === 'frame' },
  ],
  views: VIEWS,
  slider: { min: 0, max: 1, when: ({ mount }) => mount !== 'frame' && mount !== 'paste' },
  start: { choices: { mount: 'tape', wood: 'black' }, view: 'side', light: 'window', ground: 'auto' },
  arrange,
  glsl: GLSL,
}
