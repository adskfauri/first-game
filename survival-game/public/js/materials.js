// 재질: 시작할 때 GPU로 한 번 구워 두는 타일 텍스처(색·높이 / 법선·거칠기·때)와 동네 전체의 땅 지도.
// 실행 중에는 텍스처만 읽으므로 화면마다 무늬를 계산하는 것보다 가볍고 멀리서도 지글거리지 않는다.
import { rng, clamp } from './util.js';
import { W, H, WALL, WINDOW, DOOR, FENCE, ROADS, ROAD_W } from './world.js';

export const LAYERS = 14; // 0 도장면 1 아스팔트 2 풀밭 3 콘크리트 4 벽돌 5 미장 6 널판 7 타일 8 지붕널 9 철판 10 천 11 벽지 12 비늘판 13 나무껍질

export const FS_BAKE = `#version 300 es
precision highp float;precision highp int;
in vec2 uv; layout(location=0) out vec4 o; layout(location=1) out vec4 o2; uniform int uLayer;
uvec2 pcg(uvec2 v){ v=v*1664525u+1013904223u; v.x+=v.y*1664525u; v.y+=v.x*1664525u; v^=v>>16u; v.x+=v.y*1664525u; v.y+=v.x*1664525u; v^=v>>16u; return v; }
vec2 h2(vec2 p,vec2 per){ return vec2(pcg(uvec2(ivec2(mod(p,per)))+uvec2(uLayer*131+7)))/4294967295.; }
float vn(vec2 p,vec2 per){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i,per).x,h2(i+vec2(1,0),per).x,f.x),mix(h2(i+vec2(0,1),per).x,h2(i+vec2(1,1),per).x,f.x),f.y); }
float fb(vec2 u,vec2 f,int n){ float s=0.,a=.5,t=0.; for(int i=0;i<n;i++){ s+=a*vn(u*f,f); t+=a; a*=.55; f*=2.; } return s/t; }
float fb(vec2 u,float f,int n){ return fb(u,vec2(f),n); }
// 보로노이: x=중심까지, y=경계까지, z=칸 번호
vec3 vo(vec2 p,vec2 per){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.,id=0.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),q=h2(i+g,per); float d=length(g+q-f); if(d<a){ b=a; a=d; id=h2(i+g+17.,per).x; } else if(d<b) b=d; } return vec3(a,b-a,id); }
// 흩뿌린 선분: 풀잎·긁힘·낙엽. x=덮음, y=번호, z=길이 방향 위치
vec3 st(vec2 p,vec2 per,float len,float wid,float dens){ vec2 i=floor(p),f=fract(p); vec3 r=vec3(0); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),q=h2(i+g,per),k=h2(i+g+31.,per); if(k.y>dens) continue; float a=k.x*6.2832; vec2 d=vec2(cos(a),sin(a)),v=f-g-q; float t=clamp(dot(v,d),-len,len),w=wid*(1.-.7*abs(t)/len); float c=smoothstep(w,w*.35,length(v-d*t)); if(c>r.x) r=vec3(c,fract(k.y*57.+k.x*13.),t/len*.5+.5); } return r; }
float rough, extra;
vec4 mat(vec2 u){
  rough=.8; extra=0.; vec3 c=vec3(1); float h=.5, big=fb(u,3.,5), mid=fb(u+.37,11.,4), fine=fb(u+.71,64.,3); int L=uLayer;
  if(L==0){ vec3 s=st(u*14.,vec2(14),.45,.018,.35); c*=.82+big*.24+fine*.14; c*=1.-s.x*.22; c*=1.-.35*smoothstep(.58,.8,mid); h=.5+fine*.12-s.x*.15; rough=.55+mid*.3; }
  else if(L==1){ vec3 v=vo(u*90.,vec2(90)),w=vo(u*170.+3.,vec2(170)); float peb=1.-smoothstep(.1,.62,v.x), p2=1.-smoothstep(.1,.6,w.x); c*=.62+.3*peb*(.4+v.z)+.22*p2*w.z+big*.35; c*=mix(vec3(1),vec3(1.1,1.02,.92),v.z*.6);
    float tar=smoothstep(.56,.64,fb(u+.13,2.,5)); c*=1.-tar*.3; h=.45+peb*.12+p2*.07-tar*.04; rough=.86-tar*.2;
    vec2 q=u+(vec2(fb(u,9.,3),fb(u+.5,9.,3))-.5)*.09; vec3 k=vo(q*5.,vec2(5)),k2=vo(q*13.+1.,vec2(13)); float al=smoothstep(.6,.7,fb(u+.61,3.,4)); float cr=max(smoothstep(.02,.004,k.y)*smoothstep(.55,.66,fb(u+.33,4.,3)),smoothstep(.05,.01,k2.y)*al*.85); c*=1.-cr*.6; h-=cr*.3; }
  else if(L==2){ float so=smoothstep(.52,.7,fb(u+.2,3.,5)+(fine-.5)*.3); vec3 v=vo(u*70.,vec2(70)); vec3 soil=vec3(.78,.62,.45)*(.55+.5*fine+.25*v.z); vec3 g=mix(vec3(.42,.52,.26),vec3(.56,.52,.3),smoothstep(.35,.75,mid))*(.45+.5*fine); c=mix(g,soil,so); h=.3+fine*.18+(1.-v.x)*.1;
    for(int i=0;i<4;i++){ float f=i==0?26.:i==1?37.:i==2?49.:63.; vec3 s=st(u*f+float(i)*3.3,vec2(f),.8,.085,mix(.95,.4,so)); vec3 bl=mix(vec3(.5,.66,.3),vec3(1.05,.95,.56),step(.55,s.y)*s.y)*(.5+.65*s.z); c=mix(c,bl,s.x*.88); h=mix(h,.42+.07*float(i)+.14*s.z,s.x); }
    vec3 lf=st(u*17.+9.,vec2(17),.12,.13,.3); c=mix(c,mix(vec3(.75,.38,.16),vec3(.5,.3,.17),lf.y)*(.8+.4*lf.z),lf.x); h=mix(h,.95,lf.x); rough=.95; }
  else if(L==3){ vec3 v=vo(u*120.,vec2(120)); c*=.78+big*.3+fine*.18+(v.z-.5)*.1; float pit=smoothstep(.2,.08,vo(u*46.+5.,vec2(46)).x)*step(.78,mid+fine*.3); float stn=smoothstep(.5,.75,fb(u+.45,4.,5)); c*=1.-stn*.34; c*=1.-pit*.25; h=.6+fine*.1-pit*.12; vec2 q=u+(vec2(fb(u,8.,3),fb(u+.5,8.,3))-.5)*.12; vec3 k=vo(q*3.,vec2(3)); float cr=smoothstep(.022,.004,k.y)*step(.42,k.z); c*=1.-cr*.65; h-=cr*.35;
    vec2 j=abs(fract(u*2.+.5)-.5)/2.; float jd=min(j.x,j.y)+(fine-.5)*.004; float jt=smoothstep(.007,.003,jd); c*=1.-jt*.5; h-=jt*.3; c*=1.-.2*smoothstep(.05,.0,jd); rough=.82+stn*.1; }
  else if(L==4){ vec2 n=vec2(8.,24.); vec2 b=u*n; float row=floor(b.y); b.x+=.5*mod(row,2.); vec2 id=floor(b),f=fract(b); vec2 r=h2(id,n); vec2 w=(vec2(fine,mid)-.5)*vec2(.05,.14); vec2 e=min(f+w,1.-f-w); float m=min(smoothstep(.02,.055,e.x),smoothstep(.06,.17,e.y)); float chip=smoothstep(.66,.72,fb(u+r.x,34.,3)); m*=1.-chip*.8;
    vec3 br=mix(vec3(1.05,.82,.7),vec3(.62,.6,.62),r.x*r.x)*(.62+.55*r.y)*(.72+fine*.5); br=mix(br,vec3(.35,.31,.3),step(.93,r.x)*.7); vec3 mo=vec3(1.15,1.2,1.2)*(.5+.4*fine+.2*big); c=mix(mo,br,m); c*=1.-.35*smoothstep(.52,.75,big); c+=.25*smoothstep(.66,.8,fb(u+.8,5.,4)); h=mix(.18+fine*.1,.7+r.y*.16+fine*.14,m); rough=.9; }
  else if(L==5||L==11){ bool wp=L==11; c*=.84+big*.24+fine*.12; h=.62+fine*(wp?.05:.2)+mid*.06; if(wp){ float s=abs(fract(u.x*12.)-.5); c*=1.-.07*smoothstep(.2,.28,s); c*=1.-.1*smoothstep(.03,.012,abs(s-.36)); vec2 q=u*12.; q.y+=.5*mod(floor(q.x),2.); q=fract(q)-.5; float mt=smoothstep(.2,.17,abs(length(q*vec2(1.6,1.))-.12)+.12)+smoothstep(.07,.04,length(q)); c*=1.-.09*clamp(mt,0.,1.); }
    float drip=fb(u*vec2(1.,1.)+.3,vec2(24.,2.),4); c*=1.-.32*smoothstep(.52,.78,drip); float mold=smoothstep(.6,.78,fb(u+.17,4.,6)); c*=mix(vec3(1),vec3(.55,.56,.47),mold*.8);
    float p=fb(u+.63,wp?3.:4.,6); float pe=smoothstep(.63,.645,p); vec3 un=wp?vec3(1.12,1.06,.98)*(.62+.35*fine):vec3(.72,.62,.55)*(.55+.5*fine); c=mix(c,un,pe); h-=pe*.3; h+=.18*smoothstep(.612,.63,p)*(1.-pe); vec2 q=u+(vec2(fb(u,7.,4),fb(u+.5,7.,4))-.5)*.16; vec3 k=vo(q*4.,vec2(4)); float cr=smoothstep(.02,.004,k.y)*step(.55,k.z); c*=1.-cr*.6; h-=cr*.3; rough=wp?.78:.92; }
  else if(L==6){ float rows=12.; float y=u.y*rows,row=floor(y),fy=fract(y); vec2 r=h2(vec2(row,3.),vec2(rows,9.)); float x=u.x*2.+r.x,col=floor(x),fx=fract(x); vec2 k=h2(vec2(row,mod(col,2.)+20.),vec2(rows,64.)); vec2 g=vec2(u.x+k.x,u.y); float gr=fb(vec2(g.x,u.y+k.y),vec2(5.,150.),3),g2=vn(vec2(g.x*14.,u.y*420.),vec2(14.,420.)); float ring=fract(vn(vec2(g.x*4.,u.y*36.),vec2(4.,36.))*5.+gr); c*=(.52+.62*k.y)*(.62+.6*gr)*(.88+.22*g2)*(.84+.16*smoothstep(0.,.35,ring)); c*=mix(vec3(1),vec3(1.12,.98,.82),k.x*.7);
    vec2 kn=fract(vec2(fx*2.,fy))-vec2(.3+k.y*.4,.5); float kt=smoothstep(.16,.03,length(kn*vec2(1.6,1.)))*step(.72,k.x); c*=1.-.55*kt; float gap=max(smoothstep(.055,.018,min(fy,1.-fy)),smoothstep(.007,.003,min(fx,1.-fx))); vec2 nl=vec2(min(fx,1.-fx)-.018,abs(fy-.5)-.27); float na=smoothstep(.012,.007,length(nl*vec2(1.,.17))); c*=1.-gap*.82; c*=1.-na*.6; vec3 s=st(u*9.,vec2(9),.5,.014,.4); c*=1.+s.x*.28; float wear=smoothstep(.5,.72,big); c*=1.-.24*wear; h=.6+gr*.16+(k.x-.5)*.1-gap*.5-na*.2-s.x*.08; rough=.5+wear*.32+gr*.12; }
  else if(L==7){ vec2 b=u*4.,id=floor(b),f=fract(b); vec2 r=h2(id,vec2(4)); vec2 e=min(f,1.-f)+(fine-.5)*.012; float d=min(e.x,e.y),m=smoothstep(.012,.03,d); c*=(.82+.16*r.x+.1*fine)*(.86+.2*mid); vec2 q=u+(vec2(fb(u,8.,3),fb(u+.5,8.,3))-.5)*.05; float cr=smoothstep(.03,.006,vo(q*9.,vec2(9)).y)*step(.68,r.y); c*=1.-cr*.6; float gone=step(.94,r.x); c=mix(c,vec3(.45,.42,.38)*(.6+.6*fine),gone); c=mix(vec3(.52,.49,.44)*(.6+.6*fine),c,m); float gm=smoothstep(.5,.78,fb(u+.4,3.,5)); c*=1.-.38*gm; c*=1.-.22*smoothstep(.12,.0,d); h=mix(.42,.62+.05*r.y+.12*smoothstep(.03,.1,d),m)-cr*.2-gone*.3; rough=mix(.9,.24+gm*.45+fine*.1,m*(1.-gone)); }
  else if(L==8){ vec2 n=vec2(8.,10.),b=u*n; b.x+=.5*mod(floor(b.y),2.); vec2 id=floor(b),f=fract(b); vec2 r=h2(id,n); float lip=.08+r.y*.1; float gx=smoothstep(.03,.012,min(f.x,1.-f.x)); c*=(.55+.6*r.x)*(.66+.6*fine); c*=.4+.6*smoothstep(.0,lip+.12,f.y); c*=1.-gx*.6; float moss=smoothstep(.58,.74,fb(u+.3,4.,5)); c=mix(c,vec3(.62,.72,.4)*(.5+.6*fine),moss*.6); float miss=step(.95,r.y); c=mix(c,vec3(.32,.27,.22)*(.6+fine),miss); h=.3+.5*f.y+fine*.18-gx*.25-miss*.25; rough=.95; }
  else if(L==9){ float br=vn(vec2(u.x*260.,u.y*9.),vec2(260.,9.)); c*=.84+br*.12+big*.18; vec3 s=st(u*11.,vec2(11),.55,.013,.55); c*=1.+s.x*.4; float ru=fb(u+.27,5.,6)+(fine-.5)*.2; extra=smoothstep(.56,.66,ru); float ed=smoothstep(.5,.56,ru)*(1.-extra); c*=1.-ed*.35; h=.6+ed*.1-extra*.12+extra*fine*.35-s.x*.1; rough=mix(.38+mid*.2,.95,extra); }
  else if(L==10){ vec2 w=u*vec2(110.); float we=.5+.25*(sin(w.x*6.2832)*sin(w.y*6.2832))+.12*sin((w.x+w.y)*6.2832); float fo=fb(u+(vec2(fb(u,3.,3),fb(u+.4,3.,3))-.5)*.3,4.,3); c*=(.74+.26*we)*(.7+.5*fo)*(.85+.25*mid); c*=1.-.3*smoothstep(.58,.76,big); h=fo*.8+we*.05; rough=.95; }
  else if(L==12){ float y=u.y*12.,row=floor(y),f=fract(y); vec2 r=h2(vec2(row,floor(u.x*2.+fract(row*.37))),vec2(12.,2.)); float gr=fb(u+r,vec2(4.,90.),3); c*=(.82+.16*r.x)*(.78+.32*gr)*(.86+.2*mid); c*=mix(.36,1.,smoothstep(.0,.16,f)); float jx=abs(fract(u.x*2.+fract(row*.37))-.5); c*=1.-.6*smoothstep(.496,.4985,jx); float p=smoothstep(.57,.6,fb(u*vec2(1.,1.)+.21,vec2(5.,24.),5)); c=mix(c,vec3(.6,.52,.44)*(.45+.75*gr),p); h=.35+.4*(1.-f)-p*.12+gr*.1; rough=.85; }
  else { float r=fb(u+(vec2(0.,fb(u,3.,3))-.5)*.04,vec2(22.,4.),4); float g=smoothstep(.35,.6,r); c*=(.5+.75*g)*(.7+.5*fine); c=mix(c,vec3(.85,.95,.6),.35*smoothstep(.6,.8,big)); h=g*.8+fine*.15; rough=.98; }
  return vec4(clamp(c,0.,2.),clamp(h,0.,1.)); }
void main(){ vec4 a=mat(uv); o=vec4(sqrt(a.rgb*.5),a.a); o2=vec4(rough,uLayer==9?extra:smoothstep(.0,.55,a.a),0.,1.); }`;
/** 구운 높이에서 법선을 뽑는다 */
export const FS_NORMAL = `#version 300 es
precision highp float;precision highp int;precision highp sampler2DArray;
in vec2 uv; out vec4 o; uniform sampler2DArray uAlb; uniform sampler2D uMix; uniform int uLayer;
void main(){ ivec2 p=ivec2(gl_FragCoord.xy),m=textureSize(uAlb,0).xy-1;
  #define T(x,y) texelFetch(uAlb,ivec3((p+ivec2(x,y))&m,uLayer),0).a
  o=vec4(clamp(vec2(T(-1,0)-T(1,0),T(0,-1)-T(0,1))*1.6+.5,0.,1.),texelFetch(uMix,p,0).rg); }`;

