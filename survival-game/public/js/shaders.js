// 셰이더 소스. 정적/뼈대/모델 정점 셰이더가 같은 조각 셰이더를 쓴다.
const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2DShadow;\n';

export const VS_WORLD = HEAD + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec3 aCol; layout(location=3) in vec2 aMat;
uniform mat4 uVP, uModel;
out vec3 vW, vN, vC, vL; flat out int vMat; out float vIn;
void main(){ vec4 w=uModel*vec4(aPos,1.); vW=w.xyz; vL=aPos; vN=mat3(uModel)*aNrm; vC=aCol; vMat=int(aMat.x+.5); vIn=aMat.y/255.; gl_Position=uVP*w; }`;

export const VS_SKIN = HEAD + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in float aReg; layout(location=3) in vec4 aBone; layout(location=4) in vec4 aWgt;
uniform mat4 uVP, uBones[14]; uniform vec3 uColors[6]; uniform float uIndoor;
out vec3 vW, vN, vC, vL; flat out int vMat; out float vIn;
void main(){ mat4 m=uBones[int(aBone.x)]*aWgt.x+uBones[int(aBone.y)]*aWgt.y+uBones[int(aBone.z)]*aWgt.z+uBones[int(aBone.w)]*aWgt.w;
 vec4 w=m*vec4(aPos,1.); vW=w.xyz; vL=aPos; vN=mat3(m)*aNrm; int r=int(aReg+.5); vC=uColors[r]; vMat=r==0?30:r==4?31:r==3?32:11; vIn=uIndoor; gl_Position=uVP*w; }`;

export const FS_DEPTH = HEAD + 'void main(){}';

