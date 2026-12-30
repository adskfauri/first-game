// 셰이더 소스. 정적/뼈대/모델 정점 셰이더가 같은 조각 셰이더를 쓴다.
const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2DShadow;\n';

export const VS_WORLD = HEAD + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec3 aCol; layout(location=3) in vec2 aMat; layout(location=4) in vec3 aAt; layout(location=5) in vec4 aAx;
uniform mat4 uVP, uModel; uniform int uSpot; // uSpot: 핏자국·그늘을 자리(aAt)와 두 축(aAx)으로 찍는다
out vec3 vW, vN, vC, vL; flat out int vMat; out float vIn;
void main(){ vec4 w=uSpot==1?vec4(aAt+vec3(aAx.xy*aPos.x+aAx.zw*aPos.y,0.),1.):uModel*vec4(aPos,1.); vW=w.xyz; vL=aPos; vN=mat3(uModel)*aNrm; vC=aCol; vMat=int(aMat.x+.5); vIn=aMat.y/255.; gl_Position=uVP*w; }`;

export const VS_SKIN = HEAD + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in float aReg; layout(location=3) in vec4 aBone; layout(location=4) in vec4 aWgt;
uniform mat4 uVP, uBones[14]; uniform vec3 uColors[7]; uniform float uIndoor;
out vec3 vW, vN, vC, vL; flat out int vMat; out float vIn;
void main(){ mat4 m=uBones[int(aBone.x)]*aWgt.x+uBones[int(aBone.y)]*aWgt.y+uBones[int(aBone.z)]*aWgt.z+uBones[int(aBone.w)]*aWgt.w;
 vec4 w=m*vec4(aPos,1.); vW=w.xyz; vL=aPos; vN=mat3(m)*aNrm; int r=int(aReg+.5); vC=uColors[r]; vMat=r==0?30:r==4?31:r==3?32:r==2?33:r==5?34:r==6?35:36; vIn=uIndoor; gl_Position=uVP*w; }`;

export const FS_DEPTH = HEAD + 'void main(){}';