/** 동네 땅 지도 (1m = 6칸). R 닿은 그늘, G 바깥=흙 비율·안=창에서 드는 빛, B 오래된 핏자국, A 바퀴 자국 */
export function groundMap(world) {
  const K = 6, N = W * K, r = rng(4401), occ = new Float32Array(N * N), soil = new Float32Array(N * N), blood = new Float32Array(N * N), skid = new Float32Array(N * N), tmp = new Float32Array(N * N);
  const rect = (a, x0, y0, x1, y1, v) => { for (let y = Math.max(0, Math.round(y0 * K)); y < Math.min(N, Math.round(y1 * K)); y++) for (let x = Math.max(0, Math.round(x0 * K)); x < Math.min(N, Math.round(x1 * K)); x++) a[y * N + x] = v; };
  const row = new Float32Array(N), blur = (a, R) => { // 가로로 흐리며 뒤집어 쓰기를 두 번 하면 원래 방향으로 돌아온다
    for (let pass = 0; pass < 2; pass++) { for (let j = 0; j < N; j++) { let sum = 0; const o = j * N; for (let i = 0; i < R; i++) sum += a[o + i]; for (let i = 0; i < N; i++) { if (i + R < N) sum += a[o + i + R]; if (i > R) sum -= a[o + i - R - 1]; row[i] = sum / (2 * R + 1); } for (let i = 0; i < N; i++) tmp[i * N + j] = row[i]; } a.set(tmp); } };
  // 닿은 그늘: 가구·차·나무·벽 둘레
  for (const f of world.furniture) rect(occ, f.x, f.y, f.x + f.w, f.y + f.d, 1);
  for (const t of world.trees) rect(occ, t.x - 0.3, t.y - 0.3, t.x + 0.3, t.y + 0.3, 1); for (const l of world.lamps) rect(occ, l.x - 0.12, l.y - 0.12, l.x + 0.12, l.y + 0.12, 1);
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) { const n = world.wallN[world.e(x, y)], w = world.wallW[world.e(x, y)], v = (q) => (q === DOOR ? 0.35 : q === FENCE ? 0.8 : 1); if (n === WALL || n === WINDOW || n === DOOR || n === FENCE) rect(occ, x, y - 0.13, x + 1, y + 0.13, v(n)); if (w === WALL || w === WINDOW || w === DOOR || w === FENCE) rect(occ, x - 0.13, y, x + 0.13, y + 1, v(w)); }
  blur(occ, 1); blur(occ, 2);
  // 흙·풀 비율: 포장 가장자리로 흙이 번진다
  const strip = Uint8Array.from({ length: N }, (_, i) => (ROADS.some((a) => (i + 0.5) / K > a - 1.5 && (i + 0.5) / K < a + ROAD_W + 1.5) ? 1 : 0));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const X = (x + 0.5) / K, Y = (y + 0.5) / K, pave = strip[x] || strip[y] || (X > 59.4 && X < 63.8 && Y > 63.5 && Y < 76.4) || (X > 59.4 && X < 74.4 && Y > 73.1 && Y < 76.4) || world.buildingAt(X, Y) >= 0; soil[y * N + x] = pave ? 0 : 1; }
  blur(soil, 1); blur(soil, 2);
  // 실내: 창과 문에서 멀어질수록 어둡다
  for (const b of world.buildings) {
    const src = []; for (let j = 0; j <= b.h; j++) for (let i = 0; i <= b.w; i++) { const e = world.e(b.x + i, b.y + j); if ((j === 0 || j === b.h) && i < b.w && (world.wallN[e] === WINDOW || world.wallN[e] === DOOR)) src.push([b.x + i + 0.5, b.y + j, world.wallN[e] === DOOR ? 0.3 : 1]); if ((i === 0 || i === b.w) && j < b.h && (world.wallW[e] === WINDOW || world.wallW[e] === DOOR)) src.push([b.x + i, b.y + j + 0.5, world.wallW[e] === DOOR ? 0.3 : 1]); }
    for (let y = b.y * K; y < (b.y + b.h) * K; y++) for (let x = b.x * K; x < (b.x + b.w) * K; x++) { let s = 0; for (const [sx, sy, k] of src) { const d = ((x + 0.5) / K - sx) ** 2 + ((y + 0.5) / K - sy) ** 2; s += k / (1 + d * 0.55); } soil[y * N + x] = Math.min(1, s * 0.62); }
  }
  // 오래된 핏자국과 끌린 자국
  const splat = (cx, cy, R, o) => { for (let y = Math.max(0, ((cy - R) * K) | 0); y < Math.min(N, (cy + R) * K); y++) for (let x = Math.max(0, ((cx - R) * K) | 0); x < Math.min(N, (cx + R) * K); x++) { const d = Math.hypot((x + 0.5) / K - cx, (y + 0.5) / K - cy) / R; if (d < 1) blood[y * N + x] = Math.max(blood[y * N + x], (1 - d * d) * o); } };
  for (let i = 0; i < 260; i++) { const x = r.range(3, W - 3), y = r.range(3, H - 3), b = world.buildingAt(x, y); if (b === 0 || (b < 0 && !world.isRoad(x, y) && r() < 0.6)) continue; const R = r.range(0.25, 0.95), a = r() * 6.28; splat(x, y, R, r.range(0.6, 1)); if (r() < 0.3) for (let q = 0; q < 14; q++) splat(x + Math.cos(a + q * 0.03) * q * 0.16, y + Math.sin(a + q * 0.03) * q * 0.16, 0.2, 0.7 - q * 0.035); }
  // 급정거한 바퀴 자국
  for (let i = 0; i < 26; i++) { const hz = r() < 0.5, a = r.pick(ROADS) + r.range(1, 4), s = r.range(5, W - 20), L = r.range(4, 13), bend = r.range(-1.6, 1.6); for (let q = 0; q < L * 10; q++) { const t = q / (L * 10), u = s + q * 0.1, v = a + bend * t * t; for (const o of [-0.72, 0.72]) { const x = hz ? u : v + o, y = hz ? v + o : u; rect(skid, x - 0.09, y - 0.09, x + 0.09, y + 0.09, Math.sin(t * Math.PI) ** 0.5 * 0.9); } } }
  blur(skid, 1);
  const out = new Uint8Array(N * N * 4); for (let i = 0; i < N * N; i++) { out[i * 4] = clamp(occ[i] * 1.25, 0, 1) * 255; out[i * 4 + 1] = clamp(soil[i], 0, 1) * 255; out[i * 4 + 2] = clamp(blood[i], 0, 1) * 255; out[i * 4 + 3] = clamp(skid[i], 0, 1) * 255; }
  return { data: out, size: N };
}