export const FS_MAIN = HEAD + `
in vec3 vW, vN, vC, vL; flat in int vMat; in float vIn; out vec4 o;
uniform sampler2D uNoise, uSign, uVis; uniform sampler2DShadow uSunMap, uFlashMap;
uniform mat4 uSunVP, uFlashVP;
uniform vec3 uEye, uSunDir, uSunCol, uAmb, uAmbIn, uFlashPos, uFlashDir, uPlayer, uFogCol;
uniform float uFlashI, uTime, uFog, uWet, uViewR;
uniform vec4 uPL[6]; uniform vec3 uPC[6];
uniform int uKind;          // 0 일반, 1 건물 벽, 2 지붕, 3 인물, 4 모델, 5 핏자국
uniform float uReveal, uFade, uBlood, uHit, uCrack;
uniform vec4 uXray;         // 화면 픽셀 x,y, 반경, 플레이어 깊이
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec4 nz(vec2 p){ return texture(uNoise,p); }
float shadow(sampler2DShadow m, vec4 c, float bias, float px){
  vec3 p=c.xyz/c.w*.5+.5; if(p.x<0.||p.y<0.||p.x>1.||p.y>1.||p.z>1.) return 1.;
  p.z-=bias; float s=0.; s+=texture(m,p+vec3(-px,-px*.4,0)); s+=texture(m,p+vec3(px*.4,-px,0)); s+=texture(m,p+vec3(px,px*.4,0)); s+=texture(m,p+vec3(-px*.4,px,0)); return s*.25; }
void main(){
  float d=ign(gl_FragCoord.xy);
  if(uFade<1.&&uFade<=d) discard;
  if(uKind==1&&uReveal>0.){ // 플레이어 쪽 벽은 허리 높이로 잘라 실내를 보여준다
    float side=dot(vW.xy-uPlayer.xy,vec2(.7071)); float h=mix(3.2,mix(2.75,.8,smoothstep(-.7,.5,side)),uReveal);
    if(vW.z>h) discard; }
  if(uKind==2&&uReveal>d) discard;
  if(uKind<3&&vW.z>1.){ // 플레이어를 가리는 것은 둥글게 비운다
    float depth=1./gl_FragCoord.w; if(depth<uXray.w-1.){ float q=length((gl_FragCoord.xy-uXray.xy)*vec2(1.,.8))/uXray.z; if(q<.75+d*.35) discard; } }
  vec3 N=normalize(vN); if(!gl_FrontFacing&&uKind!=3&&vMat!=13) N=-N;
  vec3 V=normalize(uEye-vW), alb=vC; float gloss=.05, spec=.04; vec3 emit=vec3(0.);
  vec3 P=(uKind==4||uKind==3)?vL*1.7:vW, an=abs((uKind==4||uKind==3)?N:vN);
  vec2 uv=an.z>.65?P.xy:(an.x>an.y?P.yz:P.xz);
  vec4 n1=nz(uv*.11), n2=nz(uv*.57+.3), n3=nz(uv*2.3);
  int m=vMat;
  if(m==1){ alb*=.72+n1.r*.5+(n3.g-.5)*.35; float cr=smoothstep(.022,.0,abs(n1.g-.5+(n2.r-.5)*.12))*step(.45,n1.b); alb*=1.-cr*.75; float pud=smoothstep(.56,.66,n1.a+(uWet-.5)*.3); alb*=1.-pud*.45; gloss=mix(.1,.9,pud); spec=mix(.03,.35,pud); }
  else if(m==2){ float t=smoothstep(.35,.65,n1.r+(n2.g-.5)*.4); alb=mix(vec3(.15,.115,.075),alb,t)*(.6+n3.r*.75)*(.75+n2.b*.5); N=normalize(N+vec3(n3.rg-.5,0.)*.7); }
  else if(m==3){ vec2 g=abs(fract(uv+.5)-.5); float j=smoothstep(.012,.0,min(g.x,g.y)); alb*=(.68+n2.r*.4+n3.g*.2)*(1.-j*.45); alb*=1.-.3*smoothstep(.5,.8,n1.b); }
  else if(m==4){ vec2 b=uv*vec2(4.2,13.); b.x+=.5*mod(floor(b.y),2.); vec2 f=fract(b); float j=max(smoothstep(.06,.02,f.x),smoothstep(.16,.06,f.y)); float id=fract(sin(dot(floor(b),vec2(12.99,78.23)))*43758.5); alb*=(.65+id*.5)*(.75+n3.r*.5); alb=mix(alb,vec3(.3,.28,.25)*(.6+n2.r*.6),j*.75); }
  else if(m==5||m==15){ float st=nz(vec2(uv.x*.9,uv.y*.07)).r; alb*=.72+n1.r*.35+n3.g*.12; alb*=1.-.45*smoothstep(.52,.78,st)*(m==5?1.:.6); alb*=mix(.55,1.,smoothstep(.0,.55,vW.z+n2.r*.3)); if(m==15) alb*=1.-.55*smoothstep(.66,.72,n1.b+(n2.g-.5)*.3); else { float ck=smoothstep(.016,.0,abs(n2.g-.5+(n3.r-.5)*.1))*step(.55,n1.a); alb*=1.-.5*ck; } }
  else if(m==6){ vec2 q=an.z>.65?P.xy:uv; float w=.16; float row=floor(q.y/w); float g=nz(vec2(q.x*.35+row*.37,q.y*4.)).r, id=fract(sin(row*91.7)*437.5); float j=smoothstep(.012,.003,abs(fract(q.y/w)-.0)*w); alb*=(.55+g*.75)*(.75+id*.45)*(1.-j*.6)*(.8+n2.b*.35); gloss=.25; spec=.06;
    if(uCrack>0.){ float c=smoothstep(.05*uCrack+.01,.0,abs(nz(vL.xz*vec2(.55,1.9)+.17).g-.5))+smoothstep(.04*uCrack,.0,abs(nz(vL.xz*1.3+.6).b-.5))*step(.5,uCrack); alb*=1.-clamp(c,0.,1.)*.9; } }
  else if(m==7){ vec2 g=abs(fract(uv*2.5+.5)-.5); float j=smoothstep(.03,.0,min(g.x,g.y)); vec2 id=floor(uv*2.5+.5); float k=fract(sin(dot(id,vec2(41.3,289.1)))*4375.5); alb*=(.82+k*.16)*(.7+n1.r*.3+n2.g*.25)*(1.-j*.55); gloss=.55; spec=.09; }
  else if(m==8){ vec2 b=(an.x>an.y?P.yx:P.xy)*vec2(3.2,4.2); b.x+=.5*mod(floor(b.y),2.); vec2 f=fract(b); float id=fract(sin(dot(floor(b),vec2(12.9,78.2)))*43758.5); alb*=(.6+id*.55)*(.7+n2.r*.55)*(.45+.55*smoothstep(.0,.35,f.y))*(1.-.35*smoothstep(.05,.0,f.x)); }
  else if(m==9){ float ru=smoothstep(.52,.68,n1.r*.5+n2.g*.55); if(uKind==1&&an.z<.5) alb*=.75+.25*sin(uv.x*28.); alb=mix(alb*(.75+n3.r*.35),vec3(.2,.1,.05)*(.6+n3.g*.8),ru*.8); gloss=mix(.6,.1,ru); spec=mix(.22,.03,ru); }
  else if(m==10){ gloss=.95; spec=.5; alb*=.8; }
  else if(m==11){ alb*=(.7+n3.r*.45)*(.8+n2.g*.35); }
  else if(m==12){ emit=vC*(2.2+.8*sin(uTime*13.+vW.x*9.)); }
  else if(m==13){ alb*=.7+n2.r*.6; }
  else if(m==14){ float ru=smoothstep(.6,.75,n1.g*.55+n2.r*.5); float dirt=smoothstep(.75,.15,vW.z)*.65+smoothstep(.45,.7,n2.b)*.3; alb=mix(alb,vec3(.17,.09,.05)*(.6+n3.r*.8),ru); alb=mix(alb,vec3(.17,.145,.11),dirt); gloss=mix(.85,.1,max(ru,dirt)); spec=mix(.35,.03,max(ru,dirt)); }
  else if(m==16){ vec3 s=texture(uSign,vC.rg).rgb; alb=s*(.55+n2.r*.55); }
  else if(m==18){ float f=fract(P.z*6.); alb*=(.75+n2.r*.35)*(.55+.45*smoothstep(.0,.2,f))*(.8+.35*nz(vec2(uv.x*.8,uv.y*.08)).g); alb*=mix(.6,1.,smoothstep(.0,.5,vW.z+n2.g*.3)); }
  else if(m==19){ alb*=.55+n3.r*1.; }
  else if(m==20){ if(n2.r+n3.g*.4<.56) discard; alb*=.6+n3.r*.5; }
  else if(m==21){ alb*=.7+n3.r*.4; gloss=.6; spec=.12; }
  else if(m==30){ alb*=.82+n3.r*.25; // 피부: 눈구멍·입·핏자국은 원형 좌표로 그린다
    if(vL.z>1.5&&vL.x>.03){ float e=min(length((vL.yz-vec2(.036,1.652))*vec2(1.,1.35)),length((vL.yz-vec2(-.036,1.652))*vec2(1.,1.35))); alb*=mix(.12,1.,smoothstep(.012,.03,e)); if(uKind==3&&uBlood>.01){ if(e<.007) emit=vec3(.16,.13,.08)*uBlood; float mo=length((vL.yz-vec2(0.,1.578))*vec2(1.,1.5)); alb=mix(vec3(.13,.012,.008),alb,smoothstep(.02,.055,mo+(n3.g-.5)*.05)); } else alb*=mix(.6,1.,smoothstep(.006,.014,length((vL.yz-vec2(0.,1.582))*vec2(.4,1.)))); }
    gloss=.35; spec=.05; }
  else if(m==31){ alb*=.6+nz(vL.yz*vec2(6.,.8)).r*.8; gloss=.4; spec=.07; }
  else if(m==32){ alb*=.8+n3.r*.3; }
  float alpha=1.;
  if(uKind==3&&uBlood>0.){ float b=nz(vL.yz*1.1+vL.x*.7+uBlood*7.3).g*.65+nz(vL.xz*3.1+uBlood*3.).r*.4; float k=smoothstep(.67-uBlood*.2,.8-uBlood*.18,b)*(m==31?.25:1.); alb=mix(alb,vec3(.055,.007,.005)*(.6+n3.g*.7),k*.9); gloss=mix(gloss,.8,k*.7); spec=mix(spec,.14,k); alb*=1.-.35*smoothstep(.5,.75,n1.g+n2.b*.2)*min(1.,uBlood*3.); }
  if(uKind==5){ float r=length(vL.xy); float e=nz(vL.xy*.33+vC.xy*13.).r*.75+nz(vL.xy*1.4+vC.yx*7.).g*.35; alpha=smoothstep(.0,.13,(1.-r)*.85-e*.72+.12)*vC.z; if(alpha<.02) discard; alb=vec3(.085,.006,.005)*(.7+n3.r*.5); gloss=.85; spec=.12; N=vec3(0,0,1); }

  // 조명
  float ndl=max(dot(N,uSunDir),0.);
  float sh=shadow(uSunMap,uSunVP*vec4(vW+N*.035,1.),.0009,.0007);
  float inn=vIn; vec3 amb=mix(uAmb*(.62+.38*N.z),uAmbIn*(.75+.25*N.z),inn);
  vec3 L=amb+uSunCol*ndl*sh; vec3 H; vec3 S=uSunCol*sh*pow(max(dot(N,normalize(uSunDir+V)),0.),mix(6.,90.,gloss))*spec*(ndl>0.?1.:0.);
  if(uFlashI>0.){ vec3 l=uFlashPos-vW; float dd=length(l); l/=dd; float c=dot(-l,uFlashDir);
    float cone=smoothstep(.83,.955,c)*.75+smoothstep(.95,.99,c)*.5+smoothstep(.6,.86,c)*.07; if(cone>0.){ float fs=shadow(uFlashMap,uFlashVP*vec4(vW+N*.03,1.),.0012,.0011); float at=uFlashI/(1.+dd*dd*.028)*smoothstep(19.,11.,dd);
      float nl=max(dot(N,l),0.)*.85+.15; vec3 fc=vec3(1.,.93,.78)*cone*at*fs; L+=fc*nl; S+=fc*pow(max(dot(N,normalize(l+V)),0.),mix(6.,60.,gloss))*spec*2.; } }
  for(int i=0;i<6;i++){ if(uPL[i].w<=0.) continue; vec3 l=uPL[i].xyz-vW; float dd=length(l); float a=max(0.,1.-dd/uPL[i].w); a*=a; float nl=max(dot(N,l/dd),0.)*.8+.2; L+=uPC[i]*a*nl; S+=uPC[i]*a*pow(max(dot(N,normalize(l/dd+V)),0.),mix(6.,50.,gloss))*spec; }
  vec3 col=alb*L+S+emit;
  if(m==10||m==1||m==14) col+=uAmb*spec*.7*pow(1.-max(dot(N,V),0.),3.);
  if(uKind>=3&&uKind<5){ float rim=pow(1.-max(dot(N,V),0.),2.6); col+=rim*(uAmb*.28+uAmbIn*.2+vec3(.014,.017,.023))*(uKind==3?1.5:1.); } // 실루엣 분리용 가장자리 빛
  col+=uHit*vec3(.55,.1,.06);
  // 플레이어 시야 밖은 어둡고 색이 빠진다
  vec2 q=vW.xy-uPlayer.xy; float dist=length(q); float vr=texture(uVis,vec2(atan(q.y,q.x)/6.2831853+.5,.5)).r;
  float un=smoothstep(vr+.12,vr+.7,dist)*(1.-.75*smoothstep(2.2,2.9,vW.z)); if(uKind==3) un*=.3;
  un=max(un,smoothstep(uViewR,uViewR+5.,dist)*.8);
  col=mix(col,vec3(dot(col,vec3(.3,.59,.11)))*vec3(.36,.39,.44),un*.8);
  // 땅안개
  float fo=nz(vW.xy*.018+vec2(uTime*.004,uTime*.0025)).r*.75+nz(vW.xy*.05-uTime*.006).g*.35;
  float fg=uFog*(.35+fo)*exp(-max(vW.z,0.)*.55)*(1.-inn*.75)*mix(.35,1.,smoothstep(3.,14.,dist)); fg=clamp(fg+smoothstep(17.,34.,dist)*min(1.,uFog*1.6+.25)*(1.-inn*.5),0.,.94);
  col=mix(col,uFogCol+L*uFogCol*.12,fg);
  col*=1.12; col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14);
  o=vec4(pow(clamp(col,0.,1.),vec3(.4545)),alpha);
}`;

