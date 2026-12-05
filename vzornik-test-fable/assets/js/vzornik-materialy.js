/* Vzorník stěrek: materiály. Pro každou techniku jeden krátký fragment shader, který do mapy v metrech stěny
   zapíše fyzikální popis povrchu: barvu (albedo), drsnost, kov, směr tahů (anizotropie), lak, výšku v mm a dutiny.
   Mapy se pečou jen při změně volby; světlo se pak počítá zvlášť (vzornik-sterky.js).
   Velikosti prvků jsou v metrech podle rozboru (zrno, tahy, terče, žilky); oktávy menší než texel se vynechávají. */
(() => {
  'use strict';
  const HEAD = `
precision highp float;
varying vec2 vUv;
uniform vec2 uOrg,uSpan;
uniform float uFp,uOut,uSeed,uNS,uHR;
uniform vec3 uCol,uCol2,uM0,uM1,uM2;
uniform vec4 uA,uB;
/* c barva, r drsnost, m kov, an směr a síla anizotropie, tl náklon lupínků, co lak, h výška (mm), cav dutiny pod rozlišením */
struct S{vec3 c;float r;float m;vec2 an;vec2 tl;float co;float h;float cav;};
float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
vec2 hash2(vec2 p){vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));p3+=dot(p3,p3.yzx+33.33);return fract((p3.xx+p3.yz)*p3.zy);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*noise(p);p=p*2.03+vec2(17.1,9.2);a*=.5;}return v;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
float lum(vec3 c){return dot(c,vec3(.3,.55,.15));}
/* viditelnost prvku velikosti s (m) při stopě texelu uFp: pod 1 texel mizí, nad 2,6 texelu je plná */
float vis(float s){return smoothstep(.9,2.6,s/uFp);}
/* fbm se stopou: oktávy menší než texel se vynechají (antialiasing podle měřítka) */
float fbmA(vec2 p,float f){float v=0.,a=.5;vec2 q=p*f;float wl=1./f;
 for(int i=0;i<5;i++){v+=a*vis(wl)*(noise(q)-.5);q=q*2.03+vec2(17.1,9.2);wl*=.4926;a*=.5;}return v;}
float nz(vec2 p,float f){return (noise(p*f)-.5)*vis(1./f);}
/* zrno pod rozlišením: v detailu jemný šum na úrovni pixelu, v místnosti se neprojeví */
float micro(vec2 p,float k){return (noise(p/(uFp*1.35)+k)-.5)*step(uFp,.0016);}
/* zrnitost v měřítku texelu (0..1): zastupuje prvky menší než rozlišení mapy, aby se nevzorkoval šum hustší než texel */
float grit(vec2 p,float k){return noise(p/(uFp*1.6)+k);}
/* průsvitná vrstva: v = o kolik je vrstva tenčí (+) nebo silnější (−); tmavé odstíny mají větší kontrast než světlé */
vec3 tint(vec3 b,float v){return mix(b*(1.+v),pow(max(b,vec3(.002)),vec3(1.-v)),.5);}
/* tahy nástroje: mřížka cs (m), v každé buňce jeden tah s poloosami sz (m) a úhlem a0 ± av/2; pozdější tah překrývá dřívější.
   en = roztřepení okraje, sf = měkkost okraje (0,3 měkký … 0,75 ostrý).
   Vrací tón tahu (-.5..+.5); ed = okraj (0 střed, 1 hrana nebo mimo tah), dir = směr tahu, lc = místní souřadnice (-1..1),
   ex = (dvě náhodná čísla tahu -1..1 pro náklon lupínků, vlákna po štětinách nebo hraně nástroje -.5..+.5, pokrytí tahem 0..1). */
float strokes(vec2 p,float cs,vec2 sz,float a0,float av,float sd,float en,float sf,out float ed,out vec2 dir,out vec2 lc,out vec4 ex){
 vec2 g=floor(p/cs);float tone=0.;ed=1.;dir=vec2(cos(a0),sin(a0));lc=vec2(0.);ex=vec4(0.);
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
  vec2 c=g+vec2(float(i),float(j));vec2 r=hash2(c+sd),r2=hash2(c+sd+41.7);
  float an=a0+(r2.x-.5)*av,cA=cos(an),sA=sin(an);
  vec2 d=p-(c+r)*cs;vec2 q=vec2(cA*d.x+sA*d.y,-sA*d.x+cA*d.y);
  q.y+=q.x*q.x*(r2.y-.5)*.6/sz.x;
  vec2 e=q/(sz*(.75+.5*hash(c+sd+5.3)));
  float dd=length(e)+(noise(q*(3./sz.y)+c*7.3)-.5)*en;
  float m=1.-smoothstep(sf,1.,dd);
  tone=mix(tone,hash(c+sd+9.9)-.5,m);ed=mix(ed,smoothstep(.35,1.,dd),m);dir=mix(dir,vec2(cA,sA),m);lc=mix(lc,e,m);
  ex=mix(ex,vec4(hash2(c+sd+77.7)*2.-1.,noise(vec2(e.x*2.5,e.y*26.)+c*3.7)-.5,1.),m);}
 dir=normalize(dir+vec2(1e-4,0.));
 return tone;}
/* buňky (Voronoi): x = vzdálenost k nejbližšímu středu, y = k druhému, z = náhodné číslo buňky */
vec3 voro(vec2 x){vec2 g=floor(x),f=fract(x);float d1=8.,d2=8.,id=0.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 o=vec2(float(i),float(j));vec2 q=o+hash2(g+o)-f;float d=dot(q,q);
  if(d<d1){d2=d1;d1=d;id=hash(g+o+3.1);}else if(d<d2){d2=d;}}
 return vec3(sqrt(d1),sqrt(d2),id);}
void surf(vec2 p,out S s);
void main(){
 vec2 p=uOrg+vUv*uSpan;S s;surf(p,s);
 float dth=(hash(gl_FragCoord.xy+uOut*19.)-.5)/255.;
 if(uOut<.5){gl_FragColor=vec4(sqrt(clamp(s.c,0.,1.))+dth,clamp(s.r,.04,1.)+dth);}
 else if(uOut<1.5){
  S sx;S sy;float e=uFp;surf(p+vec2(e,0.),sx);surf(p+vec2(0.,e),sy);
  /* sklon se ukládá odmocninově: jemné sklony hladkých ploch mají stejnou přesnost jako hrany důlků */
  vec2 sl=clamp((vec2(s.h-sx.h,s.h-sy.h)/(e*1000.)+s.tl)/uNS,-1.,1.);sl=sign(sl)*sqrt(abs(sl));
  gl_FragColor=vec4(sl*.5+.5+dth,clamp(s.h/uHR+.5,0.,1.),clamp(s.cav,0.,1.));}
 else{gl_FragColor=vec4(clamp(s.m,0.,1.),clamp(s.an,-1.,1.)*.5+.5,clamp(s.co,0.,1.));}
}
#define S0 S(vec3(0.),.8,0.,vec2(0.),vec2(0.),0.,0.,0.)
`;

  const T = {};

  /* Benátský štuk = Oikos Raffaello Decor Stucco. uA.x efekt (0 Venezia, 1 Firenze, 2 Carrara, 3 Milano), uA.y povrch (0 mat, 1 polomat, 2 lesk s voskem, 3 perleť). */
  T.stuk = `
/* tah po hraně nerezového hladítka: dlouhá hranatá stopa, jedna dlouhá strana ostrá, druhá se vytrácí.
   Směry tahů tvoří vějíře (mění se plynule po stěně). Vrací tón -.5..+.5, hr = světlá (+) nebo tmavší (-) hrana. */
float blade(vec2 p,float cs,vec2 sz,float sd,out float hr,out vec2 dir){
 vec2 g=floor(p/cs);float tone=0.;hr=0.;dir=vec2(1.,0.);
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
  vec2 c=g+vec2(float(i),float(j));vec2 r=hash2(c+sd),r2=hash2(c+sd+41.7);
  vec2 cp=(c+.1+.8*r)*cs;
  float an=noise(cp*1.05+sd*.37)*7.5+(r2.x-.5)*.9;
  float cA=cos(an),sA=sin(an);vec2 d=p-cp;vec2 q=vec2(cA*d.x+sA*d.y,-sA*d.x+cA*d.y);
  q.y+=q.x*q.x*(r2.y-.5)*.35/sz.x;
  vec2 h=sz*(.7+.6*hash(c+sd+5.3));
  float rag=(noise(q*vec2(26.,110.)+c*7.3)-.5)*.012+(noise(q*vec2(90.,420.)+c*3.1)-.5)*.006*vis(.004);
  float aa=max(uFp*.9,.0007);
  float top=h.y-q.y+rag*.45;
  float skew=(hash(c+sd+2.2)-.5)*1.6;
  float ends=1.-smoothstep(h.x*.8,h.x,abs(q.x+q.y*skew)+rag*2.2);
  float m=smoothstep(-aa,aa,top)*smoothstep(0.,h.y*1.7,q.y+h.y+rag*1.8)*ends;
  float line=(1.-smoothstep(0.,max(.0019,uFp*1.25),abs(top)))*ends*step(.35,hash(c+sd+3.9));
  hr=hr*(1.-m)+line*(hash(c+sd+6.1)>.42?1.:-1.);
  tone=mix(tone,hash(c+sd+9.9)-.5,m);dir=mix(dir,vec2(cA,sA),m);}
 dir=normalize(dir+vec2(1e-4,0.));return tone;}
void surf(vec2 p,out S s){
 s=S0;vec3 b=lin(uCol);float ef=uA.x,fn=uA.y;
 vec2 wp=p+vec2(fbmA(p+3.,2.3),fbmA(p+14.,2.3))*.10;
 float ed=1.,e2=1.,t1=0.,t2=0.,ln=0.,sc=0.,tk=.22,lk=.035,lh=.006;vec2 d1=vec2(1.,0.),d2=d1,l1,l2;vec4 x1=vec4(0.),x2=vec4(0.);
 float vh=0.,vt=0.,t3=0.;vec2 d3=vec2(1.,0.);
 if(ef<.5){ /* Venezia: tři tenké vrstvy po hraně hladítka, ostré světlejší a tmavší plošky (předloha: leštěný štuk) */
  float h1,h2,h3;
  t1=blade(wp,.36,vec2(.27,.07),5.+uSeed,h1,d1);
  t2=blade(wp+2.3,.22,vec2(.165,.042),23.,h2,d2);
  t3=blade(wp+5.1,.125,vec2(.092,.024),47.,h3,d3);
  vh=h1*.7+h2*.55+h3*.4;vt=1.;
  ed=1.;e2=smoothstep(.0,.3,abs(t2));x1=vec4(t1*2.,t3*2.,0.,0.);x2=vec4(t2*2.,t1*2.,0.,0.);
 }else if(ef<1.5){ /* Firenze: krátké malé tahy špachtlí, částečně se překrývají: síť jemných hran */
  t1=strokes(wp,.065,vec2(.05,.03),0.,3.14,5.+uSeed,.3,.7,ed,d1,l1,x1);
  t2=strokes(wp+2.3,.045,vec2(.036,.022),0.,3.14,23.,.3,.7,e2,d2,l2,x2);
  ln=(1.-smoothstep(0.,.07,abs(ed-.86)))+(1.-smoothstep(0.,.07,abs(e2-.86)))*.7;tk=.12;lk=.075;lh=.02;
 }else if(ef<2.5){ /* Carrara: kresba přesahů a dlouhé tenké žilky hranou hladítka */
  t1=strokes(wp,.3,vec2(.25,.12),0.,3.14,5.+uSeed,.6,.35,ed,d1,l1,x1);
  t2=strokes(wp+2.3,.18,vec2(.15,.07),0.,3.14,23.,.6,.35,e2,d2,l2,x2);tk=.16;
  ln=(1.-smoothstep(0.,.05,abs(ed-.84)))*.4;
  for(int k=0;k<3;k++){float fk=float(k),a=hash(vec2(fk,7.)+uSeed)*3.14;vec2 dr=vec2(cos(a),sin(a));
   float u=dot(wp,dr),w=dot(wp,vec2(-dr.y,dr.x))/.24+fk*.37,cell=floor(w);
   float y=(fract(w)-.2-.6*hash(vec2(cell,fk+2.)))*.24+(noise(vec2(u*1.6,cell))-.5)*.03;
   float seg=smoothstep(.42,.58,noise(vec2(u*2.2+cell*7.,cell+fk*3.)));
   float wv=.0013,we=max(wv,uFp*.9);
   sc=max(sc,(1.-smoothstep(0.,we,abs(y)))*min(1.,wv/we*1.5)*seg);}
 }else{ /* Milano: drobné různorodé plošky obtiskem plochy hladítka */
  vec3 v1=voro(wp*21.+uSeed*9.),v2=voro(rot(.6)*wp*33.+7.);
  float k2=step(.45,v2.z);
  t1=v1.z-.5;t2=(v2.z-.5)*k2;
  ln=(1.-smoothstep(0.,.09,v1.y-v1.x))*(1.-k2)+(1.-smoothstep(0.,.09,v2.y-v2.x))*k2;
  float a=mix(v1.z,v2.z,k2)*6.283;d1=vec2(cos(a),sin(a));d2=d1;tk=.14;x1=vec4(sin(a*7.),cos(a*5.),0.,0.);x2=x1;
 }
 float cl=fbmA(wp+uSeed,2.1),md=fbmA(wp+5.,5.6),fi=fbmA(wp,14.);
 float K=fn<.5?.85:fn<1.5?1.:1.2;
 float tone=t1*.6+t2*.4;
 float v=(cl*.5+md*.42+tone*tk+fi*.14)*K;
 vec3 c=tint(b,v)*(1.-ln*lk*K);
 c=mix(c,min(b*1.25+.05,vec3(1.)),sc*.5);
 s.h=tone*.01+fi*.003-ln*lh+sc*.01+micro(p,2.)*.001;
 s.tl=vec2(fbmA(p+7.,4.),fbmA(p+19.,4.))*.03;
 float gl=clamp(.5+tone*.8+cl*.6-ln*.3,0.,1.);
 if(vt>.5){
  float K2=fn<.5?.8:fn<1.5?.92:1.08;
  v=(cl*.36+md*.22+t1*.46+t2*.36+t3*.24+fi*.08)*K2;
  c=tint(b,v);
  c=mix(c,min(b*1.2+.07,vec3(1.)),clamp(vh,0.,1.)*.5*K2);
  c*=1.-clamp(-vh,0.,1.)*.24*K2;
  /* shluky drobných světlých teček, kde hladítko materiál jen otřelo */
  float sp=smoothstep(.62,.76,noise(wp*5.5+11.))*smoothstep(.62,.74,noise(p*390.+3.)*.62+noise(rot(.7)*p*930.+8.)*.38)*vis(.0028);
  c=mix(c,min(b*1.3+.1,vec3(1.)),sp*.38);
  s.h=(t1+t2)*.004+fi*.002+micro(p,2.)*.0007;
  s.tl=vec2(-d1.y,d1.x)*t1*.021+vec2(-d2.y,d2.x)*t2*.016+vec2(-d3.y,d3.x)*t3*.008+vec2(fbmA(p+7.,3.),fbmA(p+19.,3.))*.012;
  gl=clamp(.5+t1*.7+t2*.6+cl*.5,0.,1.);}
 if(fn<.5){s.r=.52-gl*.08;}
 else if(fn<1.5){s.r=.42-gl*.08;s.co=.55;}
 else if(fn<2.5){s.r=.27-gl*.11;s.co=vt>.5?clamp(.78+t1*.55+t2*.4,.35,1.):1.;}
 else{ /* Finitura Madreperlata: perleťové lupínky se rovnají podle tahu, plošky se rozsvěcují podle úhlu */
  float k2=1.-smoothstep(.6,1.,e2);vec2 dd=normalize(mix(d1,d2,k2)+vec2(1e-4,0.));
  s.r=.38-gl*.08;s.co=.6;s.m=.42;s.an=dd*.3;
  vec4 ex=mix(x1,x2,k2);s.tl+=vec2(-dd.y,dd.x)*ex.x*.05+dd*ex.y*.03;
  c=mix(c,vec3(lum(c))*1.06+.03,.3);}
 s.c=c;}`;

  /* Marmorino Naturale. uA.x provedení (0 Naturale, 1 kartáč vodorovně, 2 kartáč svisle, 3 struktura, 4 Fine, 5 Lucido, 6 Shabby),
     uA.y kombinace tří barev (uM0–uM2), uB kovová úprava (x zap., y síla, z lesk), uCol2 druhý odstín pro Shabby. */
  T.marmorino = `
void surf(vec2 p,out S s){
 s=S0;vec3 b=lin(uCol);float pv=uA.x;
 float fine=step(3.5,pv),luc=step(4.5,pv)*step(pv,5.5),shb=step(5.5,pv),str=step(2.5,pv)*step(pv,3.5);
 float ed,e2;vec2 dir,d2,lc,l2;
 vec2 wp=p+vec2(fbmA(p+3.,2.),fbmA(p+14.,2.))*.08;
 vec4 x1,x2;
 float st=strokes(wp,.14,vec2(.11,.055),0.,3.14,3.+uSeed,.7,.35,ed,dir,lc,x1);
 float st2=strokes(wp+3.7,.09,vec2(.07,.035),0.,3.14,17.,.7,.35,e2,d2,l2,x2);
 float cl=fbmA(wp+uSeed*5.,1.8),md=fbmA(wp+7.,5.),gm=micro(p,1.);
 float v=cl*.35+md*.28+st*.14+st2*.09;
 /* hrubší světlejší ostrůvky 2–10 cm, kde hladítko povrch nezatáhlo; zrno do 0,8 mm (Fine do 0,3 mm) */
 float zt=mix(mix(.60,.68,fine),.52,str);
 float z=fbm(wp*7.+uSeed*9.)*.7+fbm(wp*23.+4.)*.3;
 float zone=smoothstep(zt-.03,zt+.03,z+nz(p,140.)*.04);
 float ga=mix(1.,.4,fine);
 float pn=noise(p*700.)*.6+noise(p*1500.+3.)*.4,vp=vis(.0012);
 float pit=mix(.18*(.5+grit(p,3.)),smoothstep(.57,.67,pn),vp)*(.3+.7*zone);
 float h=md*.06+st*.04+gm*.035*ga-pit*.28*ga*vp+zone*(.04+nz(p,75.)*.30+nz(p,210.)*.16)*ga;
 float cav=pit*(1.-vp)*.26*ga,dep=zone*.5+pit*.5;
 vec3 c=tint(b,v)*(1.+zone*.07*ga-pit*.10*vp*ga)*(1.+gm*.065*ga);
 float r=mix(.84,.74,fine)-st*.06+zone*.08;
 if(pv>.5&&pv<2.5){ /* kartáčované: husté jemné rýhy ve směru tahu */
  vec2 pp=pv>1.5?p.yx:p;vec2 q=pp;q.y+=fbmA(pp*vec2(.5,1.6),1.)*.1;
  float g=noise(vec2(pp.x*1.7+fbm(pp*vec2(.6,2.))*2.,q.y*430.+fbm(pp*vec2(.4,9.))*3.)),vg=vis(.0023);
  float d=smoothstep(.52,.82,g)*(.55+.45*noise(vec2(pp.x*2.2,q.y*7.))),l=1.-smoothstep(.2,.42,g);
  c*=1.+(l*.10-d*.22)*vg+(fbm(vec2(q.x*.8,q.y*11.))-.5)*.14;h+=(l*.1-d*.22)*vg;cav+=mix(.25,d,vg)*(1.-vg)*.3;dep=max(dep,mix(.25,d,vg));r=min(1.,r+.05);
  s.an=(pv>1.5?vec2(0.,1.):vec2(1.,0.))*.5;}
 if(str>.5){ /* strukturované: hrubší reliéf po hladítku */
  float e3;vec2 d3,l3;vec4 x3;float t3=strokes(p+9.,.2,vec2(.17,.09),0.,3.14,29.,.7,.6,e3,d3,l3,x3);
  float rg=fbmA(p+3.,22.)*.5+nz(p,60.)*.3;
  h+=t3*.5+rg*.9+smoothstep(.6,.95,e3)*.25;c*=1.+rg*.2+t3*.08;r=.86;dep=max(dep,1.-smoothstep(-.2,.05,rg));}
 if(luc>.5){r=.36-st*.1;s.co=.65;c*=.95*(1.+st*.05+cl*.04);}
 if(shb>.5){ /* Shabby: střídavé pásy dvou odstínů propojené do sebe */
  vec3 b2=lin(uCol2);float e3;vec2 d3,l3;vec4 x3;
  float t3=strokes(p+11.,.42,vec2(.38,.13),.5,1.6,61.+uSeed,.6,.5,e3,d3,l3,x3);
  float bl=fbmA(p+2.,2.2)*.9+fbmA(p+8.,9.)*.4+st*.3;
  float k=smoothstep(-.12,.12,t3+bl*.5+(noise(vec2(l3.x*2.,l3.y*14.))-.5)*.25);
  c=mix(c,c/max(b,vec3(.01))*b2,k);}
 if(uA.y>.5){ /* kombinace tří barev: mramorování se šikmými žilami */
  vec2 w=p+(vec2(fbm(p*1.7),fbm(p*1.7+19.))-.5)*.55;
  float u=w.x*.89-w.y*.45,a=w.x*.45+w.y*.89;
  float c2=fbm(vec2(u*3.2,a*1.1)+uSeed),wi=fbm(vec2(u*9.,a*2.2)+4.);
  vec3 mc=mix(lin(uM0),lin(uM1),smoothstep(.45,.75,c2*.6+wi*.4));
  mc*=1.+fbmA(p,6.)*.3;
  float band=abs(fract(u*.62+.13+(fbm(vec2(u*2.,a*.9))-.5)*.22)-.5);
  float vein=1.-smoothstep(.015,.11,band+fbmA(p,14.)*.13);
  float thin=(1.-smoothstep(0.,max(.035,uFp*3.),abs(fract(u*1.45+(fbm(p*2.6+8.)-.5)*.5)-.5)))*smoothstep(.4,.65,fbm(p*3.+2.));
  mc=mix(mc,lin(uM2)*(1.+fbmA(p,30.)*.7),max(vein,thin*.7));
  c=mc*(c/max(tint(b,v),vec3(.01)));r=mix(r,.45,vein*.6);}
 if(uB.x>.5){ /* kovová úprava: kov v prohlubních a na okrajích zhutněných ploch, skvrny 3–15 cm */
  float pa=smoothstep(.46,.60,fbm(wp*7.5+11.)*.7+fbm(wp*19.+5.)*.3);
  float halo=smoothstep(zt-.09,zt,z)*(1.-zone);
  float fl=smoothstep(.45,.62,noise(p*46.+5.))*.6+smoothstep(.5,.7,noise(p*210.+9.))*.4*vis(.004);
  float ms=(dep*.8+halo*.6+pa*(.45+.55*fl))*(.35+.65*pa);
  float fk=noise(p*300.+2.)*.6+noise(p*90.+8.)*.4;
  float mk=clamp(mix(ms,smoothstep(0.,.10,ms-.36+(fk-.5)*.55),vis(.0033)),0.,1.)*uB.y;
  s.m=mk;r=mix(r,.36+.16*noise(p*70.),mk);s.co=max(s.co,uB.z*.8);h-=pa*.03;}
 s.c=c;s.r=r;s.h=h;s.cav=cav;}`;

  /* Travertino Romano. uA.x provedení (0 vodorovně, 1 svisle = svazky žilek; 2 Travertino Romano, 3 hladké = zhutněné plotny + šikmé pásy kráterů). */
  T.travertino = `
void surf(vec2 p,out S s){
 s=S0;vec3 b=lin(uCol);float var=uA.x;
 float cl=fbmA(p+uSeed*3.,.8),top=(p.y-1.35)*.03,gm=micro(p,3.);
 float h=0.,cav=0.,dark=0.,plate=1.,dep=0.,halo=0.,scr=0.;
 if(var<1.5){ /* svazky žilek na hladké zhutněné ploše */
  vec2 pp=var>.5?p.yx:p;vec2 q=pp;q.y+=fbmA(pp*vec2(.5,1.6),1.)*.10;
  float bm=smoothstep(.40,.54,fbm(vec2(q.x*.7,q.y*2.3)+uSeed*3.));
  float n=noise(vec2(q.x*3.2+fbm(q*vec2(.6,2.))*2.,q.y*150.));
  float wv=.05+.09*noise(vec2(q.x*2.,q.y*40.)+4.),we=max(wv,uFp*190.);
  float line=(1.-smoothstep(0.,we,abs(n-.5)))*min(1.,wv/we*1.6);
  float brk=smoothstep(.34,.58,noise(vec2(q.x*5.5,q.y*26.)+3.));
  float vein=line*brk*bm;
  float isl=smoothstep(.62,.72,fbm(vec2(q.x*3.,q.y*10.)+5.))*bm;
  float pn=noise(q*vec2(110.,200.))*.6+noise(q*vec2(250.,420.)+7.)*.4,vp=vis(.0035);
  float pit=mix(.38*(.55+.9*grit(p,7.)),smoothstep(.53,.6,pn),vp)*isl;
  float dv=.3+.6*noise(q*vec2(4.,60.)),vv=vis(.0015);
  scr=nz(vec2(q.x*.12,q.y),380.);
  h=fbmA(p,5.)*.06-vein*dv*vv-pit*.7*vp+gm*.02+scr*.03;
  cav=vein*.5*(1.-vv)+pit*(1.-vp)*.5;
  dark=vein*.16*vv+pit*.16*vp;dep=max(vein,pit);plate=1.-dep*.8;
 }else{ /* realizace firmy: hladké zhutněné plotny, mezi nimi šikmé roztřepené pásy a ostrůvky kráterů */
  float amt=var<2.5?.515:.60,deep=var<2.5?1.:.6;
  vec2 q=rot(-.68)*p;vec2 qw=q+vec2(fbm(p*.8+uSeed),fbm(p*.8+31.))*.45;
  float z=fbm(vec2(qw.x*.75,qw.y*3.9)+uSeed*5.)*.74+fbm(vec2(qw.x*2.4,qw.y*13.)+9.)*.16+fbm(p*7.+3.)*.10;
  float rag=nz(q*vec2(.45,1.),150.)*.6+nz(p,420.)*.4;
  float zs=smoothstep(amt-.06,amt+.04,z+rag*.06);
  float core=smoothstep(amt-.01,amt+.05,z+rag*.03);
  halo=smoothstep(amt-.11,amt-.03,z)*(1.-zs);
  /* důlky 1–5 mm protažené ve směru tahu; na okraji pásu řídnou */
  float pn=noise(q*vec2(95.,170.))*.6+noise(q*vec2(210.,370.)+7.)*.4,vp=vis(.004);
  float th=mix(.80,.40,zs);
  /* pod rozlišením mapy (místnost) se důlky nahradí svým pokrytím a zrnitostí, v detailu jsou vykreslené jednotlivě */
  float cov=clamp((.74-th)/.44,0.,1.)*(.55+.9*grit(p,7.));
  float pitM=mix(cov,smoothstep(th,th+.10,pn+nz(p,330.)*.05),vp)*step(.02,zs);
  float crumb=(1.-smoothstep(.30,.38,pn))*core*vp;
  float dp=(.5+.85*noise(p*55.+3.))*deep;
  /* hrubé dno kráterů: hrudky 3–8 mm a zrna 1–2,5 mm */
  float fr=(noise(q*vec2(170.,290.)+2.)-.5)*1.5*vis(.0045)+(noise(q*vec2(430.,640.)+11.)-.5)*vis(.0022)+(noise(q*vec2(900.,1250.)+5.)-.5)*.6*vis(.0011);
  scr=nz(vec2(q.x*.12,q.y),380.)*(1.-zs);
  h=fbmA(p,5.)*.06+gm*.012+scr*.035-core*.12*deep+crumb*.12*deep-pitM*(dp+fr*.55*deep)*vp+core*(gm*.1+nz(p,70.)*.2*deep);
  /* dutiny: pod rozlišením vlastní stín důlků, v detailu méně rozptýleného světla na dně */
  cav=pitM*(1.-vp)*.46+pitM*vp*.24+core*.07;
  dark=zs*.03+core*.04+pitM*.07;
  dep=max(pitM,core*(1.-crumb));plate=1.-max(pitM,zs*.3)*.85;
 }
 vec3 c=tint(b,cl*.5+top)*(1.+plate*.06-dark+scr*.03)*(1.+gm*.05*(1.-plate*.6));
 float r=mix(.9,.5,plate)+scr*.06;
 if(uB.x>.5){ /* kovová úprava: kov v prohlubních a na okrajích ploten */
  float fl=smoothstep(.5,.62,fbm(p*5.+11.))*smoothstep(.42,.6,noise(p*38.+5.));
  float mk=clamp(dep*.95+halo*.7+fl*.45+cav*.5,0.,1.)*uB.y;
  s.m=mk;r=mix(r,.36+.16*noise(p*70.),mk);s.co=uB.z*.8;}
 s.c=c;s.r=r;s.h=h;s.cav=cav;}`;

  /* Ottocento (Oikos), Antico Velluto: sametový povrch s měkkými mraky a jemným zrnem, perleťový lesk se mění s úhlem.
     uA.x 0 = tahy všemi směry, 1 = svisle (Antico Velluto Verticale), 2 = efekt Seta (krátké drobné tahy štětcem). */
  T.seta = `
void surf(vec2 p,out S s){
 s=S0;vec3 b=lin(uCol);float vr=step(.5,uA.x);
 if(uA.x>1.5){ /* efekt Seta */
  float ed,e2;vec2 d1,d2,l1,l2;vec4 x1,x2;
  vec2 wp=p+vec2(fbmA(p+3.,3.),fbmA(p+14.,3.))*.06;
  float t1=strokes(wp,.05,vec2(.038,.016),0.,3.14,5.+uSeed,.4,.2,ed,d1,l1,x1),t2=strokes(wp+4.1,.038,vec2(.028,.012),0.,3.14,31.,.4,.2,e2,d2,l2,x2);
  float k2=(1.-smoothstep(.45,1.,e2))*.65;
  vec2 dir=normalize(mix(d1,d2,k2)+vec2(1e-4,0.));float tone=mix(t1,t2,k2);vec4 ex=mix(x1,x2,k2);
  float fib=ex.z*vis(.003),cl=fbmA(p+uSeed,1.3),md=fbmA(wp+9.,4.2),gm=micro(p,4.);
  float gls=clamp(.5+tone*.3+md*.5+cl*.4,0.,1.);
  s.c=b*(1.+tone*.04+cl*.10+md*.05+fib*.03)*(1.+gm*.035);
  s.r=mix(.58,.45,gls)+fib*.05;s.m=.62;s.an=dir*.2;
  s.tl=(vec2(-dir.y,dir.x)*ex.x*.03+dir*ex.y*.02)*.3;
  s.h=fib*.008+gm*.006;return;}
 vec2 pp=mix(p,vec2(p.x*1.7,p.y*.38),vr);
 vec2 w=pp+(vec2(fbm(pp*3.1+3.),fbm(pp*3.1+19.))-.5)*.22;
 float gm=micro(p,4.),gr=nz(p,310.)*.6+nz(p,150.)*.4;
 /* roztřepený okraj mraků: drobné čárky po suchém hladítku */
 float rag=nz(w,34.)*.15+nz(w,88.)*.11+nz(p,230.)*.07;
 float c1=fbm(w*5.2+uSeed*3.)+rag*.5,c2=fbm(rot(1.1)*w*10.+7.)+rag*.75;
 float k1=smoothstep(.43,.58,c1),k2=smoothstep(.50,.62,c2);
 float ed,e2;vec2 d1,d2,l1,l2;vec4 x1,x2;
 float t1=strokes(w,.12,vec2(.095,.034),mix(0.,1.5708,vr),mix(3.14,.35,vr),5.+uSeed,.95,.2,ed,d1,l1,x1);
 float t2=strokes(w+4.1,.075,vec2(.056,.019),mix(0.,1.5708,vr),mix(3.14,.4,vr),31.,.95,.2,e2,d2,l2,x2);
 float cl=fbmA(p+uSeed,1.05),fib=(x1.z+x2.z*.7)*vis(.004);
 float tone=clamp((k1-.52)*.75+(k2-.4)*.38+t1*.22+t2*.16+cl*.55,-.7,.7);
 s.c=tint(b,tone*.34)*(1.+gm*.085+gr*.07+fib*.05);
 /* světlejší mraky jsou perleťovější (méně sytá barva), tmavší hlubší */
 s.c=mix(s.c,vec3(lum(s.c))*1.07+.012,smoothstep(.0,.45,tone)*.22);
 float gls=clamp(.5+tone*.85+gr*.3,0.,1.);
 s.r=mix(.66,.42,gls)+fib*.04;s.m=mix(.22,.52,gls);
 vec2 dir=normalize(mix(d1,d2,(1.-smoothstep(.45,1.,e2))*.6)+vec2(1e-4,0.));
 s.an=dir*.2;
 s.tl=(vec2(-dir.y,dir.x)*x1.x*.03+dir*x2.y*.018)+vec2(k1-k2,k2*.5-.25)*.012;
 s.h=gr*.012+fib*.006+gm*.006;}`;

  /* Encanto (Oikos). uA.z = 0 zlatý lesk báze, 1 stříbrný, 2 ORO 12. Barva kovu se předává světelnému průchodu. */
  T.encanto = `
void surf(vec2 p,out S s){
 s=S0;vec3 b=lin(uCol);
 float kc=mix(.5,1.,1.-smoothstep(.3,.72,lum(uCol)));
 vec2 wp=p+vec2(fbmA(p+3.,4.),fbmA(p+14.,4.))*.07;
 /* tahy španělským štětcem do kříže: dvě směrová pole, místně převažuje jedno; pásy štětce 2–3 cm, stopy štětin 2 mm */
 float sl=smoothstep(.40,.60,fbm(wp*3.6+uSeed*7.));
 vec2 dA=vec2(.72,.69),dB=vec2(.69,-.72);
 vec2 ua=vec2(dot(wp,dA),dot(wp,vec2(-dA.y,dA.x))),ub=vec2(dot(wp,dB),dot(wp,vec2(-dB.y,dB.x)));
 float sa=nz(vec2(ua.x*.11,ua.y)+3.,36.),sb=nz(vec2(ub.x*.11,ub.y)+11.,36.);
 float fa=nz(vec2(ua.x*.05,ua.y),430.),fb=nz(vec2(ub.x*.05,ub.y)+5.,430.);
 float st=mix(sa,sb,sl),fs=mix(fa,fb,sl);vec2 dir=normalize(mix(dA,dB,sl));
 float big=fbmA(wp+uSeed,1.3),mid=fbmA(wp+7.,4.5);
 /* dendritické linie podkladu: tam, kde se nátěr při schnutí stáhl */
 vec2 dq=wp+vec2(fbm(wp*6.+2.),fbm(wp*6.+19.))*.06;
 float f1=fbm(dq*5.2+3.)-.5,wd=.006,we=max(wd,uFp*2.2);
 float den=(1.-smoothstep(0.,we,abs(f1)))*min(1.,wd/we*1.5)*smoothstep(.38,.6,fbm(p*1.7+12.));
 /* kov vystupuje tam, kde je vrstva tenká (roztažený metalický prach); zóny hustší hmoty jsou matnější */
 float thin=.53+big*1.2+mid*.75+st*.32+fs*.14;
 float mk=smoothstep(.30,.80,thin)*(1.-den*.9);
 mk=mix(.62,mk,kc);
 vec3 c=b*(1.+(big*.24+mid*.14+st*.10)*kc);c=mix(c,b*.62,den*.75*kc);
 float gm=micro(p,5.);
 s.c=c*(1.+gm*.10+fs*.06);s.m=mk*.8;s.r=clamp(.5-mk*.08+fs*.16,.3,.8);s.an=dir*.4;
 s.h=fs*.03+gm*.04+st*.01-den*.015;
 s.tl=vec2(-dir.y,dir.x)*(st*.05+fs*.07);}`;

  /* Limewash: úplný mat, měkké šmouhy a mraky vápna, tahy štětce skoro neviditelné. */
  T.limewash = `
void surf(vec2 p,out S s){
 s=S0;vec3 b=lin(uCol);
 vec2 wp=p+(vec2(fbm(p*1.9),fbm(p*1.9+23.))-.5)*.55;
 float cl=fbm(wp*1.05+uSeed)-.5,a=fbm(rot(.75)*wp*vec2(1.3,4.2)+3.)-.5,c=fbm(rot(-.65)*wp*vec2(1.5,5.)+17.)-.5,md=fbm(wp*5.5)-.5;
 float w=cl*1.25+mix(a,c,smoothstep(.35,.65,fbm(p*1.4+9.)))*.95+md*.28;
 vec3 col=mix(b*vec3(.76,.745,.715),min(b*vec3(1.19,1.175,1.14)+.03,vec3(1.)),smoothstep(-.52,.52,w));
 float gm=micro(p,1.);
 col*=1.+gm*.05+nz(rot(.75)*p*vec2(.2,1.),70.)*.04;
 float milk=smoothstep(.05,.5,w)*.10;col=mix(col,vec3(lum(col))*1.04+.02,milk);
 s.c=col;s.r=.95;s.h=w*.035+gm*.012;}`;

  /* Impérium (Oikos). uA.x efekt (0 Oro Antico, 1 Delabré). uM0 = barva odhaleného podkladu u Oro Antico. */
  T.imperium = `
void surf(vec2 p,out S s){
 s=S0;vec3 b=lin(uCol);float ef=uA.x,gm=micro(p,7.);
 if(ef<.5){ /* Oro Antico: svislé tahy hladítkem v pásech 30–40 cm; kde se hladítko vrací, materiál se stáhne a suchými svislými čárkami prosvítá podklad */
  float xi=p.x/.35+fbmA(p*vec2(.3,1.),1.)*.3;float bi=floor(xi),bf=fract(xi),bj=floor(xi+.5);
  float bt=hash(vec2(bi,3.)+uSeed)-.5;
  vec2 q=vec2(p.x+fbmA(p*vec2(1.,.35),2.5)*.025,p.y);
  /* hranice pásů (návrat hladítka): shluky svislých suchých čárek, různě dlouhé a přerušované */
  float eb=1.-smoothstep(0.,.42,min(bf,1.-bf));
  float bandN=fbm(vec2(q.x*2.4,q.y*.55)+bj*3.1+uSeed*5.)-.484;
  float fine=fbmA(vec2(q.x,q.y*.05)+bj*1.7,30.);
  float dens=smoothstep(.38,.78,eb*.42+bandN*1.9+fine*.8+.27);
  /* nejvýš 72 % plochy závoje odhalí podklad; práh th je nastaven tak, aby podíl čárek odpovídal pokrytí.
     V místnosti (čárky pod rozlišením) je to poloprůhledný závoj se zrnem. */
  float cover=dens*.72,th=.63-cover*.41;
  /* suché čárky: dlouhé svislé 2–4 mm, kratší přerušované 6 mm × 7 cm a vodorovné chvění hladítka 2,6 mm;
     v místnosti nejsou hustší než 2,4 texelu mapy (jinak by se šum vzorkoval náhodně) */
  float hl=noise(vec2(q.x*min(250.,.42/uFp),q.y*2.2))*.45+noise(vec2(q.x*min(170.,.42/uFp),q.y*14.)+7.)*.3
   +mix(.5,noise(vec2(q.x*40.,q.y*380.)+3.),vis(.0026))*.25;
  float rev=mix(cover*(.7+.6*grit(p,5.)),smoothstep(th,th+.16,hl),vis(.004))*smoothstep(.02,.2,dens);
  float st=nz(vec2(q.x,q.y*.042+bi*.2),38.),st2=nz(vec2(q.x,q.y*.03),160.);
  vec3 c=b*(1.+bt*.10+st*.2+st2*.08);
  s.m=.85*(1.-rev);s.c=mix(c,lin(uM0),rev);
  s.r=clamp(mix(.36+st*.16,.72,rev),.2,.8);s.an=vec2(0.,.5)*(1.-rev);
  s.h=st*.02-rev*.03+gm*.012;
  s.tl=vec2(sin(bt*40.)*.03+st*.05,0.);
 }else{ /* Delabré: váleček a pak hladítko bez vracení, plynulé přechody hustoty kovu (nahoře tmavší, dole světlejší) */
  float ed;vec2 d1,l1;vec4 x1;float t1=strokes(p,.3,vec2(.26,.13),.3,2.4,5.+uSeed,.9,.3,ed,d1,l1,x1);
  float cl=fbmA(p+uSeed,.9),md=fbmA(p+9.,3.5);
  float dens=clamp(.6+t1*.22+cl*.9+md*.3+(1.35-p.y)*.13,0.,1.);
  s.c=b*(1.+(dens-.6)*.5);s.m=.85;s.r=.5-dens*.14;s.an=d1*.25;
  s.h=t1*.01+gm*.012;s.tl=vec2(-d1.y,d1.x)*x1.x*.025;
 }
 s.c*=1.+gm*.06;}`;

  /* Veldecor (Oikos). uA.x efekt (0 Nuvolato, 1 Antico). */
  T.veldecor = `
void surf(vec2 p,out S s){
 s=S0;vec3 b=lin(uCol);float ef=uA.x,w,gm=micro(p,2.);
 vec2 wp=p+vec2(fbmA(p+3.,4.),fbmA(p+21.,4.))*.12;
 if(ef<.5){ /* Nuvolato: mokrý nátěr zpracovaný houbou nebo rukavicí: mráčky 5–30 cm, uvnitř houbová kresba 2–10 mm */
  float cl=fbmA(wp+uSeed,2.4),md=fbmA(wp+9.,5.6),fn=fbmA(wp+3.,13.);
  vec3 vo=voro(wp*170.);float sp=(vo.x-.45)*vis(.006)*.5+nz(wp,330.)*.3;
  w=cl*.9+md*1.+fn*.45+sp*.5;
 }else{ /* Antico: málo materiálu, štětec s krátkým vlasem, krátké tahy přes sebe */
  float e1,e2;vec2 d1,d2,l1,l2;vec4 x1,x2;
  float t1=strokes(wp,.11,vec2(.09,.035),.6,1.2,5.+uSeed,.9,.4,e1,d1,l1,x1),t2=strokes(wp+.05,.11,vec2(.09,.035),-.6,1.2,41.,.9,.4,e2,d2,l2,x2);
  float k2=1.-smoothstep(.5,1.,e2);float tone=mix(t1,t2,k2);
  float br=mix(x1.z,x2.z,k2),cl=fbmA(wp+uSeed,1.2);
  w=cl*.8+tone*.7+br*.5+mix(e1,e2,k2)*.2-.1;
 }
 vec3 c=mix(tint(b,-.125)*vec3(1.,.985,.96),min(tint(b,.10)+.015,vec3(1.)),smoothstep(-.42,.42,w));
 s.c=c*(1.+gm*.05);s.r=.9;s.h=w*.01+gm*.01;}`;

  /* Resina Arteviva: pryskyřičná stěrka, téměř jednolitá, slabé oblouky po nerezovém hladítku. uA.y lak (0 lesk, 1 pololesk, 2 mat). */
  T.arteviva = `
void surf(vec2 p,out S s){
 s=S0;vec3 b=lin(uCol);float lk=uA.y;
 vec2 wp=p+vec2(fbmA(p+3.,1.6),fbmA(p+31.,1.6))*.25;
 float ed,e2;vec2 d1,d2,l1,l2;vec4 x1,x2;
 float t1=strokes(wp,.55,vec2(.5,.2),0.,3.14,5.+uSeed,.6,.35,ed,d1,l1,x1);
 float t2=strokes(wp+7.,.3,vec2(.26,.11),0.,3.14,19.,.6,.35,e2,d2,l2,x2);
 float cl=fbmA(wp+uSeed,1.15),md=fbmA(wp+5.,3.6),gm=micro(p,6.);
 float dk=smoothstep(.1,.3,t2+md*.4);
 s.c=b*(1.+cl*.15+md*.07+t1*.08+t2*.04-dk*.04)*(1.+gm*.03);
 s.h=t1*.03+t2*.015+gm*.006;
 if(lk<.5){s.r=.4;s.co=1.;}else if(lk<1.5){s.r=.5;s.co=.8;}else{s.r=.78-t1*.06;}
}`;

  /* MagicTouch (ZERO). uA.z řada (0 metal, 1 Gold, 2 Matt, 3 Pearl). Terče hladítka 6–15 cm ve třech vrstvách přes sebe (15 × 10, 12 × 8 a 8 × 6 cm):
     každý terč je tenká vrstva hmoty s ostřejším okrajem, na okraji je hmota setřená (světlejší, lesklejší). */
  T.magictouch = `
void surf(vec2 p,out S s){
 s=S0;vec3 b=lin(uCol);float ty=uA.z,mt=step(1.5,ty)*step(ty,2.5);
 vec2 wp=p+vec2(fbmA(p+3.,5.),fbmA(p+7.,5.))*.04;
 float e1,e2,e3;vec2 d1,d2,d3,l1,l2,l3;vec4 x1,x2,x3;
 float t1=strokes(wp,.15,vec2(.075,.05),0.,3.14,5.+uSeed,.22,.95,e1,d1,l1,x1);
 float t2=strokes(wp+3.1,.105,vec2(.06,.04),0.,3.14,23.,.22,.95,e2,d2,l2,x2);
 float t3=strokes(wp+7.7,.075,vec2(.042,.03),0.,3.14,41.,.25,.95,e3,d3,l3,x3);
 float tone=mix(mix(t1,t2,x2.w),t3,x3.w);
 float op=mix(.35,1.,smoothstep(.36,.62,noise(wp*8.+uSeed+4.)));
 /* výška v mm: vyšší vrstvy leží na nižších, krok na okraji terče do 0,3 mm */
 float lv=(mix(mix(t1*.28,.10+t2*.28,x2.w),.20+t3*.28,x3.w)-.10)*op;
 float r1=smoothstep(.84,.93,e1)*x1.w*smoothstep(.3,.55,noise(wp*11.+1.));
 float r2=smoothstep(.84,.93,e2)*x2.w*smoothstep(.3,.55,noise(wp*13.+7.));
 float r3=smoothstep(.84,.93,e3)*x3.w*smoothstep(.3,.55,noise(wp*17.+13.));
 float rim=mix(mix(r1,r2,x2.w),r3,x3.w)*op;
 vec2 dir=normalize(mix(mix(d1,d2,x2.w),d3,x3.w)+vec2(1e-4,0.));vec4 ex=mix(mix(x1,x2,x2.w),x3,x3.w);
 float cl=fbmA(p+uSeed,.9),md=fbmA(wp+11.,4.),gm=micro(p,4.);
 vec3 c=b*(1.+tone*mix(.07,.045,mt)*(.4+.6*op)+cl*.22+md*.08)*(1.+gm*mix(.10,.05,mt));
 c=mix(c,min(b*1.4,vec3(1.)),rim*mix(.3,.22,mt));
 s.c=c;s.h=lv+rim*.04+gm*.03;
 s.r=mt>.5?.86-rim*.15:clamp(.5-tone*.1-rim*.14,.25,.7);
 s.m=mt>.5?0.:(ty>2.5?.42:.62);s.an=dir*.25*(1.-mt);
 s.tl=(vec2(-dir.y,dir.x)*ex.x*.04+dir*ex.y*.03)*(1.-mt);}`;

  window.TM_VZ_MAT = { HEAD, T };
})();