/** Q: 0 낮음, 1 보통, 2 높음 */
export const FS_MAIN = (Q) => HEAD.replace('sampler2DShadow;', 'sampler2DShadow;precision highp sampler2DArray;') + `#define Q ${Q}
#define VT ${Q}
in vec3 vW, vN, vC, vL; flat in int vMat; in float vIn; out vec4 o;
uniform sampler2D uNoise, uSign, uVis, uGround; uniform sampler2DArray uAlb, uNrm; uniform sampler2DShadow uSunMap, uFlashMap;
uniform mat4 uSunVP, uFlashVP;
uniform vec3 uEye, uSunDir, uSunCol, uAmb, uAmbIn, uFlashPos, uFlashDir, uPlayer, uFogCol;
uniform float uFlashI, uTime, uFog, uWet, uViewR;
uniform sampler2D uLA, uLB; uniform vec4 uLM; // 라이트 마스크: 색 / 방향, 중심 xy·배율·세기
uniform int uKind;          // 0 일반, 1 건물 벽, 2 지붕, 3 인물, 4 모델, 5 핏자국, 6 실내 가구, 7 발밑 그늘, 8 가려진 인물의 윤곽
uniform vec3 uColors[7]; uniform float uReveal, uFade, uBlood, uHit, uCrack, uStyle, uCut; uniform vec3 uSil;
uniform sampler2D uMir; uniform vec3 uMirK; uniform float uGlow; // 물에 비친 장면(1/너비, 1/높이, 세기), 창·간판의 불빛
uniform vec4 uXray;         // 화면 픽셀 x,y, 반경, 플레이어 깊이
//                    plain asph grass conc brick plast wood tile shing metal glass fabr emit leaf paint inner sign  -  siding bark line goods
const int LAY[22]=int[22](0,1,2,3,4,5,6,7,8,9,0,10,0,0,9,11,0,0,12,13,3,0);
const float SCL[22]=float[22](1.5,4.,3.4,2.,1.9,3.,2.,1.6,2.4,2.,1.5,.8,1.,1.,2.6,2.,2.,1.,2.,1.,2.,1.);
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec4 nz(vec2 p){ return texture(uNoise,p); }
float shadow(sampler2DShadow m, vec4 c, float bias, float px){
  vec3 p=c.xyz/c.w*.5+.5; if(p.x<0.||p.y<0.||p.x>1.||p.y>1.||p.z>1.) return 1.; p.z-=bias;
#if Q==0
  return texture(m,p);
#elif Q==1
  float s=texture(m,p+vec3(-px,-px*.4,0))+texture(m,p+vec3(px*.4,-px,0))+texture(m,p+vec3(px,px*.4,0))+texture(m,p+vec3(-px*.4,px,0)); return s*.25;
#else
  float a=ign(gl_FragCoord.xy)*6.2832, s=0.; for(int i=0;i<8;i++){ float r=sqrt((float(i)+.5)/8.)*px*1.9, t=a+float(i)*2.39996; s+=texture(m,p+vec3(cos(t)*r,sin(t)*r,0)); } return s*.125;
#endif
}
// 빗방울이 물에 그리는 동그라미. 두 겹의 칸마다 하나씩 퍼진다
vec2 ripple(vec2 p){ vec2 s=vec2(0.); for(int i=0;i<2;i++){ vec2 q=p*(i==0?1.3:1.9)+float(i)*17.3, c=floor(q); float h=fract(sin(dot(c,vec2(127.1,311.7)))*43758.5), k=uTime*(.9+h*.5)+h*9., a=fract(k); if(fract(h*31.7+floor(k)*.73)>.55) continue; vec2 o=vec2(fract(h*91.7+floor(k)*.37),fract(h*47.3+floor(k)*.61))*.5+.25, d=fract(q)-o; float r=length(d), w=smoothstep(.07,.0,abs(r-a*.42))*(1.-a)*(1.-a); s+=d/max(r,.01)*sin((r-a*.42)*75.)*w; } return s; }
// 높이 값만으로 굴곡을 만든다 (움직이는 물체용)
vec3 bump(vec3 N,float h){ vec3 dx=dFdx(vW),dy=dFdy(vW),r1=cross(dy,N),r2=cross(N,dx); float det=dot(dx,r1); vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(det)*N-g); }
void main(){
  float d=ign(gl_FragCoord.xy);
  if(uKind==7){ float r=length(vL.xy); o=vec4(0.,0.,0.,smoothstep(1.,.1,r)*vC.z); return; }
  if(uFade<1.&&uFade<=d) discard;
  if(uKind==8){ float r=1.-abs(dot(normalize(vN),normalize(uEye-vW))); if(r<.52&&d>.42) discard; o=vec4(uSil*(.72+.5*r),0.); return; } // 테두리는 또렷하게, 속은 성기게
  bool cap=false; vec3 W=vW; // W: 빛을 받을 자리. 잘린 단면에서는 잘린 높이의 점
  if(uKind==1&&uReveal>0.){ // 플레이어 쪽 벽은 낮게 잘라 실내를 보여준다. 잘린 속은 꽉 찬 단면으로 칠한다
    float side=dot(vW.xy-uPlayer.xy,vec2(.7071))+uCut; float h=mix(3.2,mix(2.75,.62,clamp((side+.3)/.5,0.,1.)),uReveal);
    if(vW.z>h) discard; cap=!gl_FrontFacing; if(cap){ vec3 e=normalize(uEye-vW); W+=e*min((h-vW.z)/max(e.z,.2),1.2); } }
  if(uKind==2&&uReveal>d) discard;
  if((uKind<3&&!(uKind==1&&uReveal>.5)||uKind==6)&&vW.z>(uKind==6?.5:1.)){ // 플레이어를 가리는 것은 둥글게 비운다
    float depth=1./gl_FragCoord.w; if(depth<uXray.w-(uKind==6?.55:1.)){ float q=length((gl_FragCoord.xy-uXray.xy)*vec2(1.,.8))/uXray.z; if(q<.6+d*.5) discard; } }
  vec3 N0=normalize(vN); if(!gl_FrontFacing&&uKind!=3&&vMat!=13) N0=-N0; vec3 N=N0;
  vec3 V=normalize(uEye-vW), alb=vC; float gloss=.05, spec=.03, ao=1.; vec3 emit=vec3(0.); float pool=0., damp=0.; vec2 rip=vec2(0.);
  bool mov=uKind==4||uKind==3; vec3 P=mov?vL*(uKind==3?1.:1.7):vW, an=abs(mov?N0:vN); int m=vMat;
  vec2 uv=an.z>.65?P.xy:(an.x>an.y?P.yz:P.xz); vec3 T=an.z>.65||an.y>=an.x?vec3(1,0,0):vec3(0,1,0), Bt=an.z>.65?vec3(0,1,0):vec3(0,0,1);
  if(m==8&&an.x>an.y){ uv=P.yx; T=vec3(0,1,0); Bt=vec3(1,0,0); }
  if(m==20) uv+=.37; if(m==6&&(uKind==6||vL.z>.3&&uKind==1)) uv*=vec2(.6,.3); // 가구는 널이 넓다
  int mi=m<22?m:11; float lay=float(LAY[mi]);
  vec3 tc=vec3(uv/SCL[mi],lay); vec4 A=texture(uAlb,tc), B=texture(uNrm,tc); vec3 tx=A.rgb*A.rgb*2.;
  bool fur=m==6&&uKind==6; if(fur) tx=max(tx,vec3(.52,.5,.47)); else if(m==6) tx*=1.25;
  vec4 n1=nz(uv*.11), n2=nz(uv*.57+.3), n3=nz(uv*2.3);
  bool gnd=uKind==0&&an.z>.65&&vW.z<.12; vec4 gm=texture(uGround,(uKind==1||uKind==6?vW.xy+N0.xy*.3:vW.xy)/120.);
#if Q>0
  if(m==1||m==2){ vec3 t2=vec3(uv.yx/SCL[mi]*1.31+.21,lay); vec4 A2=texture(uAlb,t2); float k=smoothstep(.35,.65,n1.b)*.65; tx=mix(tx,A2.rgb*A2.rgb*2.,k); B=mix(B,texture(uNrm,t2).yxzw,k); } // 반복 무늬 감추기
#endif
  if(m<22&&m!=16&&m!=12&&m!=13&&m!=10){ if(m==2) alb=vec3(.185); alb*=tx; gloss=1.-B.z; spec=mix(.015,.09,gloss*gloss);
#if Q>0
    if(!mov){ vec2 t=(B.xy-.5)*(fur?.7:2.); N=normalize(N0+T*t.x+Bt*t.y); }
#endif
    if(m!=9&&m!=14) ao=mix(.6,1.,B.w); }
  float grime=smoothstep(.42,.75,n1.r*.6+n2.g*.45);
  if(m==1){ alb*=vec3(.8,.84,.9)*(.7+n1.r*.5); float pud=smoothstep(.57,.66,n1.a+(uWet-.5)*.27); alb*=1.-pud*.5; gloss=mix(gloss,.97,pud); spec=mix(spec,.4,pud); N=normalize(mix(N,N0,pud*.92)); ao=mix(ao,1.,pud); pool=pud; damp=uWet*(1.-pud);
#if Q>0
    if(uWet>.05&&pud>.02){ rip=ripple(vW.xy)*min(1.,uWet*1.6)*pud; N=normalize(N+vec3(rip*.14,0.)); }
#endif
  }
  else if(m==2){ alb*=.62+n1.g*.75; alb=mix(alb,alb*vec3(1.15,.98,.78),n1.r); }
  else if(m==3){ alb*=.76+n1.g*.42; alb*=1.-.28*grime; float w=uWet*smoothstep(.4,.7,n1.a); alb*=1.-w*.35; gloss=mix(gloss,.8,w); spec=mix(spec,.16,w); }
  else if(m==4||m==5||m==18){ float lo=smoothstep(.75,.0,vW.z+(n2.r-.5)*.7); alb*=.78+n1.g*.4; alb*=1.-lo*.45; alb=mix(alb,vec3(.07,.075,.04)*(.6+n3.r),lo*smoothstep(.5,.72,n2.b)*.55); alb*=1.-.3*smoothstep(.55,.75,nz(vec2(uv.x*.55,uv.y*.05)).b); }
  else if(m==15){ alb*=.8+n1.g*.35; if(vW.z<.185&&uKind==1){ alb=vec3(.16,.12,.085)*(.55+n3.r*.5); gloss=.4; if(vW.z>.17) alb*=.45; } alb*=1.-.35*smoothstep(.6,.1,vW.z); alb=mix(alb,vec3(.05,.052,.04),smoothstep(.62,.8,n1.b+(n2.g-.5)*.4)*.55); float bs=smoothstep(.78,.85,nz(uv*.31+.61).a*.7+n2.a*.42); alb=mix(alb,vec3(.075,.016,.012),bs*.7); }
  else if(m==6){ alb*=1.-.25*grime; if(uCrack>0.){ float c=smoothstep(.05*uCrack+.01,.0,abs(nz(vL.xz*vec2(.55,1.9)+.17).g-.5))+smoothstep(.04*uCrack,.0,abs(nz(vL.xz*1.3+.6).b-.5))*step(.5,uCrack); alb*=1.-clamp(c,0.,1.)*.9; } }
  else if(m==7){ alb*=1.-.35*grime; gloss*=1.-.5*grime; }
  else if(m==9||m==14){ float ru=B.w; vec3 rc=mix(vec3(.2,.09,.042),vec3(.1,.055,.035),n3.g)*(.55+n3.r*.8); if(m==9&&uKind==1&&an.z<.5&&vIn<.5){ alb*=.72+.28*sin(uv.x*28.); N=normalize(N+T*cos(uv.x*28.)*.45); }
    if(m==14) alb=mix(vec3(dot(alb,vec3(.33))),alb,.62)*.62; float dirt=m==14?smoothstep(.95,.1,vW.z)*.75+smoothstep(.36,.7,n2.b*.6+n1.r*.4)*.6:grime*.35; gloss=m==14?.88:.62; spec=m==14?.3:.16; ru*=uKind==6?.35:m==14?smoothstep(.38,.6,n1.g+(1.-vW.z)*.1):1.; alb=mix(alb,rc,ru); alb=mix(alb,vec3(.13,.115,.09)*(.6+n3.r*.6),dirt*.85); float dl=max(ru,dirt); gloss=mix(gloss,.08,dl); spec=mix(spec,.02,dl); ao=1.; }
  else if(m==10){ gloss=.95; spec=.45; alb*=.55; float du=smoothstep(.35,.8,n2.r*.6+n1.g*.5); alb=mix(alb,vec3(.14,.135,.12),du*.4); spec*=1.-du*.65;
    if(uGlow>0.&&uKind==1){ // 불 켜진 창: 커튼 주름, 블라인드, 또는 등이 보이는 맨 유리
      bool shop=vL.z<.95||vL.z>1.95||uStyle>9.5; int k=int(uStyle+.5)%10; float g=k==0?.62+.3*sin(vL.x*52.+sin(vL.z*3.)*.8):k==1?.35+.65*smoothstep(.25,.4,abs(fract(vL.z*17.)-.5)):.55+.9*exp(-9.*dot(vL.xz-vec2(.62,1.78),vL.xz-vec2(.62,1.78)))-.35*smoothstep(1.16,1.1,vL.z+.12*step(.55,vL.x)); g*=.72+.4*smoothstep(.9,2.,vL.z);
      emit=(uStyle>9.5?vec3(.78,.9,.84):vec3(1.,.6,.24))*g*uGlow*(1.-uReveal)*(1.-du*.35)*1.15; } }
  else if(m==12) emit=vC*(2.2+.8*sin(uTime*13.+vW.x*9.));
  else if(m==13) alb*=.55+n2.r*.8;
  else if(m==16){ vec3 s=texture(uSign,vC.rg).rgb; alb=s*(.4+n2.r*.5)*(1.-.5*grime); float sr=smoothstep(.6,.72,n1.g*.5+n2.b*.55); alb=mix(alb,vec3(.15,.075,.04),sr*.75); emit=(s*1.7+s*s*1.4)/(1.+dot(s,vec3(1.1)))*uGlow*(1.-sr*.75)*(1.-.45*grime)*(.85+.15*sin(vC.r*40.)); }
  else if(m==20){ if(n2.r*.8+n3.g*.5+A.a*.3<.72) discard; alb*=.75; }
  else if(m==21){ float b=fract(vW.z*7.+vC.r*9.); alb*=.5+n3.r*.5; alb=mix(alb,vec3(.34,.32,.27)*(.6+n3.g*.5),step(.35,b)*step(b,.62)*.75); gloss=.45; spec=.06; }
  // 인물: 옷감, 주름, 봉제선, 얼굴
  else if(m>=30){ float fo=nz(vL.yz*vec2(1.1,.8)+vL.x*.9).g*.6+nz(vL.zy*vec2(2.7,1.9)+vL.x*1.3+.4).r*.4, wv=nz(vL.yz*17.).r;
    if(m==30){ alb*=.74+n3.r*.3+nz(vL.yz*1.7).b*.22; gloss=.42; spec=.045;
      if(uBlood>.01&&uStyle<8.){ float ve=smoothstep(.05,.0,abs(nz(vL.yz*1.3+vL.x).a-.5)); alb*=1.-.28*ve; alb=mix(alb,alb*vec3(.72,.62,.7),smoothstep(.5,.75,nz(vL.zy*2.1).g)); }
      if(vL.z>1.5&&vL.x>.02){ vec2 e1=vL.yz-vec2(.034,1.652),e2=vL.yz-vec2(-.034,1.652); float e=min(length(e1*vec2(1.,1.5)),length(e2*vec2(1.,1.5))); alb*=mix(.3,1.,smoothstep(.008,.034,e)); float bw=min(length((e1-vec2(0.,.024))*vec2(.55,2.4)),length((e2-vec2(0.,.024))*vec2(.55,2.4))); alb*=mix(.35,1.,smoothstep(.009,.018,bw)); alb*=1.-.3*smoothstep(.03,.0,abs(vL.z-1.6))*smoothstep(.02,.045,abs(vL.y)); if(uBlood>.01&&uStyle<8.){ if(e<.0085) emit=vec3(.1,.095,.07); float mo=length((vL.yz-vec2(0.,1.578))*vec2(1.,1.4)); alb=mix(vec3(.07,.008,.006),alb,smoothstep(.016,.06,mo+(n3.g-.5)*.05)); } else { if(e<.007) alb=vec3(.03); alb*=mix(.55,1.,smoothstep(.004,.012,length((vL.yz-vec2(0.,1.58))*vec2(.35,1.)))); alb*=1.-.22*smoothstep(1.6,1.555,vL.z); } } }
    else if(m==31){ float sr=nz(vec2(vL.y*5.+vL.x*3.,vL.z*.7)).r; alb*=.45+sr*1.1; gloss=.5; spec=.06; N=bump(N,sr*.012); }
    else if(m==32){ alb*=.7+n3.r*.5; if(vL.z<.035) alb=vec3(.02); gloss=.4; spec=.04; }
    else { alb*=(.66+fo*.62)*(.84+wv*.3)*mix(1.,.55+dot(tx,vec3(.3)),.5); gloss=.08; spec=.012; N=bump(N,fo*.05);
      bool body=abs(vL.y)<.2&&vL.z>.85; float fr=step(0.,vL.x);
      if(m==36){ int st=int(uStyle+.5)%8;
        if(st==0){ if(body){ // 앞이 열린 겉옷 사이로 받친 옷이 보인다
            float op=mix(.016,.062,smoothstep(1.,1.46,vL.z)), dy=abs(vL.y); alb=mix(alb,uColors[6]*(.6+fo*.6)*.8,fr*smoothstep(.004,-.004,dy-op)); alb*=1.-.6*fr*smoothstep(.014,.0,abs(dy-op-.006)); }
          if(uStyle>7.5&&vL.z>1.16&&vL.z<1.52&&abs(vL.y)<.17){ float e=abs(abs(vL.y)-.108); alb=mix(alb,uColors[5]*(.55+wv*.5),smoothstep(.022,.017,e)*step(-.1,vL.x)); alb*=1.-.55*smoothstep(.007,.0,abs(e-.023))*step(-.1,vL.x); } }
        if(st==0||st==3){ if(body){ if(st==3) alb*=1.-.6*fr*smoothstep(.009,.004,abs(vL.y)); float pk=max(abs(abs(vL.y)-.085)-.045,abs(vL.z-1.04)-.05); alb*=1.-.4*fr*smoothstep(.007,.0,abs(pk)); float p2=max(abs(vL.y-.075)-.035,abs(vL.z-1.29)-.035); if(st==0) alb*=1.-.4*fr*smoothstep(.006,.0,abs(p2)); } }
        else if(st==1){ vec2 g=abs(fract(vec2(vL.y*1.1+vL.x*.6,vL.z)*9.)-.5); alb*=mix(vec3(1),vec3(.35,.3,.32),smoothstep(.2,.26,g.x)*.75)*mix(vec3(1),vec3(.4,.33,.35),smoothstep(.2,.26,g.y)*.75); alb+=.06*smoothstep(.04,.0,min(g.x,g.y))*alb; }
        else if(st==2){ alb*=mix(vec3(1),vec3(.42,.42,.46),step(.5,fract(vL.z*11.))); }
        else if(body&&fr>.5){ float pr=smoothstep(.09,.08,length((vL.yz-vec2(0.,1.24))*vec2(1.,1.3))+(n3.r-.5)*.03); alb=mix(alb,vec3(.34,.31,.26)*(.6+n3.g*.5),pr*.6*step(.42,n3.b)); }
        if(vL.z>1.44&&body) alb*=.72; }
      else if(m==33){ float kn=smoothstep(.17,.02,abs(vL.z-.52))*step(0.,vL.x)+.5*smoothstep(.14,.0,abs(vL.z-.76))*fr; alb*=1.+kn*.35; alb*=1.-.45*smoothstep(.006,.0,abs(vL.x))*step(.1,abs(vL.y)); if(vL.z>.955) alb=vec3(.045,.035,.026)*(.7+wv*.5); alb=mix(alb,vec3(.13,.105,.075)*(.6+n3.r*.5),smoothstep(.42,.05,vL.z+(n3.g-.5)*.3)*.6); }
      else if(m==35) alb*=.86+.22*step(.5,fract(vL.y*34.));
      else { float s=max(smoothstep(.007,.002,abs(fract(vL.z*7.5)-.5)/7.5),smoothstep(.006,.002,abs(abs(vL.y)-.06))); alb*=1.-s*.45; }
      if(uBlood>.01&&uStyle<7.5&&m!=34){ float hole=nz(vL.yz*vec2(1.5,.75)+vL.x*.6+uBlood*5.).b*.62+nz(vL.zy*vec2(3.3,5.)+uBlood*3.).g*.38, low=m==33?smoothstep(.62,.12,vL.z)*.13:smoothstep(.24,.42,abs(vL.y))*.12, t=.635-low; alb*=1.-.55*smoothstep(t-.05,t,hole); alb=mix(alb,uColors[0]*(.35+n3.r*.55)*mix(vec3(1.),vec3(.8,.32,.28),step(.52,n2.g)),smoothstep(t,t+.012,hole)); } }
    ao*=mix(.62,1.,smoothstep(.0,.9,vL.z)); ao*=1.-.4*smoothstep(.06,.0,abs(abs(vL.y)-.185))*smoothstep(1.4,1.3,vL.z)*smoothstep(.92,1.02,vL.z); }
  if(cap){ vec4 G=texture(uAlb,vec3(W.xy/1.3,3.)); alb=vec3(.15,.138,.12)*(G.rgb*G.rgb*1.7)*(.75+nz(W.xy*.6).r*.5); N=N0=vec3(0,0,1); ao=1.; gloss=.05; spec=0.; }
  else if(uKind==1&&vIn<.5&&an.z<.5&&vW.z<.2){ vec4 G=texture(uAlb,vec3((an.x>an.y?vW.yz:vW.xz)/1.3,3.)); alb=vec3(.12,.115,.105)*(G.rgb*G.rgb*1.8)*(vW.z>.18?.4:1.); gloss=.1; spec=.02; } // 기초 콘크리트가 벽과 땅을 잇는다
  // 땅: 흙이 번진 가장자리, 묵은 피, 바퀴 자국, 닿은 그늘
  if(gnd){ if(m==1||m==3||m==20){ float e=smoothstep(.3,.62,gm.g+(n2.g-.5)*.5+(n3.r-.5)*.25); vec4 G=texture(uAlb,vec3(vW.xy/3.4,2.)); alb=mix(alb,G.rgb*G.rgb*.37,e*.92); gloss*=1.-e; alb*=1.-gm.a*(m==3?.3:.55); } else if(m==2){ float e=smoothstep(.95,.45,gm.g+(n2.g-.5)*.4); alb=mix(alb,vec3(.1,.08,.057)*(.6+n3.r*.8),e*.6); } }
  if((gnd||uKind==1&&an.z>.65&&vW.z<.1)&&gm.b>.02&&!cap){ float b=smoothstep(.42,.6,gm.b*.75+(n2.a-.5)*.7+(n3.b-.5)*.3); alb=mix(alb,vec3(.06,.014,.01)*(.6+n3.r*.6),b*.82); gloss=mix(gloss,.35,b); }
  if((gnd||vW.z<.12&&an.z>.65)&&uKind<2) ao*=1.-gm.r*.72;
  if(uKind==1&&an.z<.5&&!cap) ao*=mix(.4,1.,smoothstep(.0,.6,vW.z));
  if(uKind==6) ao*=mix(.6,1.,smoothstep(.02,.5,vW.z));
  float alpha=1.;
  if(uKind==3&&uBlood>0.){ float ch=smoothstep(.34,.0,length((vL.yz-vec2(0.,1.36))*vec2(1.2,.8)))*step(0.,vL.x)*step(.2,uBlood); float b=nz(vL.yz*1.1+vL.x*.7+uBlood*7.3).g*.65+nz(vL.xz*3.1+uBlood*3.).r*.4+ch*.14; float k=smoothstep(.69-uBlood*.18,.79-uBlood*.16,b)*(m==31?.25:1.); alb=mix(alb,vec3(.05,.008,.006)*(.6+n3.g*.7),k*.88); gloss=mix(gloss,.6,k*.6); spec=mix(spec,.07,k); alb*=1.-.4*smoothstep(.48,.75,n1.g+n2.b*.2)*min(1.,uBlood*3.); }
  if(uKind==5){ vec2 q=vL.xy; float r=length(q); float e=nz(q*.33+vC.xy*13.).r*.75+nz(q*1.4+vC.yx*7.).g*.45; float sp=smoothstep(.7,.76,nz(q*.9+vC.xy*3.).b*.55+nz(q*3.3+vC.yx).g*.45)*smoothstep(1.,.55,r); alpha=max(smoothstep(.0,.07,(1.-r*1.25)*.85-e*.72+.16),sp)*vC.z; if(alpha<.02) discard; float th=smoothstep(.0,.35,(1.-r*1.25)*.85-e*.72+.1); alb=mix(vec3(.075,.012,.008),vec3(.04,.004,.004),th)*(.75+n3.r*.4); gloss=mix(.4,.93,th); spec=mix(.03,.2,th); N=normalize(vec3((n3.rg-.5)*.12,1.)); }

  // 조명
  float ndl=max(dot(N,uSunDir),0.), exq=mix(5.,150.,gloss*gloss);
  float sh=ndl>0.||uKind==3?shadow(uSunMap,uSunVP*vec4(W+N0*.035,1.),.0009,.0007):0.; // 해를 등진 면은 찾아볼 필요가 없다
  float inn=vIn; float win=uKind==3||uKind==4||uKind==5?gm.g:gm.g; vec3 sky=uAmb*mix(vec3(.5,.47,.42),vec3(1.12),N.z*.5+.5), ind=uAmbIn*(.68+1.75*win)*(.72+.28*N.z);
  vec3 L=mix(sky,ind,inn)*ao+uSunCol*ndl*sh*mix(1.,ao,.35); vec3 S=uSunCol*sh*pow(max(dot(N,normalize(uSunDir+V)),0.),exq)*spec*(1.+gloss*3.)*(ndl>0.?1.:0.);
  if(uFlashI>0.){ vec3 l=uFlashPos-W; float dd=length(l); l/=dd; float c=dot(-l,uFlashDir);
    // 손전등: 밝은 심, 고르지 않은 테두리, 약한 번짐
    float ang=1.-c, cone=smoothstep(.135,.03,ang)*.62+smoothstep(.04,.0,ang)*.8+smoothstep(.42,.1,ang)*.06; cone*=.95+.05*sin(sqrt(max(ang,0.))*70.);
    if(cone>.002){ float fs=shadow(uFlashMap,uFlashVP*vec4(W+N0*.03,1.),.0012,.0011); float at=uFlashI/(1.+dd*dd*.03)*smoothstep(20.,10.,dd);
      float nl=max(dot(N,l),0.)*.88+.12*ao; vec3 fc=mix(vec3(1.,.68,.36),vec3(1.,.87,.62),smoothstep(.0,.9,cone))*cone*at*fs; L+=fc*nl; S+=fc*pow(max(dot(N,normalize(l+V)),0.),exq)*spec*2.5; } }
  // 라이트 마스크에서 모든 점광원을 한 번에 읽는다. 벽에 막힌 빛은 마스크에 이미 빠져 있다
  vec3 pt=vec3(0.); { vec2 lq=(W.xy+N0.xy*.14-uLM.xy)*uLM.z*.5+.5; vec4 b=texture(uLB,lq); if(b.w>.0005){ pt=texture(uLA,lq).rgb*uLM.w*exp(-max(W.z-2.8,0.)*.5); vec3 l=normalize(b.xyz/b.w*2.-1.); L+=pt*(max(dot(N,l),0.)*.9+.12)*mix(1.,ao,.7); S+=pt*pow(max(dot(N,normalize(l+V)),0.),exq)*spec*(1.+gloss*2.); } }
  vec3 col=alb*L+S+emit;
  float fr=pow(1.-max(dot(N,V),0.),4.); if(spec>.1) col+=mix(uAmb,uAmbIn*.4,inn)*(spec*.35+fr*gloss)*.9;
#if Q>0
  // 고인 물은 거울처럼, 젖은 아스팔트는 흐릿하게 되비친다
  if(uMirK.z>0.&&gnd&&m==1&&pool+damp>.03){ vec2 sp=gl_FragCoord.xy*uMirK.xy+(rip*.014+(n2.ga-.5)*.006+(n3.rg-.5)*damp*.03); vec4 r0=textureLod(uMir,sp,.25); vec3 rf=r0.rgb; float solid=r0.a; rf*=rf; if(pool<.98){ vec4 bl=vec4(0.); for(int i=0;i<4;i++){ vec4 t=textureLod(uMir,sp+vec2((fract(d*7.+float(i)*.37)-.5)*.014,(float(i)+d-2.)*.016),1.6); bl+=vec4(t.rgb*t.rgb,t.a); } rf=mix(bl.rgb*.25,rf,pool); solid=mix(bl.a*.25,solid,pool); } rf*=2.*mix(.35+nz(vW.xy*.05+uTime*.002).g*.6,1.,solid); float k=uMirK.z*(pool*(.4+.45*fr)+damp*.13)*mix(.6,1.,solid); col=mix(col,rf,k); S+=rf*k*.55; }
#endif
  if(uKind==3){ float rim=pow(1.-max(dot(N,V),0.),2.6); col+=rim*(uAmb*.55+uAmbIn*.28+uSunCol*sh*.22+pt*.16+vec3(.022,.032,.048))*(.25+.75*max(N.z,0.))*mix(.5,1.,min(1.,dot(alb,vec3(2.)))); } // 어두워도 윤곽은 읽히게
  col+=uHit*vec3(.16,.03,.02);
  // 플레이어 시야 밖은 어둡고 색이 빠진다. 경계는 거리에 따라 부드럽게
  vec2 q=W.xy-uPlayer.xy; float dist=length(q), ga=atan(q.y,q.x)/6.2831853+.5, un=0.;
  if(dist>.5) for(int i=-VT;i<=VT;i++){ float vr=texture(uVis,vec2(ga+float(i)*.009/float(max(VT,1)),.5)).r; un+=smoothstep(vr+.1,vr+.9,dist); } un*=(1./float(VT*2+1))*(1.-.75*smoothstep(2.2,2.9,vW.z)); un*=1.-.5*inn*uPlayer.z; if(uKind==3) un*=.3;
  un=max(un,smoothstep(uViewR,uViewR+6.,dist)*.85);
  col=mix(col,vec3(dot(col,vec3(.3,.59,.11)))*vec3(.8,.9,1.06),un*.6)*(1.-.42*un);
  // 땅안개
  float fo=nz(vW.xy*.018+vec2(uTime*.004,uTime*.0025)).r*1.05;
  float fg=uFog*(.2+fo*.9)*exp(-max(vW.z,0.)*.7)*(1.-inn*.85)*mix(.18,1.,smoothstep(3.,14.,dist)); fg=clamp(fg+smoothstep(15.,34.,dist)*min(1.,uFog*1.6+.25)*(1.-inn*.5),0.,.94);
  col=mix(col,uFogCol+L*uFogCol*.35,fg);
  col*=1.18; col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14);
  // 불투명한 면의 알파에는 번질 만큼의 세기를 적는다 (등, 불꽃, 젖은 반사)
  if(uKind!=5) alpha=m==12?1.:clamp(max(dot(S,vec3(.33))*.5-.05,0.)+dot(emit,vec3(.3)),0.,.75);
  o=vec4(pow(clamp(col,0.,1.),vec3(.4545))+(d-.5)/255.,uKind==5?alpha:alpha+(d-.5)/255.); // 8비트 색 단계가 줄무늬로 보이지 않게 흩뜨린다
}`;

