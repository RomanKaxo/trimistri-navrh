/* Vzorník stěrek: návštěvník vybere místnost, techniku a odstín a stěrka se "natáhne" na stěnu a může ji poslat jako poptávku.
   Místnosti jsou vlastní 3D rendery (Blender): stěna je maska + ozáření z renderu. Stěrka se kreslí ve WebGL:
   1) materiál techniky se upeče do map v metrech stěny (vzornik-materialy.js), jen při změně volby,
   2) světelný průchod spočítá odraz (GGX, Smith, Fresnel) pro kameru daného pohledu, okno, slunce a lampy scény,
   3) výsledek se složí s renderem místnosti. Betonová stěrka běží původním kódem, aby vypadala stejně.
   Bez WebGL zůstane statický obrázek. Inicializace až při přiblížení sekce. */
(() => {
  'use strict';
  const root = document.querySelector('[data-vzornik]');
  if (!root) return;
  const MAT = window.TM_VZ_MAT;

  const IMG = 'assets/img/vzornik/';
  /* Rohy stěny v obrázku (0–1, y dolů: levý horní, pravý horní, pravý dolní, levý dolní) a rozměr stěny v metrech.
     Hodnoty vrací render (rooms.py) pro kameru dané místnosti. */
  const ROOMS = {
    obyvak: { name: 'Obývací pokoj', corners: [[0.14565, 0.19807], [0.88211, 0.16624], [0.87395, 0.72779], [0.15243, 0.70039]], size: [5.4, 2.75] },
    loznice: { name: 'Ložnice', corners: [[0.19604, 0.20546], [0.80432, 0.18205], [0.79647, 0.70945], [0.20324, 0.68878]], size: [4.6, 2.7] },
    kuchyn: { name: 'Kuchyň', corners: [[0.10157, 0.13669], [0.93416, 0.09545], [0.91433, 0.79316], [0.11768, 0.7525]], size: [4.8, 2.7] },
    krb: { name: 'Krb', corners: [[0.33841, 0.16944], [0.66341, 0.1548], [0.66035, 0.74474], [0.3413, 0.73209]], size: [2.2, 2.75] },
    koupelna: { name: 'Koupelna', corners: [[0.21516, 0.15222], [0.80915, 0.12664], [0.79379, 0.78496], [0.22825, 0.75991]], size: [3.4, 2.6] }
  };
  /* rohy stěny pro boční pohledy (rooms-views.py, YAW -20 a +20) */
  const VIEW_CORNERS = {"zleva": {"krb": [[0.32869, 0.14308], [0.64726, 0.17856], [0.6447, 0.7242], [0.33202, 0.75485]], "obyvak": [[0.07635, 0.13743], [0.81052, 0.21597], [0.80497, 0.68493], [0.08625, 0.75248]], "loznice": [[0.14635, 0.15529], [0.75371, 0.22136], [0.74807, 0.67468], [0.15633, 0.73298]], "kuchyn": [[0.00991, 0.05732], [0.84516, 0.15896], [0.83219, 0.73035], [0.03465, 0.83038]], "koupelna": [[0.16558, 0.08768], [0.75047, 0.1791], [0.73995, 0.73338], [0.18408, 0.82273]]}, "zprava": {"krb": [[0.36435, 0.19112], [0.66047, 0.12789], [0.65721, 0.76794], [0.3666, 0.71332]], "obyvak": [[0.22789, 0.23854], [0.92802, 0.09499], [0.91675, 0.78865], [0.23232, 0.66539]], "loznice": [[0.26203, 0.24041], [0.82892, 0.12928], [0.81886, 0.75573], [0.2669, 0.65775]], "kuchyn": [[0.19968, 0.18723], [1.00231, -0.00061], [0.97333, 0.88619], [0.20987, 0.70204]], "koupelna": [[0.27809, 0.19629], [0.84741, 0.05173], [0.82641, 0.85719], [0.28685, 0.71629]]}};
  /* Scéna z Blenderu (rooms.py, rooms-views.py): kamera a její cíl, okno v levé stěně (y0, y1, z0, z1), směr letu
     slunečních paprsků, ozáření sluncem v jednotkách renderu (sunI = síla slunce / π) a lampy. Souřadnice Blenderu: stěna je v rovině y = 0, místnost je v y < 0, z je výška. */
  const SCENE = {
    obyvak: { cam: [0.55, -4.9, 1.3], tgt: [0.05, 0, 1.12], win: [-0.5, -2.3, 0.55, 2.35], sun: [0.6, 0.62, -0.36], sunI: 1.08, lamps: [[2.05, -0.45, 1.55]], lampI: 0.12 },
    loznice: { cam: [0.55, -4.85, 1.3], tgt: [0.1, 0, 1.08], win: [-0.4, -1.9, 0.6, 2.35], sun: [0.62, 0.6, -0.4], sunI: 0.89, lamps: [[-1.3, -0.25, 0.84], [1.7, -0.25, 0.84]], lampI: 0.06 },
    kuchyn: { cam: [0.45, -3.9, 1.4], tgt: [0.05, 0, 1.15], win: [-0.7, -2.2, 0.95, 2.3], sun: [0.6, 0.65, -0.3], sunI: 0.95, lamps: [[-0.35, -0.25, 1.55]], lampI: 0.16 },
    krb: { cam: [0.5, -4.7, 1.3], tgt: [0.02, 0, 1.15], win: [-0.5, -2.2, 0.55, 2.35], sun: [0.6, 0.62, -0.36], sunI: 1.02, lamps: [[-1.55, -0.2, 1.46]], lampI: 0.1 },
    koupelna: { cam: [0.25, -3.25, 1.35], tgt: [0, 0, 1.15], win: [-0.6, -1.6, 1.3, 2.3], sun: [0.6, 0.55, -0.45], sunI: 0.89, lamps: [[-0.45, -0.6, 2.5]], lampI: 0.3 }
  };

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const form = root.querySelector('[data-vzornik-form]');
  const canvas = root.querySelector('[data-vzornik-canvas]');
  const detail = root.querySelector('[data-vzornik-detail]');
  const stage = root.querySelector('[data-vzornik-stage]');
  const summary = root.querySelector('[data-vzornik-summary]');
  const techDesc = root.querySelector('[data-vzornik-tech-desc]');
  const cta = root.querySelector('[data-vzornik-cta]');
  if (!form || !canvas || !stage) return;
  const perf = { cache: {hits: 0, misses: 0, evictions: 0}, init: 0, first: 0, bake: 0, light: 0, gpu: 0, gpuLog: [], compile: {}, frames: 0, frameMs: 0 };
  /* pro testy a měření: stav, časy a nastavení směru světla v detailu */
  window.__vzornik = { perf, get state() { return { current, mat, env, reveal, lightBusy: !!lraf, pending: !!(want || running || tRaf || tTime || workerPending), rendererCount: workerViews.size, lite: lite.on }; }, light(x, y) { Lc = [x, y]; Lt = [x, y]; drawDetail(); } };

  const VERT = 'attribute vec2 a;varying vec2 vUv;void main(){vUv=a*.5+.5;gl_Position=vec4(a,0.,1.);}';
  const NOISE = `
float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}`;
  const TONE = `
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
vec3 srgb(vec3 c){return pow(clamp(c,0.,1.),vec3(1./2.2));}
vec3 shoulder(vec3 x){return mix(x,.82+(x-.82)/(1.+(x-.82)*4.),step(.82,x));}`;

  /* Betonová stěrka: původní kód vzhledu i světla beze změny (rozhodnutí majitelů: nechat, jak je).
     Jediný rozdíl: směr světla uL je parametr, v detailu ho lze posouvat; výchozí hodnota je původní. */
  const FRAG_BETON = `
#extension GL_OES_standard_derivatives : enable
precision highp float;
uniform vec2 uRes; uniform float uMode;
uniform sampler2D uPlate, uMask, uPh0;
uniform mat3 uH; uniform vec2 uWall;
uniform float uSeed,uFine;
uniform vec3 uCol,uL;
${NOISE}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*noise(p);p=p*2.03+vec2(17.1,9.2);a*=.5;}return v;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
/* tahy hladítkem: v každé buňce jiný směr, buňky se měkce prolínají */
float strokes(vec2 p,float sc,float len){
 vec2 g=floor(p*sc);float acc=0.,ws=0.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
  vec2 c=g+vec2(float(i),float(j));vec2 cp=(c+vec2(hash(c),hash(c+7.1)))/sc;
  float d=length(p-cp)*sc;float w=exp(-d*d*1.7);
  vec2 q=rot(hash(c+3.3)*3.1416)*(p-cp)*sc;
  float bow=q.x*q.x*.35;
  acc+=noise(vec2(q.x*1.3,(q.y+bow)*len)+c*13.)*w;ws+=w;}
 return acc/ws;}
/* struktura z fotek vlastních realizací: náhodné výřezy se měkce prolínají, aby se neopakoval vzor */
float foto(sampler2D s,vec2 uv){
 vec2 g=floor(uv*2.),f=fract(uv*2.);float v=0.,ww=0.;
 for(int j=0;j<2;j++)for(int i=0;i<2;i++){
  vec2 o=vec2(float(i),float(j)),c=g+o,d=f-o;
  vec2 k=smoothstep(.15,.85,1.-abs(d));float w=k.x*k.y;
  vec2 off=.32+.36*vec2(hash(c+uSeed),hash(c+5.7));
  v+=(texture2D(s,off+d*.31).r-.5)*w;ww+=w*w;}
 return v/sqrt(max(ww,.0001));}
vec3 surf(vec2 p,vec3 b,out float gl,out float h){
 float c1=fbm(p*1.2+uSeed),c2=fbm(p*4.5+3.),st=strokes(p,2.4,9.),gr=noise(p*420.);
 float v=(c1-.5)*.85+(c2-.5)*.45+(st-.5)*.55;
 float burn=smoothstep(.62,.8,strokes(p+5.,1.6,12.));v-=burn*.18;
 vec2 pc=p*170.;vec2 pf=fract(pc)-.5;
 float pr=step(.985,hash(floor(pc)))*(1.-smoothstep(.1,.3,length(pf)))*step(.45,c2)*uFine;
 vec3 col=b*(1.+v*.7)*(1.+(gr-.5)*.07*uFine);col*=1.-pr*.35;
 gl=.04;
 float f=foto(uPh0,p/.9),soft=fbm(p*1.3+uSeed)-.5;
 col=mix(col,b*(1.+soft*.35),.7)*(1.+f*.5);h=f*.5*.18;
 float cl=fbm(p*1.15+uSeed*2.)-.5,s2=strokes(p+8.,2.,7.)-.5;col*=1.+cl*.6+s2*.35;h*=1.4;
 return col;}
${TONE}
void main(){
 vec2 uv=gl_FragCoord.xy/uRes;uv.y=1.-uv.y;
 vec2 wuv;vec2 p;float m=1.;vec3 E=vec3(1.);vec3 plate=vec3(0.);
 if(uMode<.5){
  vec3 w=uH*vec3(uv,1.);wuv=w.xy/w.z;
  plate=texture2D(uPlate,uv).rgb;m=texture2D(uMask,uv).r;
  E=lin(plate)/.5;
  p=vec2(wuv.x*uWall.x,(1.-wuv.y)*uWall.y);
 }else{
  wuv=uv;p=vec2(uv.x,1.-uv.y)*vec2(uRes.x/uRes.y,1.)*.34+vec2(1.7,.9);
  E=vec3(1.04-uv.y*.16-uv.x*.08);
 }
 float g1,h1,gx,hx,gy,hy;
 vec3 cur=lin(uCol);
 vec3 c1=surf(p,cur,g1,h1);
 vec3 n=vec3(0.,0.,1.);
 if(uMode>.5){
  float e=.0015;
  surf(p+vec2(e,0.),cur,gx,hx);surf(p+vec2(0.,e),cur,gy,hy);
  n=normalize(vec3((h1-hx)*9.,(h1-hy)*9.,1.));
 }else{
  n=normalize(vec3(-dFdx(h1)*.5,-dFdy(h1)*.5,1.));
 }
 vec3 L=normalize(uL);
 float rel=clamp(dot(n,L)/L.z,.62,1.3);
 vec3 col=c1*rel;float gl=g1;
 float lum=dot(E,vec3(.3,.55,.15));
 vec3 H=normalize(L+vec3(0.,0.,1.));
 float spec=pow(max(dot(n,H),0.),uMode<.5?60.:90.)*gl;
 float sheen=gl*smoothstep(.3,1.8,lum)*(uMode<.5?.32:.14);
 vec3 o=col*E+(spec*.35+sheen)*E*mix(vec3(1.),col*1.6,.25);
 o=srgb(shoulder(o));
 if(uMode<.5)o=mix(plate,o,m);
 o+=(hash(gl_FragCoord.xy)-.5)*.012;
 gl_FragColor=vec4(o,1.);
}`;

  /* Světelný průchod: společný pro všechny nové techniky. Čte upečené mapy (uT0 barva + drsnost, uT1 sklon + výška + dutiny,
     uT2 kov + anizotropie + lak). Jednotky: E = ozáření tak, že bílá matná plocha má jas E. */
  const LIGHT = `
precision highp float;
uniform vec2 uRes;
uniform sampler2D uT0,uT1,uT2;
uniform float uHR,uNS,uCoatR,uMetOn,uF0,uStep,uRefl;
uniform vec3 uMetA,uMetB,uEnvG;
${TONE}
float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float lum(vec3 c){return dot(c,vec3(.3,.55,.15));}
/* GGX s anizotropií a Smithovým stíněním: vrací D*Vis*(n·l); vh = v·h pro Fresnel, nh = n·h */
float ggx(vec3 N,vec3 V,vec3 L,vec3 T,vec3 B,float at,float ab,out float vh,out float nh){
 vec3 H=normalize(V+L);nh=max(dot(N,H),0.);float nl=max(dot(N,L),0.),nv=max(dot(N,V),.02);
 vh=max(dot(V,H),0.);float th=dot(T,H),bh=dot(B,H);
 float d=th*th/(at*at)+bh*bh/(ab*ab)+nh*nh,a2=at*ab;
 float D=1./(3.14159*a2*d*d);
 float G=.5/(nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2)+1e-5);
 return D*G*nl;}
vec3 fres(vec3 F0,float vh){return F0+(1.-F0)*pow(1.-vh,5.);}
float fresc(float vh){return .04+.96*pow(1.-vh,5.);}
/* odraz okolí pro danou drsnost (aproximace předintegrované BRDF) */
vec3 envBRDF(vec3 F0,float r,float nv){vec4 c0=vec4(-1.,-.0275,-.572,.022),c1=vec4(1.,.0425,1.04,-.04);vec4 q=r*c0+c1;
 float a=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y;vec2 ab=vec2(-1.04,1.04)*a+q.zw;return F0*ab.x+ab.y;}
float box(float x,float a,float b,float s){return smoothstep(a-s,a+s,x)*(1.-smoothstep(b-s,b+s,x));}
`;
  const LIGHT_ROOM = LIGHT + `
uniform sampler2D uPlate,uMask;
uniform mat3 uH;uniform vec2 uWall;uniform vec3 uCam;
uniform vec4 uWin;uniform vec3 uWinL,uWinM,uSunD,uSunE;
uniform vec4 uPL[4];uniform vec3 uPLc[4];
uniform float uBias,uEve,uCap;
void main(){
 vec2 uv=gl_FragCoord.xy/uRes;uv.y=1.-uv.y;
 vec3 plate=texture2D(uPlate,uv).rgb;float m=texture2D(uMask,uv).r;
 vec3 w=uH*vec3(uv,1.);vec2 t=vec2(w.x/w.z,1.-w.y/w.z);
 vec4 a0=texture2D(uT0,t,uBias),a1=texture2D(uT1,t,uBias),a2=texture2D(uT2,t,uBias);
 vec3 P=vec3(t*uWall,0.);
 /* hlavní směr světla pro stín reliéfu: slunce ve své skvrně, jinak střed okna, večer bližší stropní bodovka */
 vec3 wc=vec3(0.,(uWin.z+uWin.w)*.5,(uWin.x+uWin.y)*.5);
 float tS=P.x/max(-uSunD.x,1e-3);vec2 hs=vec2(P.y+tS*uSunD.y,tS*uSunD.z);
 float sunP=box(hs.x,uWin.z,uWin.w,.03)*box(hs.y,uWin.x,uWin.y,.03);
 vec3 sp0=P.x<uWall.x*.5?uPL[0].xyz:uPL[1].xyz;
 vec3 Ld=normalize(mix(mix(normalize(wc-P),uSunD,sunP*step(.3,lum(uSunE))),normalize(sp0-P),uEve));
 float ll=max(length(Ld.xy),1e-3);vec2 dT=Ld.xy/ll/uWall;float tanE=Ld.z/ll;
 float h0=(a1.b-.5)*uHR,occ=0.;
 for(int i=1;i<=6;i++){float sd=uStep*float(i)*(1.+.25*float(i));
  float hh=(texture2D(uT1,t+dT*sd,uBias).b-.5)*uHR;
  occ=max(occ,(hh-h0-sd*1000.*tanE)/(sd*250.+.04));}
 float shd=1.-clamp(occ,0.,1.)*.85;
 vec3 o=plate;
 if(m>.004){
  /* ozáření z renderu: jas i barva světla v daném místě stěny */
  vec3 E=lin(plate)/.5;float lE=max(lum(E),1e-4);vec3 ch=E/lE;
  vec3 base=a0.rgb*a0.rgb;float rough=a0.a;
  vec2 se=a1.rg*2.-1.;vec3 N=normalize(vec3(se*abs(se)*uNS,1.));
  float cav=a1.a,metal=a2.r,coat=a2.a;vec2 an=a2.gb*2.-1.;float as=min(length(an),1.);
  vec3 Tg=as>.03?vec3(an/as,0.):vec3(1.,0.,0.);
  Tg=normalize(Tg-N*dot(N,Tg));vec3 Bt=cross(N,Tg);
  float al=max(rough*rough,.012),asp=sqrt(1.-.85*as),at=al*asp,ab=al/asp;
  vec3 V=normalize(uCam-P);float nv=max(dot(N,V),.02);
  vec3 F0=mix(vec3(uF0),mix(base,uMetA,uMetOn),metal),F0b=mix(vec3(uF0),mix(base,uMetB,uMetOn),metal);
  vec3 kd=base*(1.-metal);
  float ca=max(uCoatR*uCoatR,.004),vh,nh;
  /* okno jako plošné světlo: 3 x 3 reprezentativní body, lalok rozšířený o jejich rozteč */
  float wk=lum(uWinL),ew=0.,dw=0.;vec3 sw=vec3(0.);
  vec2 wsz=vec2(uWin.w-uWin.z,uWin.y-uWin.x);float dA=wsz.x*wsz.y/9.;
  for(int j=0;j<3;j++)for(int i=0;i<3;i++){
   vec3 l=vec3(0.,uWin.z+wsz.x*(float(j)+.5)/3.,uWin.x+wsz.y*(float(i)+.5)/3.)-P;
   float d2=dot(l,l),d=sqrt(d2);l/=d;
   float Lw=wk*max(-l.x,0.)*dA/d2/3.14159;
   ew+=Lw*max(l.z,0.);dw+=Lw*max(dot(N,l),0.);
   float aw=.42*sqrt(dA)/d;
   float g=ggx(N,V,l,Tg,Bt,sqrt(at*at+aw*aw),sqrt(ab*ab+aw*aw),vh,nh);
   sw+=Lw*3.14159*g*fres(mix(F0b,F0,smoothstep(.8,.97,nh)),vh);}
  /* slunce: jen ve skvrně, kam okno pouští přímé paprsky */
  float sk=lum(uSunE)*sunP,es=sk*max(uSunD.z,0.),ds=sk*max(dot(N,uSunD),0.);
  float g=ggx(N,V,uSunD,Tg,Bt,at,ab,vh,nh);vec3 ss=sk*3.14159*g*fres(mix(F0b,F0,smoothstep(.8,.97,nh)),vh);
  float cs=sk*3.14159*ggx(N,V,uSunD,Tg,Bt,ca,ca,vh,nh)*fresc(vh);
  /* lampy a stropní bodovky */
  float el=0.,dl=0.,cl=0.;vec3 sl=vec3(0.);
  for(int i=0;i<4;i++){vec4 q=uPL[i];
   vec3 l=q.xyz-P;float d2=dot(l,l);l/=sqrt(d2);
   float cone=q.w>1.5?smoothstep(.68,.86,l.y):1.;
   float I=lum(uPLc[i])*step(.5,q.w)*cone/max(d2,.02);
   el+=I*max(l.z,0.);dl+=I*max(dot(N,l),0.);
   float aw=.05/sqrt(d2);
   g=ggx(N,V,l,Tg,Bt,sqrt(at*at+aw*aw),sqrt(ab*ab+aw*aw),vh,nh);sl+=I*3.14159*g*fres(mix(F0b,F0,smoothstep(.8,.97,nh)),vh);
   float cc=sqrt(ca*ca+aw*aw);cl+=I*3.14159*ggx(N,V,l,Tg,Bt,cc,cc,vh,nh)*fresc(vh);}
  /* Směrová složka nesmí přesáhnout ozáření z renderu: slunce nejvýš 90 %, okno a lampy nejvýš uCap zbytku.
     Zbytek je rozptýlené světlo místnosti. Barvu světla určuje render, takže rovná matná plocha vyjde stejně jako v renderu. */
  float ks=min(1.,.9*lE/max(es,1e-4));
  float eo=ew+el,ko=min(1.,uCap*max(lE-es*ks,0.)/max(eo,1e-4));
  float fk=clamp((es*ks+eo*ko)/lE,0.,.95);
  vec3 Ea=E*(1.-fk);
  float occK=shd*(1.-cav*mix(.3,.8,1.-Ld.z));
  vec3 dK=ch*(ds*ks+(dw+dl)*ko),sK=ch*(ss*ks+(sw+sl)*ko);
  vec3 Rc=reflect(-V,N);
  vec3 Lenv=Ea*(1.+dot(uEnvG,Rc));
  vec3 col=kd*(Ea*(1.-cav*.45)+dK*occK)+sK*occK+Lenv*envBRDF(F0,rough,nv)*(1.-cav*.5);
  /* lak nebo vosk: zrcadlový obraz okna (průsečík odraženého paprsku s rovinou okna), odlesky slunce a lamp */
  float tw=P.x/max(-Rc.x,1e-3);vec2 hw=vec2(P.y+tw*Rc.y,tw*Rc.z);
  float sg=tw*(ca*1.6+.012)+.01;
  vec3 cK=ch*(cs*ks+cl*ko)+uWinM*uRefl*box(hw.x,uWin.z,uWin.w,sg)*box(hw.y,uWin.x,uWin.y,sg)*step(0.,-Rc.x)*fresc(nv);
  float fcn=fresc(nv)*coat;
  col=col*(1.-fcn)+coat*cK+Lenv*fcn*(1.-uCoatR*.5);
  o=mix(plate,srgb(shoulder(col)),m);
 }
 o+=(hash(gl_FragCoord.xy)-.5)*.012;
 gl_FragColor=vec4(o,1.);
}`;
  /* Detail: výřez zblízka (34 cm, u štuku a Ottocenta větší, viz m.span), plošné světlo (softbox) ve směru uLdir, který sleduje kurzor nebo prst. */
  const LIGHT_DET = LIGHT + `
uniform vec2 uSpan;uniform vec3 uLdir;
void main(){
 vec2 t=gl_FragCoord.xy/uRes;
 vec4 a0=texture2D(uT0,t),a1=texture2D(uT1,t),a2=texture2D(uT2,t);
 vec3 P=vec3((t-.5)*uSpan,0.);
 vec3 Ld=normalize(uLdir*1.1-P);
 float ll=max(length(Ld.xy),1e-3);vec2 dT=Ld.xy/ll/uSpan;float tanE=Ld.z/ll;
 float h0=(a1.b-.5)*uHR,occ=0.;
 for(int i=1;i<=8;i++){float sd=uStep*float(i)*(1.+.08*float(i));
  float hh=(texture2D(uT1,t+dT*sd).b-.5)*uHR;
  occ=max(occ,(hh-h0-sd*1000.*tanE)/(sd*250.+.04));}
 float shd=1.-clamp(occ,0.,1.)*.85;
 vec3 E=vec3(1.04-(1.-t.y)*.16-t.x*.08);
 vec3 base=a0.rgb*a0.rgb;float rough=a0.a;
 vec2 se=a1.rg*2.-1.;vec3 N=normalize(vec3(se*abs(se)*uNS,1.));
 float cav=a1.a,metal=a2.r,coat=a2.a;vec2 an=a2.gb*2.-1.;float as=min(length(an),1.);
 vec3 Tg=as>.03?vec3(an/as,0.):vec3(1.,0.,0.);
 Tg=normalize(Tg-N*dot(N,Tg));vec3 Bt=cross(N,Tg);
 float al=max(rough*rough,.012),asp=sqrt(1.-.85*as),at=al*asp,ab=al/asp;
 vec3 V=normalize(vec3(0.,0.,.55)-P);float nv=max(dot(N,V),.02);
 vec3 F0=mix(vec3(uF0),mix(base,uMetA,uMetOn),metal),F0b=mix(vec3(uF0),mix(base,uMetB,uMetOn),metal);
 vec3 kd=base*(1.-metal);
 float ca=max(uCoatR*uCoatR,.004),vh,nh,nlw=max(Ld.z,.2);
 vec3 Ek=E*.62,Ea=E*.38;
 vec3 dif=Ek*max(dot(N,Ld),0.)/nlw;
 float aw=.12;
 float g=ggx(N,V,Ld,Tg,Bt,sqrt(at*at+aw*aw),sqrt(ab*ab+aw*aw),vh,nh);
 vec3 sp=Ek/nlw*3.14159*g*fres(mix(F0b,F0,smoothstep(.8,.97,nh)),vh);
 vec3 Rc=reflect(-V,N);
 float rho=.33,sg=ca*1.6+.02;
 float cw=smoothstep(cos(rho+sg),cos(max(rho-sg,0.)),dot(Rc,Ld));
 vec3 csp=Ek/(rho*rho*nlw)*cw*fresc(nv);
 float occK=shd*(1.-cav*mix(.3,.8,1.-Ld.z));
 vec3 Lenv=Ea*(1.+dot(uEnvG,Rc));
 vec3 col=kd*(Ea*(1.-cav*.45)+dif*occK)+sp*occK+Lenv*envBRDF(F0,rough,nv)*(1.-cav*.5);
 float fcn=fresc(nv)*coat;
 col=col*(1.-fcn)+coat*csp*(1.+(uRefl-1.)*.7)+Lenv*fcn*(1.-uCoatR*.5);
 vec3 o=srgb(shoulder(col));
 o+=(hash(gl_FragCoord.xy)-.5)*.012;
 gl_FragColor=vec4(o,1.);
}`;
  /* Složení na plátno: hotový snímek, při změně volby přejezd hladítka z předchozího snímku (bez přepočtu materiálu). */
  const BLIT = `
precision highp float;
uniform vec2 uRes;uniform sampler2D uPrev,uCur,uMask;uniform mat3 uH;uniform float uReveal,uSeed;
${NOISE}
void main(){
 vec2 uv=gl_FragCoord.xy/uRes;vec3 c=texture2D(uCur,uv).rgb;
 if(uReveal<.999){
  vec2 q=vec2(uv.x,1.-uv.y);vec3 w=uH*vec3(q,1.);vec2 wuv=w.xy/w.z;
  vec3 c0=texture2D(uPrev,uv).rgb;float m=texture2D(uMask,q).r;
  float front=wuv.x+(noise(wuv*vec2(3.,11.)+uSeed)-.5)*.14+sin(wuv.y*34.)*.012;
  float r=uReveal*1.3-.12;
  float cov=1.-smoothstep(r-.035,r,front);
  float wet=smoothstep(r-.16,r-.01,front)*cov;
  c=mix(c0,c,cov)*(1.-wet*.107*m);
 }
 gl_FragColor=vec4(c,1.);
}`;

  /* homografie: jednotkový čtverec -> čtyřúhelník (Heckbert), pak inverze = obraz -> stěna */
  function squareToQuad(q) {
    const [x0, y0] = q[0], [x1, y1] = q[1], [x2, y2] = q[2], [x3, y3] = q[3];
    const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
    const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    const den = dx1 * dy2 - dx2 * dy1;
    const g = (dx3 * dy2 - dx2 * dy3) / den, h = (dx1 * dy3 - dx3 * dy1) / den;
    return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
  }
  function inv3(m) {
    const [a, b, c, d, e, f, g, h, i] = m;
    const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
    const det = a * A + b * B + c * C;
    return [A, -(b * i - c * h), b * f - c * e, B, a * i - c * g, -(a * f - c * d), C, -(a * h - b * g), a * e - b * d].map(v => v / det);
  }
  const colMajor = m => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
  const hex = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const lin = c => c.map(v => Math.pow(v, 2.2));
  const mixc = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

  const workerEnabled = !window.__VZ_MAIN_GL && typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined';
  let compileGate = Promise.resolve(); /* řetěz překladů shaderů, jeden naráz */
  const imgs = {}, bitmaps = new WeakMap();
  /* Obrázek se načte jednou podle URL a sdílí se mezi voláními a oběma WebGL kontexty (každý si ho nahraje do vlastní textury jednou).
     Nepovedené načtení se z cache vyřadí, aby další výběr zkusil stažení znovu. */
  const decodedImages = new Map(); let decodedBytes = 0;
  const loadImg = src => {
    if (workerEnabled) return Promise.resolve({src: new URL(src, location.href).href});
    if (decodedImages.has(src)) { const e = decodedImages.get(src); decodedImages.delete(src); decodedImages.set(src, e); }
    return imgs[src] || (imgs[src] = new Promise((res, rej) => {
      const i = new Image(); i.decoding = 'async';
      i.onload = async () => {
        try { if (i.decode) await i.decode(); if (window.createImageBitmap) bitmaps.set(i, await createImageBitmap(i)); } catch (e) { /* HTMLImage fallback */ }
        const bytes = i.naturalWidth * i.naturalHeight * 4;
        decodedImages.set(src, bytes); decodedBytes += bytes;
        for (const [key, size] of decodedImages) { if (decodedBytes <= 64 * 1024 * 1024) break; if (key !== src) { delete imgs[key]; decodedImages.delete(key); decodedBytes -= size; } }
        res(i);
      };
      i.onerror = () => { delete imgs[src]; rej(new Error('obrázek ' + src)); }; i.src = src;
    }));
  };
  /* maska stěny je jen podle místnosti a pohledu, snímek podle místnosti, pohledu a světla: změna světla maskou nehne */
  const loadRoom = (id, light, view) => { const b = id + (view ? '-' + view : ''), k = b + (light ? '-' + light : ''); return Promise.all([loadImg(IMG + k + '.webp'), loadImg(IMG + b + '-maska.webp')]); };
  /* textura betonu se načítá, až když je beton vybraný (výchozí volba) */
  const loadBeton = () => loadImg(IMG + 'beton-foto.webp');
  const forceBake = +(new URLSearchParams(location.search).get('vzbake') || 0);
  /* ladicí náhled map a mezivýsledků (?vzdbg=1..10), jen pro kontrolu vzhledu a měření; běžně se do shaderu nic nepřidává */
  const dbg = +(new URLSearchParams(location.search).get('vzdbg') || 0);
  const DBG = ['', 'base', 'vec3(a1.rg,.5)', 'vec3(a1.b)', 'vec3(rough)', 'vec3(metal,coat,cav)', 'vec3(fk)', 'vec3(ko,ks,0.)', 'vec3(occK)', 'srgb(shoulder(sK*occK+coat*cK))'][dbg] || '';
  /* ?vzdbg=10: stejné světlo bez reliéfu (rovná normála, bez stínu a dutin), pro změření podílu reliéfu na jasu */
  const dbgSrc = src => dbg === 10 ? src.replace('vec3 N=normalize(vec3(se*abs(se)*uNS,1.));', 'vec3 N=vec3(0.,0.,1.);').replace('float cav=a1.a,', 'float cav=0.,').replace('float shd=1.-clamp(occ,0.,1.)*.85;', 'float shd=1.;') : (DBG ? src.replace('o=mix(plate,srgb(shoulder(col)),m);', 'o=mix(plate,' + DBG + ',m);').replace('vec3 o=srgb(shoulder(col));', 'float fk=.62,ko=1.,ks=1.;vec3 sK=sp,cK=csp;vec3 o=' + DBG + ';') : src);
  // GPU timings are asynchronous. Diagnostic URLs never force a GPU readback.
  /* Lehký režim pro slabou grafiku: když tři vykreslení po sobě (po dvou zahřívacích) trvají na grafice přes LITE_MS, pečou se mapy v poloviční šířce
     a plátno se zmenší; návrat až při dalším otevření stránky. Čas dává časovací dotaz (bez čekání, bez readPixels). ?vzlite=1 ho vynutí, ?vzlite=0 zakáže. */
  const LITE_MS = +(new URLSearchParams(location.search).get('vzlitems') || 150);
  const lite = { on: /[?&]vzlite=1/.test(location.search), off: /[?&]vzlite=0/.test(location.search), n: 0, slow: 0, big: false };

  /* ---------- WebGL: jeden kontext pro místnost (mode 0) a jeden pro detail (mode 1) ---------- */
  let renderWorker = null, workerPending = 0, rendererId = 0, messageId = 0;
  const workerCalls = new Map(), workerViews = new Map();
  function makeGL(cv, mode) {
    if (!workerEnabled) return makeMainGL(cv, mode);
    if (!renderWorker) {
      renderWorker = new Worker(new URL('assets/js/vzornik-render-worker.js' + location.search, location.href));
      renderWorker.onmessage = ({data: d}) => {
        if (d.event) {
          const view = workerViews.get(d.renderer);
          if (d.event === 'idle' && view) view.idle = true;
          else if (d.event === 'lite') enterLite();
          else if (d.event === 'lost' && view) view.canvas.dispatchEvent(new Event('webglcontextlost', {cancelable: true}));
          else if (d.event === 'restored' && view) view.canvas.dispatchEvent(new Event('webglcontextrestored'));
          else if (d.event === 'fatal') { lost = true; want = null; fail(new Error(d.error)); }
          return;
        }
        const call = workerCalls.get(d.id); if (!call) { d.bitmap?.close(); return; }
        workerCalls.delete(d.id); workerPending--;
        if (d.perf) Object.assign(perf, d.perf);
        if (d.bitmap) {
          // A stale render must never overwrite the selected material.
          if (call.generation === seq) {
            call.view.context.drawImage(d.bitmap, 0, 0, call.view.canvas.width, call.view.canvas.height);
          }
          d.bitmap.close();
        }
        if (d.error) { const e = new Error(d.error); e.stale = d.stale; call.reject(e); }
        else call.resolve(d.value);
      };
      renderWorker.onerror = e => {
        for (const c of workerCalls.values()) c.reject(new Error(e.message || 'worker renderer'));
        workerCalls.clear(); workerPending = 0; lost = true; want = null; fail(new Error('worker renderer'));
      };
    }
    for (const previous of workerViews.values()) if (previous.canvas === cv) previous.dispose?.();
    const view = {canvas: cv, context: cv.getContext('2d', {alpha: false}), idle: true};
    if (!view.context) return null;
    const renderer = ++rendererId; workerViews.set(renderer, view);
    const rpc = (op, args = [], generation = seq) => new Promise((resolve, reject) => {
      const id = ++messageId; workerCalls.set(id, {resolve, reject, view, generation}); workerPending++;
      renderWorker.postMessage({id, renderer, op, args, generation, width: cv.width, height: cv.height});
    });
    const initialized = rpc('init', [mode]);
    const invoke = async (op, args, stale) => {
      const generation = seq; await initialized;
      if (stale?.()) { const e = new Error('zastaralé'); e.stale = true; throw e; }
      return rpc(op, args, generation);
    };
    let disposed = false;
    view.dispose = () => {
      if (disposed) return; disposed = true; workerViews.delete(renderer);
      invoke('dispose', []).catch(() => {}).finally(() => { if (!cv.isConnected) cv.width = cv.height = 1; });
    };
    let lastMat = null, presentTask = null, nextPresent = null, relightTask = null, nextLight = null;
    return {
      gl: {getExtension: name => name === 'WEBGL_lose_context' ? {loseContext: view.dispose} : null},
      prepare: (m, stale) => invoke('prepare', [m], stale),
      warm: (m, env) => invoke('warm', [m, env]),
      prepareMaps: (m, env, stale) => invoke('prepareMaps', [m, env], stale),
      setImages: (plate, mask) => invoke('setImages', [plate.src, mask.src]),
      async draw(m, env, keep) { view.idle = false; lastMat = m; return invoke('draw', [m, env, keep]); },
      relight(L) {
        nextLight = L;
        if (relightTask) return relightTask;
        relightTask = (async () => {
          while (nextLight && lastMat) { const light = nextLight; nextLight = null; await invoke('draw', [lastMat, light]); }
        })().catch(e => { if (!e.stale) fail(e); }).finally(() => { relightTask = null; });
        return relightTask;
      },
      gpuIdle: () => view.idle,
      present(reveal, env) {
        nextPresent = [reveal, env];
        if (presentTask) return presentTask;
        presentTask = (async () => {
          while (nextPresent) { const args = nextPresent; nextPresent = null; await invoke('present', args); }
        })().catch(e => { if (!e.stale) fail(e); }).finally(() => { presentTask = null; });
        return presentTask;
      }
    };
  }

  function makeMainGL(cv, mode) {
    const gl = cv.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: true });
    if (!gl || gl.isContextLost()) return null;
    gl.getExtension('OES_standard_derivatives');
    const par = gl.getExtension('KHR_parallel_shader_compile');
    const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT).precision > 0;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);

    /* mapy materiálu se pečou jedním vykreslením do tří textur (WEBGL_draw_buffers), kde to jde; jinak po jedné jako dřív */
    const db = gl.getExtension('WEBGL_draw_buffers');
    let mrt = !!(db && MAT && MAT.HEAD_MRT && gl.getParameter(db.MAX_DRAW_BUFFERS_WEBGL) >= 3 && !/[?&]vzmrt=0/.test(location.search));
    const fboM = mrt ? gl.createFramebuffer() : null;
    if (mrt) { /* zkouška úplnosti nastavení před překladem prvního programu */
      const ts = [0, 1, 2].map(() => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 4, 4, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); return t; });
      gl.bindFramebuffer(gl.FRAMEBUFFER, fboM);
      ts.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, db.COLOR_ATTACHMENT0_WEBGL + i, gl.TEXTURE_2D, t, 0));
      db.drawBuffersWEBGL([db.COLOR_ATTACHMENT0_WEBGL, db.COLOR_ATTACHMENT1_WEBGL, db.COLOR_ATTACHMENT2_WEBGL]);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) mrt = false;
      ts.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, db.COLOR_ATTACHMENT0_WEBGL + i, gl.TEXTURE_2D, null, 0));
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, null); ts.forEach(t => gl.deleteTexture(t));
    }
    const mrtBad = {}; /* technika, jejíž program s více cíli se nepřeložil: peče se po jedné mapě */
    const useMrt = m => mrt && !mrtBad[m.id];

    /* programy se překládají až při první potřebě, po jednom napříč oběma kontexty (compileGate: dva překlady naráz vytíží všechna jádra ovladače)
       a bez blokování stránky (KHR_parallel_shader_compile, kde je). Překlad zastaralé volby, který ještě nezačal, se vynechá (stale). */
    const progs = {}, reqs = {}; /* reqs: kdo program ještě čekající na překlad potřebuje; vynechá se jen když jsou zastaralí všichni */
    const build = (name, src, stale) => {
      if (progs[name]) { if (reqs[name]) reqs[name].push(stale || (() => false)); return progs[name]; }
      reqs[name] = [stale || (() => false)];
      return (progs[name] = new Promise((res, rej) => {
        /* brána se uvolní jen skutečným koncem překladu (hotovo, chyba, ztráta kontextu); časový limit by pustil druhý překlad vedle dosud běžícího,
           a zaseknutý ovladač by stejně zastavil všechnu práci grafiky */
        compileGate = compileGate.then(() => new Promise(next => {
          let freed = false; const free = () => { if (!freed) { freed = true; next(); } };
          try {
            if (reqs[name].every(f => f())) { delete progs[name]; delete reqs[name]; const e = new Error('zastaralé'); e.stale = true; free(); rej(e); return; }
            const t0 = performance.now();
            const mk = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
            const vs = mk(gl.VERTEX_SHADER, VERT), fs = mk(gl.FRAGMENT_SHADER, hp ? src : src.replace('precision highp float;', 'precision mediump float;'));
            const pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.bindAttribLocation(pr, 0, 'a'); gl.linkProgram(pr);
            const done = () => {
              try {
                free(); delete reqs[name];
                const linked = gl.getProgramParameter(pr, gl.LINK_STATUS);
                const compileError = linked ? '' : (gl.getShaderInfoLog(fs) || gl.getProgramInfoLog(pr) || 'chyba');
                gl.detachShader(pr, vs); gl.detachShader(pr, fs); gl.deleteShader(vs); gl.deleteShader(fs);
                if (!linked) {
                  const msg = 'vzornik shader ' + name + ': ' + compileError;
                  if (!gl.isContextLost()) console.error(msg);
                  gl.deleteProgram(pr); delete progs[name]; rej(new Error(msg)); return;
                }
                const loc = {}; const U = n => (n in loc ? loc[n] : (loc[n] = gl.getUniformLocation(pr, n)));
                perf.compile[name + mode] = Math.round(performance.now() - t0);
                res({ pr, U });
              } catch (e) { rej(e); }
            };
            if (par) { const poll = () => { try { if (gl.isContextLost()) { free(); delete reqs[name]; rej(new Error('lost')); } else if (gl.getProgramParameter(pr, par.COMPLETION_STATUS_KHR)) done(); else setTimeout(poll, 12); } catch (e) { free(); delete reqs[name]; rej(e); } }; poll(); } else done();
          } catch (e) { delete reqs[name]; free(); rej(e); }
        })).catch(() => { });
      }));
    };
    const ready = {};
    const need = (name, src, stale) => build(name, src, stale).then(p => { ready[name] = p; return p; });

    /* textury mají pevné jednotky, jen 0–7 (WebGL jich zaručuje osm): 0 plate, 1 maska, 2 foto betonu nebo travertina
       (každé má vlastní texturu, před kreslením se na jednotku 2 připojí ta správná), 3–5 mapy materiálu, 6–7 snímky */
    const tex = (unit, mip) => {
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255]));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    const tPlate = tex(0), tMask = tex(1), tFoto = tex(2), tTrav = tex(2);
    let maps = [tex(3, !mode), tex(4, !mode), tex(5, !mode)];
    const mapCache = new Map(); let mapBytes = 0, mapGate = Promise.resolve();
    const mapBudget = (mode ? 8 : 32) * 1024 * 1024;
    const frames = mode ? [] : [tex(6), tex(7)];
    const fbo = gl.createFramebuffer();
    const alloc = (unit, w, h) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); };
    const upload = (unit, img, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmaps.get(img) || img); };
    let mapsBusy = false;
    let bw = 0, bh = 0, bakeKey = '', fw = 0, fh = 0, cur = 0, fotoOk = false, lastMat = null, upMask = null;
    const target = t => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? fbo : null); if (t) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); };
    const tri = () => gl.drawArrays(gl.TRIANGLES, 0, 3);

    const afterPaint = () => new Promise(r => { let d = false; const go = () => { if (!d) { d = true; setTimeout(r, 0); } }; requestAnimationFrame(go); setTimeout(go, 120); });
    /* Práce grafiky pro plán vykreslování: jeden časovací dotaz (EXT_disjoint_timer_query) na celé pečení a světlo místnosti. Výsledek se jen zjišťuje
       při dalším plánování, nikdy se na něj nečeká (žádný readPixels ani finish); bez rozšíření plán jede podle času. */
    const tileTq = gl.getExtension('EXT_disjoint_timer_query');
    const tq = mode ? null : tileTq;
    let tqq = null, tqT = 0, tqSlow = 0;
    const gpuBegin = () => { if (!tq || tqq || tqSlow >= 2) return false; try { tqq = tq.createQueryEXT(); tq.beginQueryEXT(tq.TIME_ELAPSED_EXT, tqq); return true; } catch (e) { tqq = null; return false; } };
    const gpuEnd = on => { if (on) { try { tq.endQueryEXT(tq.TIME_ELAPSED_EXT); tqT = performance.now(); } catch (e) { tqq = null; } } };
    const gpuIdle = () => {
      if (!tqq) return true;
      try {
        if (gl.isContextLost()) { tqq = null; return true; }
        if (!tq.getQueryObjectEXT(tqq, tq.QUERY_RESULT_AVAILABLE_EXT)) {
          if (performance.now() - tqT < GPU_WAIT_MAX) return false;
          /* A timeout is not completion. Stop submissions instead of piling more work onto a stalled GPU. */
          try { tq.deleteQueryEXT(tqq); } catch (e) { /* nothing */ }
          tqq = null; want = null; lost = true;
          fail(new Error('Grafika nedokončila práci v limitu; další vykreslování zastaveno. Obnovte stránku.'));
          return false;
        }
        const dis = gl.getParameter(tq.GPU_DISJOINT_EXT), ns = tq.getQueryObjectEXT(tqq, tq.QUERY_RESULT_EXT);
        tq.deleteQueryEXT(tqq); tqq = null;
        if (!dis) {
          perf.gpu = ns / 1e6; if (perf.gpuLog.length < 400) perf.gpuLog.push(+perf.gpu.toFixed(2));
          if (!lite.on && !lite.off && ++lite.n > 2) { lite.slow = perf.gpu > LITE_MS ? lite.slow + 1 : 0; if (lite.slow >= 3) setTimeout(enterLite, 0); }
        }
      } catch (e) { tqq = null; }
      return true;
    };
    const matName = m => (useMrt(m) ? 'mrt-' : 'mat-') + m.id;
    /* Shader travertina vznikl z jednoho shaderu všech technik (11 větví vzhledu, povrch vložený 4x). Pro vzorník se technika, přejezd a režim
       zadají jako konstanty, takže se překládá jen travertino: na studené mezipaměti ovladače 15 s procesoru na všech jádrech klesne zhruba na 1 s.
       Vzhled se nemění (stejné výpočty). Kdyby se zdroj lišil od očekávaného, použije se beze změny. */
    const travSrc = () => {
      const s = window.TM_TRAVERTIN || '', a = 'uniform float uTech, uTechP, uReveal, uSeed;', b = 'uniform vec2 uRes; uniform float uMode;';
      if (!s.includes(a) || !s.includes(b)) return s;
      return s.replace(a, 'uniform float uSeed; const float uTech=3.,uTechP=3.,uReveal=1.;').replace(b, 'uniform vec2 uRes; const float uMode=' + (mode ? '1.' : '0.') + ';');
    };
    const srcOf = m => (m.trav ? ['trav', travSrc()] : m.legacy ? ['beton', FRAG_BETON] : [matName(m), (useMrt(m) ? MAT.HEAD_MRT : MAT.HEAD) + MAT.T[m.id]]);
    /* když ovladač variantu s více cíli nepřeloží, použije se původní pečení po jedné mapě */
    const needSrc = (m, stale) => { const sr = srcOf(m); return need(...sr, stale).catch(err => { if (!err.stale && sr[0].startsWith('mrt-')) { mrtBad[m.id] = true; return need(...srcOf(m), stale); } throw err; }); };
    let travOk = false;
    const isReady = m => !!(m && (m.trav ? ready.trav && travOk : m.legacy ? ready.beton && fotoOk : ready[matName(m)] && ready.light) && (mode || ready.blit));
    function prepare(m, stale) {
      const jobs = [needSrc(m, stale)];
      /* nahrání sdíleného (už načteného) obrázku do kontextu detailu až po prvním složení hlavního náhledu, ať ho nezdrží */
      if (m.trav) jobs.push(loadImg(IMG + 'travertino-foto.webp').then(img => (mode && !travOk ? afterPaint().then(() => img) : img)).then(img => { if (!travOk) { upload(2, img, tTrav); travOk = true; } }));
      else if (m.legacy) jobs.push(loadBeton().then(img => { if (!fotoOk) { upload(2, img, tFoto); fotoOk = true; } }));
      else jobs.push(need('light', dbgSrc(mode ? LIGHT_DET : LIGHT_ROOM), stale));
      if (!mode) jobs.push(need('blit', BLIT, stale));
      return Promise.all(jobs);
    }

    function legacy(m, env, L) {
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, m.trav ? tTrav : tFoto);
      if (m.trav) {
        const T = ready.trav; gl.useProgram(T.pr);
        gl.uniform2f(T.U('uRes'), cv.width, cv.height); gl.uniform1f(T.U('uMode'), mode); gl.uniform1f(T.U('uFine'), mode ? 1 : 0.15);
        gl.uniform1i(T.U('uPlate'), 0); gl.uniform1i(T.U('uMask'), 1); gl.uniform1i(T.U('uSample'), 2);
        for (let i = 0; i < 5; i++) gl.uniform1i(T.U('uPh' + i), 2);
        gl.uniformMatrix3fv(T.U('uH'), false, (env && env.H) || [1, 0, 0, 0, 1, 0, 0, 0, 1]);
        gl.uniform2fv(T.U('uWall'), (env && env.wall) || [5, 2.7]);
        gl.uniform1f(T.U('uTech'), 3); gl.uniform1f(T.U('uTechP'), 3); gl.uniform1f(T.U('uReveal'), 1); gl.uniform1f(T.U('uSeed'), 0.37);
        gl.uniform3fv(T.U('uCol'), m.col); gl.uniform3fv(T.U('uColP'), m.col); gl.uniform1f(T.U('uDir'), m.dir);
        gl.uniform1f(T.U('uTime'), 0); gl.uniform1f(T.U('uProv'), 0); gl.uniform3fv(T.U('uFin'), m.fin); gl.uniform3fv(T.U('uMet'), m.met);
        tri(); return;
      }
      const P = ready.beton; gl.useProgram(P.pr);
      gl.uniform2f(P.U('uRes'), cv.width, cv.height); gl.uniform1f(P.U('uMode'), mode); gl.uniform1f(P.U('uFine'), mode ? 1 : 0.15);
      gl.uniform1i(P.U('uPlate'), 0); gl.uniform1i(P.U('uMask'), 1); gl.uniform1i(P.U('uPh0'), 2);
      gl.uniformMatrix3fv(P.U('uH'), false, (env && env.H) || [1, 0, 0, 0, 1, 0, 0, 0, 1]);
      gl.uniform2fv(P.U('uWall'), (env && env.wall) || [5, 2.7]);
      gl.uniform1f(P.U('uSeed'), 0.37); gl.uniform3fv(P.U('uCol'), m.col); gl.uniform3fv(P.U('uL'), L || [-0.55, 0.35, 0.75]);
      tri();
    }

    async function bake(m, org, span, w, h, stale = () => false) {
      const key = m.key + '|' + org + '|' + span + '|' + w + 'x' + h;
      if (stale()) { const e = new Error('zastaralé'); e.stale = true; throw e; }
      if (key === bakeKey) return;
      if (mapCache.has(key)) {
        perf.cache.hits++;
        const entry = mapCache.get(key); mapCache.delete(key); mapCache.set(key, entry);
        maps = entry.maps; bw = w; bh = h; bakeKey = key;
        maps.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + 3 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
        return;
      }
      perf.cache.misses++;
      const bytes = w * h * 12 * (mode ? 1 : 4 / 3);
      while (mapBytes + bytes > Math.max(mapBudget, bytes) && mapCache.size) {
        const [k, entry] = mapCache.entries().next().value;
        entry.maps.forEach(t => gl.deleteTexture(t)); mapBytes -= entry.bytes; mapCache.delete(k); perf.cache.evictions++;
      }
      // A detached working set: cancelled/partial maps are never used by lighting.
      if (!mapCache.size && !bakeKey) maps.forEach(t => gl.deleteTexture(t));
      maps = [tex(3, !mode), tex(4, !mode), tex(5, !mode)]; bw = bh = 0;
      const t0 = performance.now();
      if (w !== bw || h !== bh) { [3, 4, 5].forEach(u => alloc(u, w, h)); bw = w; bh = h; }
      const P = ready[matName(m)]; gl.useProgram(P.pr); gl.viewport(0, 0, w, h);
      gl.uniform2fv(P.U('uOrg'), org); gl.uniform2fv(P.U('uSpan'), span);
      gl.uniform1f(P.U('uFp'), Math.max(span[0] / w, span[1] / h)); gl.uniform1f(P.U('uSeed'), 0.37);
      gl.uniform1f(P.U('uNS'), m.ns); gl.uniform1f(P.U('uHR'), m.hr);
      gl.uniform3fv(P.U('uCol'), m.col); gl.uniform3fv(P.U('uCol2'), m.col2);
      m.mix.forEach((c, i) => gl.uniform3fv(P.U('uM' + i), c));
      gl.uniform4fv(P.U('uA'), m.A); gl.uniform4fv(P.U('uB'), m.B);
      let bakeGpu = 0;
      const tiled = async draw => {
        // Keep full viewport/coordinates: identical noise, derivatives and texel footprint.
        for (let y = 0; y < h; y += 16) {
          if (stale() || gl.isContextLost()) { const e = new Error('zastaralé'); e.stale = true; throw e; }
          gl.enable(gl.SCISSOR_TEST); gl.scissor(0, y, w, Math.min(16, h - y));
          const query = tileTq ? tileTq.createQueryEXT() : null;
          if (query) tileTq.beginQueryEXT(tileTq.TIME_ELAPSED_EXT, query);
          draw();
          if (query) tileTq.endQueryEXT(tileTq.TIME_ELAPSED_EXT);
          gl.disable(gl.SCISSOR_TEST); gl.flush();
          await afterPaint();
          if (query) {
            const started = performance.now();
            while (!gl.isContextLost() && !tileTq.getQueryObjectEXT(query, tileTq.QUERY_RESULT_AVAILABLE_EXT)) {
              if (performance.now() - started > GPU_WAIT_MAX) {
                tileTq.deleteQueryEXT(query); lost = true;
                const error = new Error('Grafika nedokončila pruh mapy v limitu; vykreslování zastaveno.'); fail(error); throw error;
              }
              await afterPaint();
            }
            if (!gl.isContextLost() && !gl.getParameter(tileTq.GPU_DISJOINT_EXT)) bakeGpu += tileTq.getQueryObjectEXT(query, tileTq.QUERY_RESULT_EXT) / 1e6;
            tileTq.deleteQueryEXT(query);
          } else if (cv.convertToBlob) {
            // No timer extension: async readback only in the worker, never on the UI thread.
            await cv.convertToBlob({type: 'image/png'});
          }
        }
      };
      try {
        if (useMrt(m)) {
          await tiled(() => {
            gl.useProgram(P.pr); gl.viewport(0, 0, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, fboM);
            maps.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, db.COLOR_ATTACHMENT0_WEBGL + i, gl.TEXTURE_2D, t, 0));
            tri();
          });
        } else for (let o = 0; o < 3; o++) await tiled(() => {
          gl.useProgram(P.pr); gl.viewport(0, 0, w, h); target(maps[o]); gl.uniform1f(P.U('uOut'), o); tri();
        });
        target(null);
        if (!mode) for (let u = 3; u <= 5; u++) {
          gl.activeTexture(gl.TEXTURE0 + u); gl.generateMipmap(gl.TEXTURE_2D); await afterPaint();
        }
        bakeKey = key; mapCache.set(key, {maps, bytes}); mapBytes += bytes;
        perf.bake = Math.round(performance.now() - t0); perf.bakeGpu = bakeGpu;
      } catch (e) {
        gl.disable(gl.SCISSOR_TEST); target(null); maps.forEach(t => gl.deleteTexture(t));
        bakeKey = ''; bw = bh = 0; maps = [];
        throw e;
      }
    }
    function prepareMaps(m, env, stale) {
      if (m.legacy) return Promise.resolve();
      const job = async () => {
        mapsBusy = true;
        try {
        if (mode) { const span = m.span || .34, N = m.texN || 512;
          await bake(m, [1.7, .9], [span * cv.width / cv.height, span], N, N, stale);
        } else { const big = forceBake ? forceBake > 1024 : cv.width > 1150 && !lite.on;
          lite.big = big; await bake(m, [0, 0], env.wall, big ? 2048 : 1024, big ? 1024 : 512, stale);
        }
        } finally { mapsBusy = false; }
      };
      const task = mapGate.then(job); mapGate = task.catch(() => {}); return task;
    }
    async function warm(m, env) {
      const w = cv.width, h = cv.height;
      try {
        cv.width = cv.height = 4;
        await prepare(m);
        if (!m.legacy) await bake(m, mode ? [1.7, .9] : [0, 0], mode ? [m.span || .34, m.span || .34] : env.wall, 4, 4);
        this.draw(m, mode ? [-.55, .35] : env, false);
        gl.flush(); await afterPaint();
        if (!mode) while (!gpuIdle() && !lost) await afterPaint();
        // A tiny asynchronous snapshot also fences drivers without timer queries.
        if (!lost && cv.convertToBlob) await cv.convertToBlob({type: 'image/png'});
      } finally { cv.width = w; cv.height = h; }
    }
    const matUniforms = (P, m) => {
      gl.uniform2f(P.U('uRes'), cv.width, cv.height);
      gl.uniform1i(P.U('uT0'), 3); gl.uniform1i(P.U('uT1'), 4); gl.uniform1i(P.U('uT2'), 5);
      gl.uniform1f(P.U('uHR'), m.hr); gl.uniform1f(P.U('uNS'), m.ns); gl.uniform1f(P.U('uCoatR'), m.coatR);
      gl.uniform1f(P.U('uMetOn'), m.metOn); gl.uniform1f(P.U('uF0'), m.f0); gl.uniform1f(P.U('uRefl'), m.refl);
      gl.uniform3fv(P.U('uMetA'), m.metA); gl.uniform3fv(P.U('uMetB'), m.metB);
    };

    if (mode) return { /* ----- detail ----- */
      gl, prepare, prepareMaps, warm,
      draw(m, L) {
        if (!isReady(m) || mapsBusy) return false;
        lastMat = m; target(null); gl.viewport(0, 0, cv.width, cv.height);
        if (m.legacy) { legacy(m, null, [L[0], L[1], 0.75]); return true; }
        const span = m.span || 0.34;
        const N = m.texN || 512;

        const P = ready.light; gl.useProgram(P.pr); gl.viewport(0, 0, cv.width, cv.height);
        matUniforms(P, m);
        gl.uniform2f(P.U('uSpan'), span * cv.width / cv.height, span); gl.uniform1f(P.U('uStep'), span / N);
        gl.uniform1f(P.U('uRefl'), m.texN ? 0.07 : 0.45); /* detail: odraz bodového světla držet pod přepalem */
        /* čím dál je kurzor od středu, tím je světlo bočnější (u kraje asi 13° nad plochou): reliéf pak vrhá delší stíny */
        const lz = 0.55 * (1 - 0.5 * Math.min(1, (L[0] * L[0] + L[1] * L[1]) / 1.37)), n = Math.hypot(L[0], L[1], lz);
        gl.uniform3f(P.U('uLdir'), L[0] / n, L[1] / n, lz / n); gl.uniform3f(P.U('uEnvG'), -0.2, 0.25, 0);
        tri(); return true;
       
      },
      relight(L) { if (lastMat) this.draw(lastMat, L); },
      gpuIdle: () => true
    };

    return { /* ----- místnost ----- */
      gl, prepare, prepareMaps, warm,
      async setImages(plate, mask) { upload(0, plate, tPlate); await afterPaint(); if (mask !== upMask) { upload(1, mask, tMask); upMask = mask; await afterPaint(); } }, /* maska stejného pohledu zůstává */
      /* nakreslí aktuální volbu do snímku; keep = ponechat předchozí snímek pro přejezd */
      draw(m, env, keep) {
        if (!isReady(m) || !env) return false;
        const t0 = performance.now(), qOn = gpuBegin();
        let ok = keep;
        if (fw !== cv.width || fh !== cv.height) { fw = cv.width; fh = cv.height; [6, 7].forEach(u => alloc(u, fw, fh)); ok = false; }
        if (keep) cur = 1 - cur;
        target(frames[cur]); gl.viewport(0, 0, fw, fh);
        if (m.legacy) legacy(m, env);
        else {
          const P = ready.light; gl.useProgram(P.pr); matUniforms(P, m);
          gl.uniform1i(P.U('uPlate'), 0); gl.uniform1i(P.U('uMask'), 1);
          gl.uniformMatrix3fv(P.U('uH'), false, env.H); gl.uniform2fv(P.U('uWall'), env.wall); gl.uniform3fv(P.U('uCam'), env.cam);
          gl.uniform4fv(P.U('uWin'), env.win); gl.uniform3fv(P.U('uWinL'), env.winL); gl.uniform3fv(P.U('uWinM'), env.winM); gl.uniform1f(P.U('uCap'), env.cap); gl.uniform3fv(P.U('uSunD'), env.sunD); gl.uniform3fv(P.U('uSunE'), env.sunE);
          gl.uniform4fv(P.U('uPL[0]'), env.pl); gl.uniform3fv(P.U('uPLc[0]'), env.plc); gl.uniform3fv(P.U('uEnvG'), env.envG);
          gl.uniform1f(P.U('uEve'), env.eve); gl.uniform1f(P.U('uBias'), -0.5); gl.uniform1f(P.U('uStep'), env.wall[0] / bw);
          tri();
        }
       
        target(null); perf.light = Math.round(performance.now() - t0);
        gpuEnd(qOn);
        return ok;
      },
      gpuIdle,
      present(reveal, env) {
        const P = ready.blit; if (!P) return;
        target(null); gl.viewport(0, 0, cv.width, cv.height); gl.useProgram(P.pr);
        gl.uniform2f(P.U('uRes'), cv.width, cv.height); gl.uniform1i(P.U('uCur'), 6 + cur); gl.uniform1i(P.U('uPrev'), 7 - cur); gl.uniform1i(P.U('uMask'), 1);
        gl.uniformMatrix3fv(P.U('uH'), false, (env && env.H) || [1, 0, 0, 0, 1, 0, 0, 0, 1]);
        gl.uniform1f(P.U('uReveal'), reveal); gl.uniform1f(P.U('uSeed'), 0.37);
        tri();
      }
    };
  }

  /* porovnání: až tři snímky aktuální stěny vedle sebe */
  const cmpBox = root.querySelector('[data-vzornik-cmp]'), cmpList = root.querySelector('[data-vzornik-cmp-list]'), cmpBtn = root.querySelector('[data-vzornik-porovnat]');
  if (cmpBtn) {
    cmpBtn.addEventListener('click', async () => {
      if (!room || !mat || !env) return;
      cancelAnimationFrame(raf); reveal = 1; await room.present(1, env);
      const fig = document.createElement('figure'), img = new Image(), cap = document.createElement('figcaption');
      img.src = canvas.toDataURL('image/jpeg', 0.86); cap.textContent = summary ? summary.textContent : ''; img.alt = cap.textContent;
      fig.append(img, cap); cmpList.append(fig);
      while (cmpList.children.length > 3) cmpList.firstElementChild.remove();
      cmpBox.hidden = false;
      cmpBox.scrollIntoView({ block: 'nearest', behavior: reduce.matches ? 'auto' : 'smooth' });
    });
    root.querySelector('[data-vzornik-cmp-clear]').addEventListener('click', () => { cmpList.textContent = ''; cmpBox.hidden = true; });
  }

  /* Poptávka: text se z výběru vyplní sám. Obrázek vybrané dekorace se složí z vizualizace na obrazovce;
     kde prohlížeč umí sdílet soubor (Web Share), odejde i s textem, jinak se stáhne a člověk ho přiloží sám
     (mailto, Gmail ani SMS přílohu přidat neumí). */
  const sendBox = root.querySelector('[data-vzornik-send]');
  const q1 = s => sendBox && sendBox.querySelector(s);
  const area = q1('[data-vzornik-text]'), note = q1('[data-vzornik-note]'), fill = q1('[data-vz-fill]');
  const cardImg = q1('[data-vz-card]'), cardState = q1('[data-vz-card-state]'), shareBox = q1('[data-vz-share]');
  const askBtn = root.querySelector('[data-vzornik-poptat]');
  const canShareFile = (() => { try { return !!(navigator.share && navigator.canShare && navigator.canShare({ files: [new File([new Uint8Array(1)], 'a.jpg', { type: 'image/jpeg' })] })); } catch (e) { return false; } })();
  let card = null, cardSeq = 0, detReady = Promise.resolve();

  function describe(sel) {
    const own = sel.mix ? (sel.mix === 'vlastni' ? 'vlastní barvy ' + sel.mixCol.join(', ') : 'kombinace ' + sel.variantName) : '';
    const prov = [sel.tech === 'travertino' ? sel.variantName : '', ...sel.extra, sel.provName, sel.finName ? 'povrchová úprava: ' + sel.finName.toLowerCase().replace(/^metalická úprava/, 'metalická') : ''].filter(Boolean).join(', ');
    const shade = own ? own + ' (mimo vzorník)' : 'vzorek ' + sel.shadeName;
    return {
      short: own || 'vzorek ' + sel.shadeName, prov,
      subject: `Poptávka stěrky: ${sel.techName}, ${own || 'vzorek ' + sel.shadeName}`,
      rows: [['Technika', sel.techName], ['Výrobek', sel.product], ['Odstín', shade], ['Provedení', prov], ['Místnost', ROOMS[sel.room].name]].filter(r => r[1])
    };
  }
  const message = sel => {
    const d = describe(sel), extra = area.value.trim();
    return `Dobrý den,\nmám zájem o tuto stěrku z online vzorníku:\n${d.rows.map(r => r.join(': ')).join('\n')}\n(Barvy na obrazovce jsou orientační.)\n\n${extra || 'Plocha v m²:\nMísto realizace:\nTelefon:'}\n`;
  };
  const slug = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const cardButtons = on => sendBox.querySelectorAll('[data-send="share"],[data-send="download"]').forEach(b => { b.disabled = !on; });
  function dropCard() {
    cardSeq++;
    if (!sendBox) return;
    cardImg.hidden = true; cardImg.removeAttribute('src');
    if (card) URL.revokeObjectURL(card.url);
    card = null; cardButtons(false); cardState.textContent = 'Připravuji obrázek…';
  }
  function wrapText(c, text, x, y, max, lh, lines) {
    let row = '', n = 0;
    for (const w of text.split(' ')) {
      const t = row ? row + ' ' + w : w;
      if (row && c.measureText(t).width > max) { c.fillText(row, x, y); y += lh; row = w; if (++n === lines - 1) { /* poslední řádek se zkrátí */ } } else row = t;
      if (n >= lines) return y;
    }
    if (row) { c.fillText(row, x, y); y += lh; }
    return y;
  }
  function drawCard(sel, rendered) {
    const d = describe(sel), W = 1200, H = rendered ? Math.round(W * 900 / 1280) : 560, B = 250;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H + B;
    const c = cv.getContext('2d'), F = 'Inter, Arial, sans-serif';
    c.fillStyle = '#f8f5ef'; c.fillRect(0, 0, W, H + B);
    if (rendered) {
      c.drawImage(stage.querySelector('.tm-vz-poster'), 0, 0, W, H);
      if (det && detail && !detail.hidden) {
        const z = 300, x = W - z - 24, y = H - z - 24;
        c.fillStyle = '#fff'; c.fillRect(x - 8, y - 8, z + 16, z + 16); c.drawImage(detail, x, y, z, z);
        c.fillStyle = 'rgba(21,23,25,.82)'; c.fillRect(x, y + z - 36, 170, 36); c.fillStyle = '#fff'; c.font = '600 18px ' + F; c.fillText('Detail zblízka', x + 14, y + z - 12);
      }
    } else {
      const cols = sel.mix ? sel.mixCol : [sel.color];
      cols.forEach((col, i) => { c.fillStyle = col; c.fillRect(i * W / cols.length, 0, W / cols.length + 1, H); });
      c.fillStyle = 'rgba(21,23,25,.82)'; c.fillRect(0, H - 52, 560, 52); c.fillStyle = '#fff'; c.font = '600 22px ' + F; c.fillText('Barva odstínu na obrazovce, bez vizualizace', 20, H - 19);
    }
    c.fillStyle = '#b98b38'; c.fillRect(0, H, W, 6);
    c.fillStyle = '#151719'; c.font = '700 40px ' + F;
    let y = wrapText(c, `${sel.techName} · ${d.short}`, 34, H + 62, W - 68, 46, 2);
    c.font = '500 24px ' + F; c.fillStyle = '#303337';
    wrapText(c, [d.prov, ROOMS[sel.room].name].filter(Boolean).join(' · '), 34, y, W - 68, 32, 2);
    c.font = '500 21px ' + F; c.fillStyle = '#5a5d61';
    c.fillText(rendered ? 'Ilustrace z online vzorníku Tři Mistři, ne fotografie. Barvy jsou orientační.' : 'Online vzorník Tři Mistři. Barvy jsou orientační.', 34, H + B - 52);
    c.fillText('info@trimistri.cz · +420 774 927 182', 34, H + B - 20);
    return cv;
  }
  function buildCard() {
    if (!sendBox || sendBox.hidden) return;
    const still = root.classList.contains('vzornik--static') || lost;
    if (!still && (!current || reveal < 1)) return; /* po dokreslení se zavolá znovu */
    const now = read(), key = JSON.stringify(now) + still;
    if (!still && JSON.stringify(current) !== JSON.stringify(now)) return;
    if (card && card.key === key) return;
    const my = ++cardSeq;
    drawCard(now, !still).toBlob(blob => {
      if (my !== cardSeq) return;
      if (!blob) { cardState.textContent = 'Obrázek se nepovedlo připravit. Pošlete prosím jen text.'; return; }
      if (card) URL.revokeObjectURL(card.url);
      card = { key, sel: JSON.stringify(now), blob, url: URL.createObjectURL(blob), name: `vzornik-trimistri-${slug(now.techName)}-${slug(describe(now).short).slice(0, 40)}.jpg` };
      cardImg.src = card.url; cardImg.hidden = false; cardButtons(true);
      cardState.textContent = `${card.name} (${Math.round(blob.size / 1024)} kB)`;
    }, 'image/jpeg', 0.88);
  }
  const settled = () => { if (sendBox && !sendBox.hidden) detReady.then(buildCard, buildCard); };
  function fillSend(sel) {
    if (!sendBox) return;
    if (card && card.sel !== JSON.stringify(sel)) dropCard();
    fill.textContent = '';
    describe(sel).rows.forEach(([k, v]) => { const t = document.createElement('dt'), dd = document.createElement('dd'); t.textContent = k; dd.textContent = v; fill.append(t, dd); });
  }
  if (sendBox) {
    shareBox.hidden = !canShareFile;
    const manual = sendBox.querySelector('[data-vz-manual]'); if (manual) manual.open = !canShareFile;
    cardButtons(false);
    askBtn.addEventListener('click', e => {
      e.preventDefault();
      sendBox.hidden = false; askBtn.setAttribute('aria-expanded', 'true');
      fillSend(read()); settled(); if (root.classList.contains('vzornik--static')) buildCard();
      sendBox.scrollIntoView({ block: 'start', behavior: reduce.matches ? 'auto' : 'smooth' });
    });
    const say = t => { note.textContent = t; };
    const copyText = text => (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).catch(() => {
      const t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;left:-9999px;top:0'; document.body.append(t); t.select();
      const ok = document.execCommand('copy'); t.remove(); if (!ok) throw 0;
    });
    sendBox.querySelectorAll('[data-send]').forEach(b => b.addEventListener('click', () => {
      const sel = read(), d = describe(sel), text = message(sel), k = b.dataset.send;
      const s = encodeURIComponent(d.subject), t = encodeURIComponent(text);
      if (k === 'share') {
        if (!card) return;
        const copied = copyText(text).then(() => true, () => false);
        navigator.share({ files: [new File([card.blob], card.name, { type: 'image/jpeg' })], title: d.subject, text })
          .then(() => copied.then(ok => say('Předáno aplikaci. Zkontrolujte příjemce info@trimistri.cz a že je ve zprávě obrázek i text.' + (ok ? ' Text máte i ve schránce.' : ''))),
            err => say(err && err.name === 'AbortError' ? 'Sdílení jste zavřeli, nic se neodeslalo.' : 'Sdílet se nepovedlo. Použijte prosím kroky níže: stáhnout obrázek a přiložit ho.'));
      } else if (k === 'download') {
        if (!card) return;
        const a = document.createElement('a'); a.href = card.url; a.download = card.name; document.body.append(a); a.click(); a.remove();
        say(`Obrázek ${card.name} se stahuje. Jestli chcete, přiložte ho k poptávce.`);
      } else if (k === 'gmail') { window.open(`https://mail.google.com/mail/?view=cm&fs=1&to=info@trimistri.cz&su=${s}&body=${t}`, '_blank', 'noopener'); say('Otevírá se Gmail s vyplněným textem. Obrázek přikládat nemusíte, sám se nepřipojí.'); }
      else if (k === 'mail') { say('Otevírá se e-mailová aplikace s vyplněným textem. Když se nic neotevře, zkopírujte text.'); location.href = `mailto:info@trimistri.cz?subject=${s}&body=${t}`; }
      else if (k === 'sms') { say('Otevírá se SMS na +420 774 927 182 s textem. Obrázek se sám nepřipojí, přidejte ho jako MMS nebo ho pošlete e-mailem.'); location.href = `sms:+420774927182?&body=${t}`; }
      else copyText(text).then(() => say('Text zkopírován. Vložte ho do zprávy na info@trimistri.cz.'), () => say('Kopírování se nepovedlo. Použijte tlačítko Gmail nebo E-mailová aplikace.'));
    }));
  }

  /* Odstíny má každá technika z vlastní palety. Do kuchyně a koupelny se nabízejí jen techniky,
     u kterých vhodnost uvádí web firmy (data-rooms); provedení jen tam, kde ho technika má. */
  const EXTRA = { stuk: ['stukefekt', 'stukpovrch'], seta: ['setaefekt'] };
  const WET = { kuchyn: 'kuchyň', koupelna: 'koupelnu' };
  const variantBox = root.querySelector('[data-vzornik-variant]');
  const picked = n => form.querySelector(`input[name="${n}"]:checked`);
  const techInputs = [...form.querySelectorAll('input[name="technika"]')];
  const $ = s => form.querySelector(s);
  let wanted = (picked('technika') || {}).value || 'beton'; /* technika, kterou si naposledy vybral člověk */
  const lastShade = {};
  const syncTech = () => {
    const rm = (picked('mistnost') || {}).value || 'obyvak';
    techInputs.forEach(i => { const l = i.closest('label'); l.hidden = !l.dataset.rooms.split(' ').includes(rm); });
    const fits = i => i && !i.closest('label').hidden;
    const want = techInputs.find(i => i.value === wanted);
    if (fits(want)) want.checked = true;
    else if (!fits(picked('technika'))) techInputs.find(fits).checked = true;
    const tech = picked('technika'), tk = tech.value;
    const rn = $('[data-vz-roomnote]');
    rn.hidden = !WET[rm];
    const rt = WET[rm] ? `Pro ${WET[rm]} ukazujeme jen vhodné stěrky.${fits(want) ? '' : ` ${want.dataset.name} mezi nimi není, teď je vybraná ${tech.dataset.name}.`}` : '';
    if (rn.textContent !== rt) rn.textContent = rt;
    const wet = $('[data-vz-wet]');
    wet.hidden = !(WET[rm] && tech.dataset.wet); wet.textContent = wet.hidden ? '' : tech.dataset.wet;
    const tr = tk === 'travertino';
    if (variantBox) variantBox.hidden = !tr;
    const marmBox = $('[data-vzornik-marm]');
    if (marmBox) marmBox.hidden = tk !== 'marmorino';
    const finBox = $('[data-vzornik-finish]');
    if (finBox) { finBox.hidden = !(tr || tk === 'marmorino'); finBox.querySelector('[data-vzornik-metal]').hidden = !(picked('uprava') || {}).value; }
    const mixBox = $('[data-vzornik-mix]');
    if (mixBox) mixBox.hidden = tk !== 'marmorino';
    form.querySelectorAll('[data-vzornik-for]').forEach(b => { b.hidden = b.dataset.vzornikFor !== tk; });
    const sh2 = $('[data-vzornik-odstin2]');
    if (sh2) sh2.hidden = !(tk === 'marmorino' && (picked('provedenim') || {}).value === '6');
    $('[data-vz-options]').hidden = !(tr || tk === 'marmorino' || EXTRA[tk]);
    let more = 0;
    form.querySelectorAll('.tm-vz-swatch').forEach(l => { l.hidden = l.dataset.only !== tk; if (!l.hidden && l.parentElement.classList.contains('tm-vz-rest')) more++; });
    $('[data-vz-more]').hidden = !more;
    $('[data-vz-more-count]').textContent = `(+${more})`;
    const cur = picked('odstin');
    if (!cur || cur.closest('.tm-vz-swatch').dataset.only !== tk) {
      const next = (lastShade[tk] && $(`input[name="odstin"][value="${lastShade[tk]}"]`)) || $(`.tm-vz-swatch[data-only="${tk}"] input[data-default]`);
      if (next) next.checked = true;
    }
    const src = $('[data-vz-source]');
    if (src.dataset.for !== tk) {
      src.dataset.for = tk; src.replaceChildren('Konkrétní odstín a materiál potvrdíme.');
    }
  };

  const read = () => {
    syncTech();
    const fd = new FormData(form);
    const shade = picked('odstin'), tech = picked('technika');
    const tk = tech ? tech.value : 'beton';
    const fin = (tk === 'travertino' || tk === 'marmorino') && picked('uprava') && picked('uprava').value ? [picked('uprava'), picked('kov'), picked('efekt')] : null;
    const prov = tk === 'marmorino' && picked('provedenim') ? +picked('provedenim').value : 0;
    const s2 = form.querySelector('select[name="odstin2"]'), s2o = s2 && s2.selectedOptions[0];
    const o = {}; const extra = [];
    (EXTRA[tk] || []).forEach(n => { const i = picked(n); o[n] = i ? +i.value : 0; if (i && i.dataset.name) extra.push(i.dataset.name); });
    return {
      fin: fin ? [+fin[0].value, +fin[2].dataset.sila, +fin[2].dataset.lesk] : [0, 0, 0], met: fin ? hex(fin[1].value) : [0.78, 0.6, 0.23],
      finName: fin ? fin.map(i => i.dataset.name).join(', ') : '',
      prov, o, extra,
      provName: prov ? picked('provedenim').dataset.name + (prov === 6 && s2o ? ', druhý odstín ' + s2o.textContent.trim() : '') : '',
      color2: prov === 6 && s2o ? s2o.dataset.color : '',
      room: fd.get('mistnost') || 'obyvak', light: fd.get('svetlo') || '', view: fd.get('pohled') || '', tech: tk, shade: fd.get('odstin'),
      color: shade ? shade.dataset.color : '#b8afa3', sheen: shade ? shade.dataset.sheen || '' : '', shadeName: shade ? shade.dataset.name : '',
      techName: tech ? tech.dataset.name : '', techDesc: tech ? tech.dataset.desc : '', product: tech ? tech.dataset.product || '' : '',
      variant: tk === 'travertino' ? (picked('provedeni') || {}).value || 'klasicke' : '',
      mix: tk === 'marmorino' ? fd.get('kombinace') || '' : '',
      mixCol: ['barva1', 'barva2', 'barva3'].map(n => fd.get(n) || '#808080'),
      variantName: tk === 'marmorino' ? ((picked('kombinace') || {}).dataset || {}).name || '' : tk === 'travertino' ? ((picked('provedeni') || {}).dataset || {}).name || '' : ''
    };
  };

  /* volba -> popis materiálu pro pečení a světlo. Barvy kovu u Encanta, perleti a kovové úpravy jsou odhad modelu, ne ověřený údaj. */
  const GOLD = lin([0.86, 0.68, 0.43]), SILVER = lin([0.86, 0.87, 0.91]);
  function matState(sel) {
    const t = sel.tech, col = hex(sel.color), lc = lin(col);
    const m = { id: t, col, col2: sel.color2 ? hex(sel.color2) : col, mix: sel.mixCol.map(hex), A: [0, 0, 0, 0], B: [0, 0, 0, 0], hr: 0.2, ns: 0.1, coatR: 0.2, refl: 1, f0: 0.04, metOn: 0, metA: [1, 1, 1], metB: [1, 1, 1] };
    const metal = c => { m.metOn = 1; m.metA = m.metB = c; };
    if (t === 'beton') m.legacy = true;
    else if (t === 'stuk') {
      m.A = [sel.o.stukefekt || 0, sel.o.stukpovrch || 0, 0, 0]; m.hr = 0.08; m.ns = 0.08; m.coatR = [0.3, 0.24, 0.11, 0.18][m.A[1]]; m.refl = [1, 1.25, 1.55, 1.35][m.A[1]]; m.span = 0.6;
      if (m.A[1] === 3) metal(mixc(lc, [0.85, 0.85, 0.82], 0.6));
    } else if (t === 'marmorino') {
      m.A = [sel.prov, sel.mix ? 1 : 0, 0, 0]; m.B = [sel.fin[0], sel.fin[1], sel.fin[2], 0]; m.hr = 3; m.ns = 0.25; m.coatR = 0.22;
      if (sel.fin[0]) metal(lin(sel.met));
    } else if (t === 'travertino') {
      m.legacy = m.trav = true; m.dir = { vodorovne: 0, svisle: 1, klasicke: 2, hladke: 3, jemne: 4 }[sel.variant] ?? 2; m.fin = sel.fin; m.met = sel.met;
      m.A = [{ vodorovne: 0, svisle: 1, klasicke: 2, hladke: 3, jemne: 4 }[sel.variant] ?? 2, 0, 0, 0]; m.B = [sel.fin[0], sel.fin[1], sel.fin[2], 0]; m.hr = 6.5; m.ns = 1.2; m.coatR = 0.2;
      if (sel.fin[0]) metal(lin(sel.met));
    } else if (t === 'seta') {
      m.A = [sel.o.setaefekt || 0, 0, 0, 0]; m.hr = 0.06; m.ns = 0.1; m.span = 0.55;
      const hi = lc.map(v => Math.min(1, v * 1.28 + 0.015)), g = hi[0] * 0.3 + hi[1] * 0.55 + hi[2] * 0.15;
      metal(mixc(hi, [g, g, g], 0.12)); /* perleťový lesk drží barvu odstínu: béžová zůstává zlatobéžová, šedá šedá */
    } else if (t === 'encanto') {
      const s = sel.sheen === 'dab' ? 2 : sel.sheen === 'silver' ? 1 : 0;
      m.A = [0, 0, s, 0]; m.hr = 0.3; m.ns = 0.2; m.metOn = 1;
      if (s === 2) { m.metA = lin([0.84, 0.66, 0.38]); m.metB = lin([0.55, 0.37, 0.27]); } else m.metA = m.metB = s ? SILVER : GOLD;
    } else if (t === 'magictouch') {
      const s = { gold: 1, matt: 2, pearl: 3 }[sel.sheen] || 0;
      m.A = [0, 0, s, 0]; m.hr = 0.8; m.ns = 0.5;
      if (s === 1) metal(mixc(lc, lin([0.97, 0.82, 0.48]), 0.5)); else if (s === 3) metal(mixc(lc, [0.82, 0.82, 0.8], 0.45));
    }
    m.key = JSON.stringify([t, m.A, m.B, m.dir, m.fin, m.met, sel.color, sel.color2, m.A[1] && t === 'marmorino' ? sel.mixCol : 0]);
    return m;
  }

  /* místnost, pohled a světlo -> homografie, kamera a světla ve stěnových souřadnicích (X podél stěny od levého rohu, Y výška, Z do místnosti) */
  function envState(sel) {
    const r = ROOMS[sel.room], sc = SCENE[sel.room], [W, H] = r.size;
    const a = (sel.view === 'zleva' ? -20 : sel.view === 'zprava' ? 20 : 0) * Math.PI / 180;
    const dx = sc.cam[0] - sc.tgt[0], dy = sc.cam[1] - sc.tgt[1];
    const cx = sc.tgt[0] + dx * Math.cos(a) - dy * Math.sin(a), cy = sc.tgt[1] + dx * Math.sin(a) + dy * Math.cos(a);
    const s = sc.sun, sl = Math.hypot(s[0], s[1], s[2]);
    const e = {
      H: colMajor(inv3(squareToQuad(sel.view ? VIEW_CORNERS[sel.view][sel.room] : r.corners))), wall: r.size,
      cam: [cx + W / 2, sc.cam[2], -cy], win: [-sc.win[0], -sc.win[1], sc.win[2], sc.win[3]],
      sunD: [-s[0] / sl, -s[2] / sl, s[1] / sl], eve: 0
    };
    const pl = [], plc = [], k = (c, f) => c.map(v => v * f);
    const lamps = (c, f) => sc.lamps.forEach(p => { pl.push(p[0] + W / 2, p[2], -p[1], 1); plc.push(...k(c, f)); });
    /* Jas okna (winL) a slunce (sunE) jsou váhy směrové složky; její velikost vždy omezuje ozáření z renderu (cap).
       winM je jas okna pro zrcadlení v laku a vosku: okno je v renderu přepálené, hodnota je nastavená od oka. */
    if (sel.light === 'vecer') {
      e.eve = 1; e.cap = 0.72;
      [-1, 1].forEach(q => { pl.push(W / 2 + q * 0.27 * W, H - 0.03, 0.38, 2); plc.push(1.85, 1.44, 0.96); });
      lamps([1.0, 0.7, 0.42], sc.lampI * 1.4);
      e.winL = k([0.3, 0.4, 0.75], 0.5); e.winM = k([0.3, 0.4, 0.75], 0.6); e.sunE = k([0.5, 0.62, 1.0], 0.03); e.envG = [0, 0.2, 0];
    } else if (sel.light === 'noc') { e.cap = 0.5; e.winL = k([0.35, 0.47, 0.85], 1.2); e.winM = k([0.35, 0.47, 0.85], 0.35); e.sunE = k([0.5, 0.62, 1.0], 0.08); e.envG = [-0.2, 0.1, 0]; }
    else { e.cap = 0.62; lamps([1.0, 0.72, 0.45], sc.lampI); e.winL = k([0.80, 0.93, 1.11], 12); e.winM = k([0.86, 0.95, 1.08], 7); e.sunE = k([1.0, 0.94, 0.84], sc.sunI); e.envG = [-0.25, 0.25, 0]; }
    while (pl.length < 16) pl.push(0, 5, 5, 0);
    while (plc.length < 12) plc.push(0, 0, 0);
    e.pl = pl; e.plc = plc;
    return e;
  }

  let room = null, det = null, current = null, mat = null, env = null, reveal = 1, raf = 0, seq = 0;

  /* popisek tlačítka světla říká, co se stane po klepnutí */
  const LIGHTS = { '': ['Rozsvítit večer', 'vecer'], vecer: ['Zhasnout', 'noc'], noc: ['Denní světlo', ''] };
  function syncStage(sel) {
    const i = ['zleva', '', 'zprava'].indexOf(sel.view);
    stage.querySelectorAll('[data-vz-view]').forEach(b => { b.disabled = i + +b.dataset.vzView < 0 || i + +b.dataset.vzView > 2; });
    const l = stage.querySelector('[data-vz-light-label]'); if (l) l.textContent = LIGHTS[sel.light][0];
  }

  function updateText(sel) {
    const d = describe(sel);
    const txt = [sel.techName, d.short, d.prov, ROOMS[sel.room].name].filter(Boolean).join(' · ');
    if (summary) summary.textContent = txt;
    const a = root.querySelector('[data-vzornik-poptat]');
    if (a) a.href = `mailto:info@trimistri.cz?subject=${encodeURIComponent(d.subject)}`;
    if (techDesc) techDesc.textContent = sel.techDesc;
    const os = $('[data-vz-options]>summary small'); if (os) os.textContent = d.prov || 'nepovinné';
    $('.tm-vz-g-shade').classList.toggle('is-off', !!sel.mix);
    stage.setAttribute('aria-label', `Ilustrace: ${sel.techName}, ${sel.mix ? 'vlastní barvy' : 'vzorek ' + sel.shadeName}${d.prov ? ', ' + d.prov : ''}, ${ROOMS[sel.room].name.toLowerCase()}`);
    syncStage(sel);
    fillSend(sel);
  }

  /* vrací, co se změnilo: 1 = plátno místnosti, 2 = plátno detailu (změna rozměru plátno vymaže, musí se překreslit) */
  function size() {
    const zm = stage.classList.contains('is-zoom'), w = Math.round(Math.min(lite.on ? (zm ? 1536 : 1024) : (zm ? 2048 : 1280), (zm ? 2.4 : 1) * stage.clientWidth * Math.min(window.devicePixelRatio || 1, 2)));
    const h = Math.round(w * 900 / 1280);
    let ch = 0;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; ch = 1; }
    return ch | (sizeDetail() ? 2 : 0);
  }
  /* detail: beton má původní velikost plátna (stejný vzhled jako dřív), ostatní techniky pevných 384 px, aby byl vidět reliéf v milimetrech */
  function sizeDetail() {
    if (!detail) return false;
    const d = detail.getBoundingClientRect();
    const tk = (picked('technika') || {}).value;
    const dw = tk === 'beton' ? Math.round(Math.min(360, Math.max(d.width || 180, 120) * Math.min(window.devicePixelRatio || 1, 2))) : 384;
    if (detail.width !== dw) { detail.width = dw; detail.height = dw; return true; }
    return false;
  }

  /* světlo v detailu: sleduje kurzor nebo prst, kreslí se jen při pohybu; při omezení pohybu je statické */
  const L0 = [-0.55, 0.35];
  let Lc = L0.slice(), Lt = L0.slice(), lraf = 0, lost = false;
  let detailReadyKey = "";
  const drawDetail = () => { if (det && mat && (mat.legacy || detailReadyKey === mat.key)) { sizeDetail(); return det.draw(mat, Lc); } };
  const lightStep = () => {
    lraf = 0;
    if (mat && mat.trav) { Lc = Lt.slice(); return; } /* travertino má světlo pevně v shaderu, překreslení by bylo stejné */
    const t0 = performance.now(), dx = Lt[0] - Lc[0], dy = Lt[1] - Lc[1];
    if (Math.hypot(dx, dy) < 0.004) Lc = Lt.slice(); else { Lc[0] += dx * 0.2; Lc[1] += dy * 0.2; lraf = requestAnimationFrame(lightStep); }
    if (det && mat && (mat.legacy || detailReadyKey === mat.key)) { det.relight(Lc); perf.frames++; perf.frameMs += performance.now() - t0; }
  };
  const aim = (x, y) => {
    if (reduce.matches || !det) return;
    Lt = [x, y];
    if (mat && mat.trav) { Lc = Lt.slice(); return; } /* travertino: světlo se nehýbe, nic se neplánuje; poloha se jen zapamatuje pro další techniku */
    if (!lraf) lraf = requestAnimationFrame(lightStep);
  };

  /* Textura pro vlastní program (architekti, designéři): plocha stěrky bez místnosti, jen s kódem vzorku v názvu souboru. */
  let texGL = null, texCv = null, texBusy = false;
  async function downloadTexture(btn) {
    if (texBusy) return;
    const label = btn.textContent, sel = read();
    texBusy = true; btn.textContent = 'Připravuji texturu…';
    try {
      if (!texGL) { texCv = document.createElement('canvas'); texCv.width = texCv.height = 2048; texGL = makeGL(texCv, 1); }
      if (!texGL || !MAT) throw new Error('bez WebGL');
      const b = matState(sel), m = Object.assign({}, b, { span: Math.max(b.span || 0, 1), texN: 1024, key: b.key + '|tex' });
      await texGL.prepare(m); await texGL.prepareMaps(m); await texGL.draw(m, [-1.15, 0.75]); /* světlo mimo výřez, textura bez skvrny odlesku */
      const blob = await new Promise(r => texCv.toBlob(r, 'image/jpeg', 0.92));
      if (!blob) throw new Error('obrázek');
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `textura-trimistri-${slug(sel.techName)}-${slug(sel.mix ? 'vlastni-barvy' : sel.shadeName)}.jpg`;
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 8000);
      btn.textContent = label;
    } catch (e) { console.error('vzornik textura:', e.message || e); btn.textContent = 'Texturu se nepovedlo připravit'; }
    /* třetí kontext s plátnem 2048x2048 a mapami po stažení hned zaniká, ať nedrží paměť grafiky do konce návštěvy */
    if (texGL) { try { const x = texGL.gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch (e) { /* nic */ } texGL = null; texCv = null; }
    texBusy = false;
  }
  document.querySelectorAll('[data-vz-tex]').forEach(b => b.addEventListener('click', () => downloadTexture(b)));

  function enterLite() {
    if (lite.on || lost) return;
    lite.on = true; stage.classList.add('is-lite'); perf.lite = Math.round(performance.now() - perf.init);
    if (room && current && env) { size(); redraw(); }
  }
  function animate() {
    cancelAnimationFrame(raf);
    const t0 = performance.now(), dur = 1150;
    const step = now => {
      const k = Math.min(1, (now - t0) / dur);
      reveal = k < 1 ? k * k * (3 - 2 * k) : 1;
      room.present(reveal, env);
      if (k < 1) raf = requestAnimationFrame(step); else settled();
    };
    raf = requestAnimationFrame(step);
  }

  /* překreslení aktuální volby bez přejezdu (změna velikosti, přiblížení) */
  function redraw() {
    if (!room || !mat || !env || lost) return;
    cancelAnimationFrame(raf); reveal = 1;
    /* zoom, změna velikosti a lehký režim nejdou mimo plán: když se ještě něco plánuje nebo grafika dělá předchozí práci, překreslení se zařadí jako poslední volba */
    if (want || running || !room.gpuIdle()) { apply(false, true); return; }
    apply(false, true);
  }

  /* Plán vykreslování. Každá volba hned změní text, výběr a poptávku, ale na grafiku se pošle jen POSLEDNÍ volba: při rychlém klikání se
     mezistavy nepečou ani nepřekládají (dřív každé kliknutí = pečení map, světlo, lupa a případně překlad shaderu techniky).
     Dál platí jedna práce naráz: další pečení začne, až grafika dokončí předchozí (časovací dotaz EXT_disjoint_timer_query, kde je,
     bez čekání na výsledek), jinak po odstupu podle času předchozí práce. První volba a volba po klidu se vykreslí hned v nejbližším snímku. */
  let want = null, running = 0, runT0 = 0, tRaf = 0, tTime = 0, busyUntil = 0;
  const GAP_MIN = 110, GAP_QUICK = 50, GAP_MAX = 450, GPU_WAIT_MAX = 3000, SUPERSEDE = 400;
  function schedule() {
    if (tRaf || tTime || !want) return;
    const now = performance.now();
    /* předchozí práce ještě čeká (překlad shaderu, stahování obrázku): novější volba ji předběhne, až čeká déle než SUPERSEDE ms;
       její výsledek se po dokončení zahodí podle seq. Na pomalé síti nebo při překladu tak jedna volba nezdrží ostatní. */
    if (running && !want.first) { const w = runT0 + SUPERSEDE - now; if (w > 0) { tTime = setTimeout(() => { tTime = 0; schedule(); }, w); return; } }
    const wait = want.first ? 0 : busyUntil - now;
    if (wait > 4) tTime = setTimeout(() => { tTime = 0; schedule(); }, wait);
    else if (!want.first && room && !room.gpuIdle()) tTime = setTimeout(() => { tTime = 0; schedule(); }, 40); /* grafika ještě dělá předchozí volbu (po GPU_WAIT_MAX se dotaz uvolní sám) */
    else tRaf = requestAnimationFrame(() => { tRaf = 0; go(); });
  }
  async function go() {
    const w = want; if (!w) return;
    want = null; running++; runT0 = performance.now();
    const t0 = runT0;
    try { await run(w); } catch (e) { fail(e); }
    finally {
      running--;
      /* odstup bez zpětné vazby od grafiky: dvojnásobek času práce (překlad a nahrání obrázků se počítají), nejvýš GAP_MAX */
      busyUntil = Math.max(busyUntil, performance.now() + Math.min(GAP_MAX, Math.max(w.quick ? GAP_QUICK : GAP_MIN, 2 * (performance.now() - t0))));
      schedule();
    }
  }
  /* Pořadí požadavků hlídá seq: apply() ho zvýší při každé volbě, výsledek starší volby se po dokončení zahodí, včetně pozdní chyby (jinak by
     zastaralý požadavek mohl vzorník shodit do statické náhrady). Plátno se odkryje při prvním platně prezentovaném výsledku, ať pochází z výchozí
     nebo z rychlé novější volby. quick = volba z posuvníku barev (bez přejezdu hladítka). */
  let live = false, startupReady = Promise.resolve();
  function apply(first, quick) {
    const sel = read();
    updateText(sel);
    return hotovy(sel);
    seq++;
    if (renderWorker) renderWorker.postMessage({op: "generation", generation: seq});
    want = { sel, first: !!(first || (want && want.first)), quick: !!quick, t: performance.now() };
    schedule();
    return Promise.resolve();
  }
  /* ZKOUŠKA: hotové obrázky z _nastroje/vyfot.mjs místo živého výpočtu.
     shortcut: jen obývák, základní odstíny a světlo; kód živého vykreslování zůstává nepoužitý, než padne rozhodnutí */
  const poster = stage.querySelector('.tm-vz-poster');
  const foto = (tech, shade, light) => `assets/img/hotove/${tech}-${shade}${light ? '-' + light : ''}.webp`;
  const nacteno = new Map();
  const nacti = url => {
    if (!nacteno.has(url)) { const i = new Image(); i.src = url; nacteno.set(url, i.decode().catch(e => { nacteno.delete(url); throw e; })); }
    return nacteno.get(url);
  };
  function hotovy(sel) {
    const my = ++seq, url = foto(sel.tech, sel.shade, sel.light);
    return nacti(url).then(() => {
      if (my !== seq) return;
      poster.src = url; current = sel; reveal = 1; settled();
      /* ostatní odstíny téže stěrky a ostatní světla předem, přepnutí je pak okamžité */
      form.querySelectorAll(`.tm-vz-swatch[data-only="${sel.tech}"]`).forEach(l => { if (!l.parentElement.classList.contains('tm-vz-rest')) nacti(foto(sel.tech, l.querySelector('input').value, sel.light)).catch(() => {}); });
      Object.keys(LIGHTS).forEach(k => nacti(foto(sel.tech, sel.shade, k)).catch(() => {}));
    }, () => {}); /* nenačtený obrázek nechá předchozí, další klepnutí ho zkusí znovu */
  }
  async function run(w) {
    const sel = w.sel, quick = w.quick, first = w.first;
    const my = seq, prev = current;
    try {
      const roomChanged = !prev || prev.room !== sel.room || prev.light !== sel.light || prev.view !== sel.view;
      const m = matState(sel);
      let imgs = null;
      if (roomChanged) stage.classList.add('is-loading');
      await startupReady;
      if (my !== seq) return;
      const jobs = [room.prepare(m, () => my !== seq)];
      if (roomChanged) jobs.push(loadRoom(sel.room, sel.light, sel.view).then(i => { imgs = i; }));
      await Promise.all(jobs);
      if (my !== seq) return; /* mezitím přišla novější volba */
      const nextEnv = roomChanged ? envState(sel) : env;
      await room.prepareMaps(m, nextEnv, () => my !== seq);
      if (my !== seq) return;
      if (imgs) { await room.setImages(imgs[0], imgs[1]); if (my !== seq) return; env = nextEnv; }
      stage.classList.remove('is-loading');
      current = sel; mat = m;
      cancelAnimationFrame(raf);
      const instant = first || quick || (roomChanged && prev) || reduce.matches;
      const hasPrev = await room.draw(mat, env, !instant);
      if (my !== seq) return;
      const d = det; /* zastaralá příprava (e.stale) ani chyba starší volby lupu nevypnou: rozhoduje jen aktuální volba a tentýž vykreslovač */
      detReady = d ? d.prepare(m, () => my !== seq).then(() => d.prepareMaps(m, null, () => my !== seq)).then(() => { if (my === seq && det === d) { detailReadyKey = m.key; return drawDetail(); } }).catch(e => { if (!e.stale && my === seq && det === d) { detail.hidden = true; det = null; } }) : Promise.resolve();
      const reveal1 = !live; /* první platně prezentovaný výsledek */
      if (reveal1) { live = true; stage.classList.add('is-live'); perf.first = Math.round(performance.now() - perf.init); }
      if (instant || !hasPrev) {
        reveal = 1; await room.present(1, env);
        /* po odkrytí se plátno a lupa přeměří zvlášť (lupa byla do té doby skrytá); překreslí se jen to, co změnilo rozměr */
        if (reveal1) { const ch = size(); if (ch & 1) redraw(); else if (ch & 2) drawDetail(); }
        settled();
      } else animate();
    } catch (e) { if (my === seq) throw e; /* pozdní chyba zastaralé volby se zahodí */ }
  }
  const fail = e => { if (e && window.console) console.error('vzornik:', e && e.message ? e.message : e); root.classList.add('vzornik--static'); stage.classList.remove('is-loading'); buildCard(); };

  function init() {
    perf.init = performance.now();
    apply(true).catch(fail);
    return; /* ZKOUŠKA: grafika se vůbec nespouští */
    if (!MAT) { root.classList.add('vzornik--static'); updateText(read()); buildCard(); return; }
    room = makeGL(canvas, 0);
    if (!room) { root.classList.add('vzornik--static'); updateText(read()); buildCard(); return; }
    if (detail) det = makeGL(detail, 1);
    if (!det && detail) detail.hidden = true;
    size();
    if (workerEnabled) {
      const initial = read(), initialEnv = envState(initial);
      const options = {stukefekt: +(picked('stukefekt')?.value || 0), stukpovrch: +(picked('stukpovrch')?.value || 0), setaefekt: +(picked('setaefekt')?.value || 0)};
      const templates = techInputs.map(input => {
        const shade = form.querySelector(`.tm-vz-swatch[data-only="${input.value}"] input[data-default]`);
        return matState({...initial, tech: input.value, color: shade?.dataset.color || initial.color, sheen: shade?.dataset.sheen || '', o: options,
          prov: +(picked('provedenim')?.value || 0), variant: picked('provedeni')?.value || 'klasicke'});
      });
      stage.classList.add('is-loading'); stage.setAttribute('aria-busy', 'true');
      const loading = document.createElement('span'); loading.className = 'tm-vz-loading'; loading.setAttribute('role', 'status'); loading.textContent = 'Načítám vzorník…'; stage.append(loading);
      startupReady = (async () => {
        const t0 = performance.now();
        try { for (const m of templates) { if (lost) throw new Error('Grafika není dostupná'); await room.warm(m, initialEnv); if (lost) throw new Error('Grafika není dostupná'); if (det) await det.warm(m, initialEnv); } }
        finally { perf.warmMs = Math.round(performance.now() - t0); loading.remove(); stage.removeAttribute('aria-busy'); }
      })();
    }
    apply(true).catch(fail);
    let t = 0;
    window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { size(); redraw(); }, 150); });
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; want = null; seq++; cancelAnimationFrame(raf); cancelAnimationFrame(lraf); lraf = 0; det = null; stage.classList.remove('is-loading'); root.classList.add('vzornik--static'); dropCard(); buildCard(); });
    if (detail) detail.addEventListener('webglcontextlost', e => { e.preventDefault(); detail.hidden = true; det = null; });
    /* po obnově kontextu (reset ovladače grafiky, nedostatek paměti) se programy a textury vytvoří znovu a vzorník pokračuje s poslední volbou */
    canvas.addEventListener('webglcontextrestored', () => {
      const r = makeGL(canvas, 0); if (!r) return;
      room = r; lost = false; root.classList.remove('vzornik--static'); current = null; mat = null;
      if (detail && !det) { det = makeGL(detail, 1); detail.hidden = !det; }
      size(); apply(true).catch(fail);
    });
    if (detail) detail.addEventListener('webglcontextrestored', () => {
      if (det) return;
      det = makeGL(detail, 1); detail.hidden = !det;
      if (det && mat) detReady = det.prepare(mat).then(() => det.prepareMaps(mat)).then(() => { detailReadyKey = mat.key; drawDetail(); }).catch(() => { detail.hidden = true; det = null; });
    });
    /* Překlad shaderu techniky předem, ale jen když se na ni člověk zastaví (najetí nebo fokus aspoň 350 ms), nic jiného se zrovna nevykresluje
       a od posledního předběžného překladu uplynulo aspoň 1,5 s. Dřív se překládalo při každém přejetí myší přes seznam, v obou kontextech
       naráz; na studené mezipaměti ovladače to byly sekundy práce všech jader při pouhém pohybu myši. Do lupy se překládá až při výběru. */
    let preLast = -1e9;
    form.querySelectorAll('input[name="technika"]').forEach(i => {
      let t = 0, idle = 0, armed = false, gen = 0;
      const go = token => {
        t = 0;
        if (token !== gen || !armed || !room || lost || document.hidden || want || running || performance.now() - preLast < 1500) return;
        preLast = performance.now();
        const r = room, my = seq;
        /* čekající předpřeklad se vynechá, když se položka opustí, vybere se něco jiného nebo se vzorník obnoví (vybraná položka ho potřebuje sama) */
        const stale = () => token !== gen || !armed || lost || room !== r || my !== seq;
        const m = matState(Object.assign({}, read(), { tech: i.value })); r.prepare(m, stale).catch(() => {});
      };
      const stop = () => { clearTimeout(t); t = 0; gen++; armed = false; if (idle && 'cancelIdleCallback' in window) cancelIdleCallback(idle); idle = 0; };
      const pre = () => {
        stop(); armed = true; const token = gen;
        t = setTimeout(() => { t = 0; if ('requestIdleCallback' in window) idle = requestIdleCallback(() => { idle = 0; go(token); }, { timeout: 1200 }); else go(token); }, 350);
      };
      i.addEventListener('focus', pre); i.addEventListener('blur', stop);
      const l = i.closest('label'); if (l) { l.addEventListener('pointerenter', pre); l.addEventListener('pointerleave', stop); }
    });
  }

  /* kombinace marmorina: hotová volba předvyplní tři barvy, vlastní úprava přepne na „Vlastní“ */
  const MIXES = { tyrkys: ['#57a8c7', '#d1e8ed', '#a88564'], bily: ['#e0ded6', '#999999', '#c29e61'], tmavy: ['#2b2e30', '#6b6e70', '#c79e54'] };
  const own = form.querySelector('input[name="kombinace"][value="vlastni"]');
  const pickers = [1, 2, 3].map(i => form.querySelector(`input[name="barva${i}"]`));
  const plain = form.querySelector('input[name="kombinace"][value=""]');
  const mixOn = () => plain && !plain.checked && (picked('technika') || {}).value === 'marmorino';
  form.addEventListener('change', e => {
    const t = e.target;
    if (t.closest('[data-vzornik-send]')) return; /* psaní do poptávky vizualizaci nepřekresluje */
    if (t.name === 'technika') wanted = t.value;
    if (t.name === 'odstin') { lastShade[t.closest('.tm-vz-swatch').dataset.only] = t.value; if (mixOn()) plain.checked = true; }
    const m = t.name === 'kombinace' && MIXES[t.value];
    if (m) pickers.forEach((p, i) => { p.value = m[i]; });
    if (pickers.includes(t)) return; /* barvy se překreslují už při tažení (input) */
    apply(false).catch(fail);
  });
  /* klepnutí na už vybraný odstín vrátí jednobarevné marmorino */
  form.addEventListener('click', e => { if (e.target.matches('.tm-vz-swatch input') && mixOn()) { plain.checked = true; apply(false).catch(fail); } });
  let pickT = 0;
  pickers.forEach(p => p && p.addEventListener('input', () => {
    own.checked = true;
    const sel = read(); updateText(sel);
    if (!room || !current || current.tech !== 'marmorino' || !env) return;
    cancelAnimationFrame(pickT);
    pickT = requestAnimationFrame(() => apply(false, true).catch(fail)); /* stejná kontrola pořadí jako u ostatních voleb */
  }));
  form.addEventListener('submit', e => e.preventDefault());
  /* přiblížení: tlačítko zapne 2,4x, myší nebo prstem se posouvá výřez */
  const zoomBtn = root.querySelector('[data-vzornik-zoom]');
  const pan = e => {
    const r = stage.getBoundingClientRect();
    aim(((e.clientX - r.left) / r.width * 2 - 1) * 0.9, (1 - (e.clientY - r.top) / r.height * 2) * 0.75);
    if (!stage.classList.contains('is-zoom')) return;
    const c = v => Math.max(0, Math.min(100, v));
    let x = (e.clientX - r.left) / r.width * 100, y = (e.clientY - r.top) / r.height * 100;
    if (e.pointerType === 'touch') { x = 100 - x; y = 100 - y; }
    canvas.style.transformOrigin = `${c(x)}% ${c(y)}%`;
  };
  if (zoomBtn) zoomBtn.addEventListener('click', () => {
    const on = stage.classList.toggle('is-zoom');
    zoomBtn.textContent = on ? 'Oddálit' : 'Přiblížit'; zoomBtn.setAttribute('aria-pressed', on);
    canvas.style.transformOrigin = '50% 45%'; canvas.style.transform = on ? 'scale(2.4)' : '';
    if (room && current) { size(); redraw(); }
  });
  stage.addEventListener('pointermove', pan);
  stage.addEventListener('pointerleave', () => aim(L0[0], L0[1]));
  /* Ovládání přímo ve vizuálu: pohled tažením do stran (nebo šipkami), světlo malým tlačítkem. */
  const VIEWS = ['zleva', '', 'zprava'];
  const hidView = form.querySelector('input[name="pohled"]'), hidLight = form.querySelector('input[name="svetlo"]');
  const setHidden = (i, v) => { if (i.value === v) return; i.value = v; i.dispatchEvent(new Event('change', { bubbles: true })); };
  const stepView = () => {}; /* ZKOUŠKA: boční pohledy hotové obrázky nemají */
  stage.querySelectorAll('[data-vz-view]').forEach(b => b.addEventListener('click', () => stepView(+b.dataset.vzView)));
  stage.querySelector('[data-vz-light]').addEventListener('click', () => setHidden(hidLight, LIGHTS[hidLight.value][1]));
  stage.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); stepView(e.key === 'ArrowLeft' ? -1 : 1); } });
  let drag = null;
  stage.addEventListener('pointerdown', e => {
    if (e.button > 0 || e.target.closest('button') || stage.classList.contains('is-zoom')) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; stage.classList.add('is-dragging');
    try { stage.setPointerCapture(e.pointerId); } catch (err) { /* bez zachycení ukazatele tažení funguje uvnitř obrázku */ }
    if (room) { const s = read(); VIEWS.forEach(v => loadRoom(s.room, s.light, v).catch(() => {})); }
  });
  stage.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) < Math.max(36, stage.clientWidth * 0.09) || Math.abs(dx) < Math.abs(dy) * 1.2) return;
    stepView(dx > 0 ? -1 : 1); drag.x = e.clientX; drag.y = e.clientY; /* táhnu doprava = dívám se víc zleva */
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => stage.addEventListener(n, () => { drag = null; stage.classList.remove('is-dragging'); }));
  /* Na úzké obrazovce stojí náhled mezi výběrem stěrky a odstíny a nelepí se, takže nic nezakrývá. */
  const main = root.querySelector('.tm-vz-main'), shadeSet = form.querySelector('.tm-vz-g-shade'), narrow = window.matchMedia('(max-width:991px)');
  const place = () => { if (narrow.matches) main.prepend(stage); else main.append(stage); }; /* náhled místnosti je vždy první, výběr pod ním */
  place();
  narrow.addEventListener('change', () => { place(); if (room && current) { size(); redraw(); } });
  /* předem načíst místnost při najetí nebo fokusu, přepnutí je pak okamžité */
  form.querySelectorAll('input[name="mistnost"]').forEach(i => {
    const pre = () => { if (room) loadRoom(i.value, read().light, read().view).catch(() => {}); };
    i.addEventListener('focus', pre); i.closest('label')?.addEventListener('pointerenter', pre);
  });
  updateText(read());

  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); init(); } }, { rootMargin: '400px 0px' });
    io.observe(root);
  } else init();

  /* CTA: předvyplní poptávku (služba, technika, odstín, místnost) a přesune k formuláři */
  if (cta) cta.addEventListener('click', e => {
    const sel = read();
    const service = document.getElementById('service');
    const msg = document.getElementById('message');
    if (!service || !msg) return;
    e.preventDefault();
    if ([...service.options].some(o => o.value === 'Dekorativní stěrky')) {
      service.value = 'Dekorativní stěrky';
      service.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const line = `Ze vzorníku na webu: ${describe(sel).rows.map(r => r.join(': ')).join('; ')} (barvy orientační).`;
    const rest = msg.value.split('\n').filter(l => !l.startsWith('Ze vzorníku na webu:')).join('\n').replace(/^\n+/, '');
    msg.value = line + (rest ? '\n' + rest : '\n');
    msg.dispatchEvent(new Event('input', { bubbles: true }));
    const target = document.getElementById('poptavka') || msg;
    target.scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth', block: 'start' });
    const name = document.getElementById('name');
    setTimeout(() => (name && !name.value ? name : msg).focus({ preventScroll: true }), reduce.matches ? 0 : 450);
  });
})();