export const VS_FLAT = HEAD + `
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aCol; layout(location=2) in float aSize; uniform mat4 uVP; uniform float uPx; out vec4 vC;
void main(){ vC=aCol; gl_Position=uVP*vec4(aPos,1.); gl_PointSize=max(1.,aSize*uPx/gl_Position.w); }`;
export const FS_FLAT = HEAD + `in vec4 vC; uniform int uPt; out vec4 o; void main(){ float a=vC.a; if(uPt==1){ float r=length(gl_PointCoord-.5)*2.; a*=smoothstep(1.,.35,r); } if(a<.004) discard; o=vec4(vC.rgb,a); }`;

export const VS_POST = HEAD + 'out vec2 uv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=p; gl_Position=vec4(p*2.-1.,0.,1.); }';
export const FS_POST = HEAD + `
in vec2 uv; out vec4 o; uniform sampler2D uTex; uniform vec2 uRes; uniform float uTime,uNight,uHurt,uTired,uLow,uFadeK,uRain,uAsp;
float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+uTime*3.1)*43758.5453); }
void main(){
  vec2 c=uv-.5; float ca=(.0008+uHurt*.004)*dot(c,c)*4.;
  vec3 col=vec3(texture(uTex,uv+c*ca).r,texture(uTex,uv).g,texture(uTex,uv-c*ca).b);
  vec3 bl=textureLod(uTex,uv,3.).rgb*.4+textureLod(uTex,uv,4.5).rgb*.35+textureLod(uTex,uv,6.).rgb*.25; col+=max(bl-.42,0.)*.75;
  float g=dot(col,vec3(.3,.59,.11)); col=mix(vec3(g),col,.86-uLow*.45);
  col*=mix(vec3(1.03,1.,.95),vec3(.93,.99,1.07),uNight);
  vec2 v=c*vec2(mix(1.,uAsp,.35),1.); float r=length(v);
  col*=1.-smoothstep(.38,.95,r)*.62; col*=1.-uTired*smoothstep(.42-.2*uTired,.72-.2*uTired,r)*.93;
  col=mix(col,vec3(.24,.01,.01),clamp(uHurt*smoothstep(.2,.75,r),0.,.8));
  col+=(h(gl_FragCoord.xy)-.5)*.035; col*=1.-uFadeK;
  o=vec4(col,1.); }`;