/** 물에 비칠 장면. 작은 화면에 그리므로 무늬는 빼고 색·빛만 남긴다 */
export const FS_MIRROR = HEAD + `in vec3 vW, vN, vC, vL; flat in int vMat; in float vIn; out vec4 o; uniform sampler2D uSign, uLA; uniform vec4 uLM; uniform vec3 uSunDir, uSunCol, uAmb; uniform float uGlow, uStyle;
void main(){ if(vW.z<.03) discard; vec3 N=normalize(vN), alb=vC*.8, e=vec3(0.); vec3 L=uAmb*(.8+.3*N.z)+uSunCol*max(dot(N,uSunDir),0.)*.8; vec2 lq=(vW.xy+N.xy*.2-uLM.xy)*uLM.z*.5+.5; L+=texture(uLA,lq).rgb*uLM.w*.55*exp(-max(vW.z-2.8,0.)*.5);
 if(vMat==16){ alb=texture(uSign,vC.rg).rgb; e=(alb*1.7+alb*alb*1.4)/(1.+dot(alb,vec3(1.1)))*uGlow; alb*=.5; } else if(vMat==12) e=vC*2.4; else if(vMat==10){ alb*=.4; e=(uStyle>9.5?vec3(.78,.9,.84):vec3(1.,.6,.24))*uGlow; }
 o=vec4(sqrt(clamp((alb*L+e)*.5,0.,1.)),1.); }`;