/* Telefon: místnost, stěrka a odstín jako rozbalovací nabídky (Roman 6. 12.) */
(() => {
  const form = document.querySelector('[data-vzornik-form]'); if (!form) return;
  const sets = ['room', 'tech', 'shade'].map(k => form.querySelector('.tm-vz-g-' + k)).filter(Boolean);
  const dds = sets.map(fs => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tm-vz-dd'; b.setAttribute('aria-expanded', 'false');
    fs.querySelector('legend').after(b); fs.classList.add('has-dd');
    b.addEventListener('click', () => { const open = !fs.classList.contains('is-open'); sets.forEach(x => toggle(x, x === fs && open)); });
    fs.addEventListener('click', e => { if (e.target.matches('input[type="radio"]')) { toggle(fs, false); sync(); } });
    fs.addEventListener('keydown', e => { if (e.key === 'Escape') { toggle(fs, false); b.focus(); } });
    return b;
  });
  function toggle(fs, open) { fs.classList.toggle('is-open', open); fs.querySelector('.tm-vz-dd').setAttribute('aria-expanded', String(open)); }
  function sync() {
    sets.forEach((fs, i) => {
      const c = fs.querySelector('input[type="radio"]:checked'); if (!c) return;
      const label = c.closest('label'), b = dds[i]; b.textContent = '';
      /* kombinace marmorina nahrazuje odstín: nabídka nesmí ukazovat barvu, která na stěně není */
      const mix = c.name === 'odstin' && form.querySelector('input[name="kombinace"]:checked');
      const on = !!mix && !!mix.value && (form.querySelector('input[name="technika"]:checked') || {}).value === 'marmorino';
      if (c.name === 'odstin') form.classList.toggle('is-mix', on);
      if (on) { const s = document.createElement('i'), k = [1, 2, 3].map(n => form.querySelector(`input[name="barva${n}"]`).value); s.style.background = `linear-gradient(135deg,${k[0]} 0 40%,${k[1]} 40% 70%,${k[2]} 70%)`; b.append(s, mix.dataset.name); }
      else if (c.dataset.color && c.name === 'odstin') { const s = document.createElement('i'); s.style.background = c.dataset.color; b.append(s, 'vzorek ' + c.dataset.name); }
      else b.append((label.querySelector('b') || label.querySelector('span') || label).textContent.trim());
    });
  }
  form.addEventListener('change', () => setTimeout(sync, 0));
  form.addEventListener('input', () => setTimeout(sync, 0));
  form.addEventListener('click', () => setTimeout(sync, 0));
  document.addEventListener('click', e => { if (e.target.closest('[data-insp]')) setTimeout(sync, 0); });
  sync(); setTimeout(sync, 600);
})();