export const VS_FLAT = HEAD + `
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aCol; layout(location=2) in float aSize; uniform mat4 uVP; uniform float uPx; out vec4 vC;
void main(){ vC=aCol; gl_Position=uVP*vec4(aPos,1.); gl_PointSize=max(1.,aSize*uPx/gl_Position.w); }`;
export const FS_FLAT = HEAD + `in vec4 vC; uniform int uPt; out vec4 o; void main(){ float a=vC.a; if(uPt==1){ float r=length(gl_PointCoord-.5)*2.; a*=smoothstep(1.,.35,r); } if(a<.004) discard; o=vec4(vC.rgb,a); }`;

export const VS_POST = HEAD + 'out vec2 uv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=p; gl_Position=vec4(p*2.-1.,0.,1.); }';
/** 라이트 마스크: 위에서 본 동네에 점광원을 더해 그린다 */
export const VS_LIGHT = HEAD + 'layout(location=0) in vec3 aPos; uniform vec4 uLM; out vec2 p; void main(){ p=aPos.xy; gl_Position=vec4((aPos.xy-uLM.xy)*uLM.z,0.,1.); }';
export const FS_LIGHT = HEAD + 'in vec2 p; layout(location=0) out vec4 o; layout(location=1) out vec4 o2; uniform vec4 uL, uLM; uniform vec3 uC; void main(){ vec3 l=vec3(uL.xy-p,uL.z-.6); float d=length(l), a=max(0.,1.-d/uL.w); a*=a/uLM.w; float w=dot(uC,vec3(.4,.4,.2))*a; o=vec4(uC*a,1.); o2=vec4((l/d*.5+.5)*w,w); }';
/** 1/4 크기에서 빛나는 것(장면 알파)만 남긴다 */
export const FS_BRIGHT = HEAD + 'in vec2 uv; out vec4 o; uniform sampler2D uTex; void main(){ vec2 t=1./vec2(textureSize(uTex,0)); vec4 a=texture(uTex,uv+t),b=texture(uTex,uv-t),c=texture(uTex,uv+vec2(t.x,-t.y)),d=texture(uTex,uv+vec2(-t.x,t.y)); o=vec4((a.rgb*a.a+b.rgb*b.a+c.rgb*c.a+d.rgb*d.a)*.25,1.); }';
/** 화면 공간 차폐 (높음 전용, 반 해상도) */
export const FS_AO = HEAD + `
in vec2 uv; out vec4 o; uniform sampler2D uDepth; uniform vec4 uProj; // near, far, tan, asp
float lz(vec2 p){ float z=texture(uDepth,p).r*2.-1.; return 2.*uProj.x*uProj.y/(uProj.y+uProj.x-z*(uProj.y-uProj.x)); }
vec3 vp(vec2 p){ float z=lz(p); return vec3((p*2.-1.)*vec2(uProj.w,1.)*uProj.z*z,-z); }
void main(){ vec3 P=vp(uv), N=normalize(cross(dFdx(P),dFdy(P))); float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832, s=0.; float R=.42/(uProj.z*-P.z)*.5;
  for(int i=0;i<10;i++){ float t=a+float(i)*2.39996, r=R*sqrt((float(i)+.6)/10.); vec3 v=vp(uv+vec2(cos(t)/uProj.w,sin(t))*r)-P; float d=length(v); s+=max(0.,dot(N,v)/max(d,.001)-.12)*smoothstep(.75,.2,d); }
  o=vec4(clamp(1.-s*.22,0.,1.)); }`;
export const FS_POST = (Q) => HEAD + `#define Q ${Q}
in vec2 uv; out vec4 o; uniform sampler2D uTex, uBloom, uAo; uniform vec2 uRes; uniform float uTime,uNight,uHurt,uTired,uLow,uFadeK,uRain,uAsp,uFx,uSat; uniform vec3 uLift,uGam,uGain;
float h(vec2 p){ return fract(52.9829189*fract(dot(p+fract(uTime*7.13)*vec2(47.,17.),vec2(.06711056,.00583715)))); }
void main(){
  vec2 c=uv-.5; vec3 col=texture(uTex,uv).rgb;
#if Q>0
  if(uFx>.5){ vec2 t=1./uRes; vec3 n=texture(uTex,uv+vec2(t.x,0.)).rgb+texture(uTex,uv-vec2(t.x,0.)).rgb+texture(uTex,uv+vec2(0.,t.y)).rgb+texture(uTex,uv-vec2(0.,t.y)).rgb; col=max(col+clamp((col*4.-n)*.11,-.06,.06),0.); // 약한 선명도
    vec3 bl=textureLod(uBloom,uv,0.).rgb*.3+textureLod(uBloom,uv,2.).rgb*.35+textureLod(uBloom,uv,3.6).rgb*.5; col=1.-(1.-col)*(1.-min(bl*.8,.9)); }
  if(uHurt>.01){ vec2 k=c*dot(c,c)*uHurt*.02; col.r=texture(uTex,uv+k).r; col.b=texture(uTex,uv-k).b; }
#endif
#if Q>1
  if(uFx>.5){ vec2 t=2./uRes; float a=0.; for(int y=-1;y<=1;y+=2) for(int x=-1;x<=1;x+=2) a+=texture(uAo,uv+vec2(x,y)*t).r; col*=mix(vec3(1.),vec3(a/4.),.85); }
#endif
  // 색 보정: lift/gamma/gain. 장소와 시각에 따라 render.js가 섞어 준다. 대비는 S자로
  float g=dot(col,vec3(.3,.59,.11)); col=mix(vec3(g),col,uSat*(1.-uLow*.55));
  col=pow(max(col*uGain+uLift*(1.-col),0.),1./uGam);
  col=mix(col,col*col*(3.-2.*col),.38);
  vec2 v=c*vec2(mix(1.,uAsp,.35),1.); float r=length(v);
  col*=1.-smoothstep(.3,.98,r)*mix(.6,.74,uNight); col*=1.-uTired*smoothstep(.42-.2*uTired,.72-.2*uTired,r)*.93;
  col=mix(col,vec3(.2,.012,.01),clamp(uHurt*smoothstep(.2,.75,r),0.,.8));
  col+=(h(gl_FragCoord.xy)-.5)*.028*(1.-.6*g); col*=1.-uFadeK;
  o=vec4(col,1.); }`;
