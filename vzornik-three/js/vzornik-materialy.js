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

  /* Benátský štuk . uA.x efekt (0 Venezia, 1 Firenze, 2 Carrara, 3 Milano), uA.y povrch (0 mat, 1 polomat, 2 lesk s voskem, 3 perleť). */
  T.stuk = `

void surf(vec2 p,out S s){
 s=S0;vec3 b=lin(uCol);float ef=uA.x,fn=uA.y;
 vec2 wp=p+vec2(fbmA(p+3.,2.3),fbmA(p+14.,2.3))*.10;
 float ed=1.,e2=1.,t1=0.,t2=0.,ln=0.,sc=0.,tk=.22,lk=.035,lh=.006;vec2 d1=vec2(1.,0.),d2=d1,l1,l2;vec4 x1=vec4(0.),x2=vec4(0.);
 float vt=0.,t3=0.,e3=1.,c2=0.,c3=0.,ang=0.;vec2 d3=vec2(1.,0.),l3=vec2(0.);vec4 x3=vec4(0.);
 if(ef<.5){ /* Venezia: překrývající se tahy nerezového hladítka 8-25 cm, každý je mírně vypouklá plocha s vlastním tónem a leskem; směr tahů plynule proudí po stěně */
  ang=noise(wp*.8+uSeed)*6.28;
  t1=strokes(wp,.30,vec2(.21,.085),ang,1.5,5.+uSeed,.35,.66,ed,d1,l1,x1);
  t2=strokes(wp+2.3,.19,vec2(.135,.055),ang*.7+1.,1.8,23.,.35,.68,e2,d2,l2,x2);
  t3=strokes(wp+5.1,.11,vec2(.08,.032),ang*1.3,2.2,47.,.4,.7,e3,d3,l3,x3);
  c2=x2.w;c3=x3.w;x1=vec4(t1*2.,t3*2.,0.,0.);x2=vec4(t2*2.,t1*2.,0.,0.);
  vt=1.; }else if(ef<1.5){ /* Firenze: krátké malé tahy špachtlí, částečně se překrývají: síť jemných hran */
  t1=strokes(wp,.065,vec2(.05,.03),0.,3.14,5.+uSeed,.3,.7,ed,d1,l1,x1);
  t2=strokes(wp+2.3,.045,vec2(.036,.022),0.,3.14,23.,.3,.7,e2,d2,l2,x2);
  ln=(1.-smoothstep(0.,.07,abs(ed-.86)))+(1.-smoothstep(0.,.07,abs(e2-.86)))*.7;tk=.2;lk=.075;lh=.02;
 }else if(ef<2.5){ /* Carrara: kresba přesahů a dlouhé tenké žilky hranou hladítka */
  t1=strokes(wp,.3,vec2(.25,.12),0.,3.14,5.+uSeed,.6,.35,ed,d1,l1,x1);
  t2=strokes(wp+2.3,.18,vec2(.15,.07),0.,3.14,23.,.6,.35,e2,d2,l2,x2);tk=.16;
  ln=(1.-smoothstep(0.,.05,abs(ed-.84)))*.4;tk=.24;
  for(int k=0;k<3;k++){float fk=float(k),a=hash(vec2(fk,7.)+uSeed)*3.14;vec2 dr=vec2(cos(a),sin(a));
   float u=dot(wp,dr),w=dot(wp,vec2(-dr.y,dr.x))/.24+fk*.37,cell=floor(w);
   float y=(fract(w)-.2-.6*hash(vec2(cell,fk+2.)))*.24+(noise(vec2(u*1.6,cell))-.5)*.03;
   float seg=smoothstep(.42,.58,noise(vec2(u*2.2+cell*7.,cell+fk*3.)));
   float wv=.0013,we=max(wv,uFp*.9);
   sc=max(sc,(1.-smoothstep(0.,we,abs(y)))*min(1.,wv/we*1.5)*seg);}
 }else{ /* Milano: drobné různorodé plošky obtiskem plochy hladítka */
  vec3 v1=voro(wp*17.+uSeed*9.),v2=voro(rot(.6)*wp*33.+7.);
  float k2=step(.45,v2.z);
  t1=v1.z-.5;t2=(v2.z-.5)*k2;
  ln=(1.-smoothstep(0.,.09,v1.y-v1.x))*(1.-k2)+(1.-smoothstep(0.,.09,v2.y-v2.x))*k2;
  ln*=smoothstep(.25,.55,noise(wp*9.+uSeed));
  float a=mix(v1.z,v2.z,k2)*6.283;d1=vec2(cos(a),sin(a));d2=d1;tk=.22;x1=vec4(sin(a*7.),cos(a*5.),0.,0.);x2=x1;
 }
 float cl=fbmA(wp+uSeed,2.1),md=fbmA(wp+5.,5.6),fi=fbmA(wp,14.);
 float K=fn<.5?.85:fn<1.5?1.:1.2;
 float tone=t1*.6+t2*.4;
 float v=(cl*.5+md*.42+tone*tk+fi*.14)*K;
 vec3 c=tint(b,v)*(1.-ln*lk*K);
 c=mix(c,min(b*1.25+.05,vec3(1.)),sc*.5);
 s.h=tone*.01+fi*.003-ln*lh+sc*.01+micro(p,2.)*.001;
 s.tl=vec2(fbmA(p+7.,4.),fbmA(p+19.,4.))*.03;
 if(ef>.5&&ef<2.5){ /* každý tah je mírně vypouklá plocha: lesk ho ukáže */
  s.tl+=(d1*l1.x*.5+vec2(-d1.y,d1.x)*l1.y)*x1.w*.022+(d2*l2.x*.5+vec2(-d2.y,d2.x)*l2.y)*x2.w*.018;}
 float gl=clamp(.5+tone*.8+cl*.6-ln*.3,0.,1.);
 if(vt>.5){
  float K2=fn<.5?.8:fn<1.5?.92:1.08;
  float tn=t1*.55+t2*.42+t3*.3;
  v=(cl*.4+md*.2+tn*.85+fi*.06)*K2;
  c=tint(b,v);
  /* směr a poloha uvnitř posledního tahu: vypouklá plocha má sklon od středu ven, horní hrana tahu je hřbítek */
  vec2 dm=normalize(mix(mix(d1,d2,c2),d3,c3)+vec2(1e-4,0.));
  vec2 lm=mix(mix(l1,l2,c2),l3,c3);
  vec2 pm=vec2(dot(p,dm),dot(p,vec2(-dm.y,dm.x)));
  float rdg=smoothstep(.55,.95,lm.y);
  /* matné bělavé šmouhy po tahu, kde hladítko jen přejelo */
  float hz=smoothstep(.15,.5,noise(vec2(pm.x*3.2,pm.y*26.)+uSeed*3.)-.5+tn*.3)*vis(.008)*(noise(wp*5.+3.)>.5?1.:.6);
  c=mix(c,min(b*1.22+.05,vec3(1.)),hz*.14);
  c*=1.+rdg*.07*K2;
  s.h=tn*.012+rdg*.04+fi*.002+micro(p,2.)*.0006;
  vec2 pd=vec2(-dm.y,dm.x);
  s.tl=(dm*lm.x*.5+pd*lm.y)*.03+pd*tn*.025+vec2(fbmA(p+7.,3.),fbmA(p+19.,3.))*.014;
  gl=clamp(.5+tn*.9+cl*.5-hz*.6,0.,1.);}
 if(fn<.5){s.r=.52-gl*.08;}
 else if(fn<1.5){s.r=.42-gl*.08;s.co=.55;}
 else if(fn<2.5){s.r=.27-gl*.11;s.co=vt>.5?clamp(.78+t1*.55+t2*.4,.35,1.):1.;}
 else{ /* Finitura Madreperlata: perleťové lupínky se rovnají podle tahu, plošky se rozsvěcují podle úhlu */
  float k2=1.-smoothstep(.6,1.,e2);float fa=vt>.5?ang:noise(wp*.8+uSeed)*6.28;vec2 dd=vec2(cos(fa),sin(fa));
  s.r=.38-gl*.08;s.co=.6;s.m=.42;s.an=dd*.3;
  vec4 ex=vt>.5?mix(x1,x2,k2):vec4(noise(wp*7.+3.)-.5,noise(wp*11.+9.)-.5,0.,0.)*2.;s.tl+=(vec2(-dd.y,dd.x)*ex.x*.05+dd*ex.y*.03)*(vt>.5?.35:.5);
  c=mix(c,vec3(lum(c))*1.06+.03,.3);}
 s.c=c;}
`;

  /* Marmorino Naturale. uA.x provedení (0 Naturale, 1 kartáč vodorovně, 2 kartáč svisle, 3 struktura, 4 Fine, 5 Lucido, 6 Shabby),
     uA.y kombinace tří barev (uM0–uM2), uB kovová úprava (x zap., y síla, z lesk), uCol2 druhý odstín pro Shabby.
     Podle fotek realizací: celý povrch je jemně zrnitý a matný; hladítko v obloucích 10–25 cm zrno zahladí (hladká, mírně sytější plocha
     s měkkým okrajem), kde nedosáhlo, zůstane hrubá zrnitá zóna s roztřepeným okrajem a světlými vrcholky zrn. Tón se mění uvnitř tahů. */
  T.marmorino = `
/* oblouky hladítka: v každé buňce mřížky cs (m) jedna měkká elipsa ve směru tahu (směr řídí plynulé pole, sousední oblouky jsou
   téměř rovnoběžné), mírně prohnutá; oblouky se skládají podle pořadí z.
   Vrací (zahlazení 0..1, tón tahu -.5..+.5, směr x, směr y). */
vec4 sweep(vec2 p,float cs,vec2 sz,float sd,float curv,float soft,float dens){
 vec2 g=floor(p/cs);float keep=1.,tw=0.,ws=0.;vec2 dr=vec2(0.);
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
  vec2 c=g+vec2(float(i),float(j));vec2 r=hash2(c+sd),r2=hash2(c+sd+41.7);
  vec2 cp=(c+.1+.8*r)*cs;
  float an=noise(cp*1.3+sd*.37)*6.2832+(r2.x-.5)*.9,cA=cos(an),sA=sin(an);
  vec2 d=p-cp;vec2 q=vec2(cA*d.x+sA*d.y,-sA*d.x+cA*d.y);
  q.y+=q.x*q.x*(r2.y-.5)*curv/sz.x;
  vec2 e=q/(sz*(.7+.6*hash(c+sd+5.3)));
  float dd=length(e)+(noise(q*(2.4/sz.y)+c*7.3)-.5)*.45;
  float m=(1.-smoothstep(soft,1.,dd))*step(1.-dens,hash(c+sd+13.7));
  float w=m*exp(1.3*hash(c+sd+9.9));
  tw+=w*(hash(c+sd+2.2)-.5);ws+=w;dr+=w*vec2(cA,sA);keep*=1.-m;}
 return vec4(1.-keep,tw/max(ws,1e-3)*(1.-keep),dr/max(ws,1e-3));}
void surf(vec2 p,out S s){
 s=S0;vec3 b=lin(uCol);float pv=uA.x;
 float fine=step(3.5,pv),luc=step(4.5,pv)*step(pv,5.5),shb=step(5.5,pv),str=step(2.5,pv)*step(pv,3.5);
 vec2 wp=p+vec2(fbmA(p+3.,2.),fbmA(p+14.,2.))*.05;
 /* oblouky hladítka: velké dávají oblačný tón, menší zahlazují povrch */
 vec4 sw1=sweep(wp,.2,vec2(.17,.075),3.+uSeed,.8,.5,1.);
 vec4 sw2=sweep(wp+3.7,.115,vec2(.09,.04),17.,1.,.45,1.);
 vec4 sr1=sweep(wp+5.5,.26,vec2(.19,.075),29.+uSeed,.9,.3,.5),sr2=sweep(wp+8.8,.15,vec2(.1,.04),37.,1.,.3,.4);
 float st=sw1.y*.9+sw2.y*.6,sm=1.-(1.-sr1.x)*(1.-sr2.x*.8);
 /* hrubé zrnité zóny jsou místa, kam hladítko nedosáhlo; okraj se rozpadá po zrnech */
 float ga=mix(1.,.4,fine),zt=mix(mix(.4,.32,str),.62,fine);
 float rj=nz(p,95.)*.5+nz(p,240.)*.3+nz(wp,24.)*.25;
 float fz=sm+rj*mix(.5,.25,fine)+sw1.y*.2;
 float zone=smoothstep(zt-.24,zt+.14,fz);
 float halo=smoothstep(zt-.45,zt-.1,fz)*(1.-zone);
 float gr=grit(p,3.),vp=vis(.0062);
 vec3 vc=voro(wp*160.+uSeed*7.),vd=voro(rot(.7)*wp*70.+3.);
 float vq=vis(.013);
 float crumb=mix(.45,1.-smoothstep(0.,.62,vc.x),vp)*.65+mix(.45,1.-smoothstep(0.,.66,vd.x),vq)*.35,crev=1.-smoothstep(0.,.18,vc.y-vc.x);
 float cl=fbmA(wp+uSeed*5.,1.4);
 float v=st*.19+cl*.1+zone*crumb*.012-halo*.02;
 float h=(zone*(crumb*1.25+nz(p,70.)*.5-crev*vp*.4)+(gr-.5)*(.3+.4*zone))*ga+st*.05;
 float cav=zone*(crev*vp*.1+(1.-vp)*.02)*ga,dep=zone*(.4+.5*crev*vp);
 vec3 c=tint(b,v);
 c*=1.+(zone*((crumb-.4)*.36-crev*vp*.06)+(gr-.5)*(.14+.12*zone))*ga;   /* zrna: vrcholky světlé, dna tmavá; střední hodnota ~ 0, takže zóna z dálky splývá s okolím */
 c=mix(c,vec3(lum(c))*1.25,zone*smoothstep(.6,.95,crumb)*.22*ga);
 float r=mix(.85,.8,fine)+zone*.04-st*.04+(gr-.5)*.05;
 if(pv>.5&&pv<2.5){ /* kartáčované: husté jemné rýhy ve směru tahu */
  vec2 pp=pv>1.5?p.yx:p;vec2 q=pp;q.y+=fbmA(pp*vec2(.5,1.6),1.)*.1;
  float g=noise(vec2(pp.x*1.7+fbm(pp*vec2(.6,2.))*2.,q.y*430.+fbm(pp*vec2(.4,9.))*3.)),vg=vis(.0023);
  float d=smoothstep(.52,.82,g)*(.55+.45*noise(vec2(pp.x*2.2,q.y*7.))),l=1.-smoothstep(.2,.42,g);
  c*=1.+(l*.10-d*.22)*vg+(fbm(vec2(q.x*.8,q.y*11.))-.5)*.14;h+=(l*.1-d*.22)*vg;cav+=mix(.25,d,vg)*(1.-vg)*.3;dep=max(dep,mix(.25,d,vg));r=min(1.,r+.05);
  s.an=(pv>1.5?vec2(0.,1.):vec2(1.,0.))*.5;
  /* hrubší svazky tahů štětin (1-4 cm), aby byl směr kartáče vidět i na celé stěně */
  float w1=noise(vec2(pp.x*1.1+fbm(pp*2.3)*.8,q.y*75.)),w2=noise(vec2(pp.x*2.4+7.,q.y*165.+fbm(pp*vec2(1.,6.))*2.));
  float br=(w1-.5)*vis(.013)+(w2-.5)*.7*vis(.006);br*=.65+.7*noise(vec2(pp.x*1.8+3.,q.y*9.));
  c*=1.+br*.30;h+=br*.34;r=clamp(r-br*.12,.04,1.);}
 if(str>.5){ /* strukturované: hrubší reliéf po hladítku */
  float e3;vec2 d3,l3;vec4 x3;float t3=strokes(p+9.,.2,vec2(.17,.09),0.,3.14,29.,.7,.6,e3,d3,l3,x3);
  float rg=fbmA(p+3.,22.)*.5+nz(p,60.)*.3;
  /* hřebínky a důlky 2 až 6 cm, čitelné i z druhé strany místnosti */
  float big=fbmA(wp*vec2(1.,1.6)+uSeed,16.),ridge=1.-smoothstep(0.,.16,abs(big)),hole=smoothstep(.08,.34,-big);
  h+=t3*.6+rg*.9+smoothstep(.6,.95,e3)*.25+ridge*1.6-hole*1.3;
  c*=1.+rg*.3+t3*.12+ridge*.2-hole*.26;r=.86;dep=max(dep,max(hole,1.-smoothstep(-.2,.05,rg)));}
 if(luc>.5){r=.36-st*.1;s.co=.65;c*=.95*(1.+st*.05+cl*.04);}
 if(pv<.5||pv>3.5){ /* podle technického listu b_mn/11: matný, hlazený povrch s jemnými oblaky; Naturale zrno do 0,8 mm, Fine do 0,3 mm */
  float soft=fbmA(wp+uSeed*5.+2.,4.5);
  v=cl*mix(.34,.2,fine)+soft*mix(.18,.08,fine)+st*mix(.07,.035,fine);
  c=tint(b,v)*(1.+(gr-.5)*mix(.11,.02,fine));
  float vein=1.-smoothstep(0.,.045,abs(fbmA(rot(.6)*wp*vec2(1.,2.2)+7.,2.4)));
  c*=1.+fine*vein*smoothstep(-.1,.25,fbmA(p+31.,1.7))*.09;
  h=(gr-.5)*mix(.24,.04,fine)+st*.025;cav=0.;r=mix(.87,.8,fine);
  if(shb>.5){ /* Shabby: jedna vrstva Fine ve střídavých pásech dvou odstínů, propojených dřív, než zaschnou */
   vec3 b2=lin(uCol2);
   float x=(rot(.45)*wp).x+fbmA(p+19.,1.3)*.55+fbmA(p+23.,3.5)*.2;
   float bl=sin(x*8.+uSeed)*.65+fbmA(p*vec2(2.,1.1)+5.,2.6)*1.5+fbmA(rot(.45)*p*vec2(5.,1.8)+9.,6.)*.8+st*.35+rj*.25;
   float k=smoothstep(-.8,.8,bl);
   c=mix(c,c/max(b,vec3(.01))*b2,k*.92);}}
 if(uA.y>.5){ /* kombinace tří barev: mramorování se šikmými žilami */
  vec2 w=p+(vec2(fbm(p*1.7),fbm(p*1.7+19.))-.5)*.55;
  float u=w.x*.89-w.y*.45,a=w.x*.45+w.y*.89;
  float c2=fbm(vec2(u*3.2,a*1.1)+uSeed),wi=fbm(vec2(u*9.,a*2.2)+4.);
  vec3 mc=mix(lin(uM0),lin(uM1),smoothstep(.45-.09*step(1.5,uA.y),.75-.09*step(1.5,uA.y),c2*.6+wi*.4));
  mc*=1.+fbmA(p,6.)*.3;
  float band=abs(fract(u*.62+.13+(fbm(vec2(u*2.,a*.9))-.5)*.22)-.5);
  float vein=1.-smoothstep(.015,.11,band+fbmA(p,14.)*.13);
  float thin=(1.-smoothstep(0.,max(.035,uFp*3.),abs(fract(u*1.45+(fbm(p*2.6+8.)-.5)*.5)-.5)))*smoothstep(.4,.65,fbm(p*3.+2.));
  mc=mix(mc,lin(uM2)*(1.+fbmA(p,30.)*.7),max(vein,thin*.7));
  c=mc*(c/max(tint(b,v),vec3(.01)));r=mix(r,.45,vein*.6);}
 if(uB.x>.5){ /* kovová úprava: kov v prohlubních a na okrajích zhutněných ploch, skvrny 3–15 cm */
  float pa=smoothstep(.46,.60,fbm(wp*7.5+11.)*.7+fbm(wp*19.+5.)*.3);
  float fl=smoothstep(.45,.62,noise(p*46.+5.))*.6+smoothstep(.5,.7,noise(p*210.+9.))*.4*vis(.004);
  float ms=(dep*.8+halo*.6+pa*(.30+.37*fl)*(.45+.55*max(zone,halo)))*(.35+.65*pa);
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

  /* Ottocento, Antico Velluto. Kresbu tvoří jen tahy nerezového hladítka a to, jak se na nich láme lesk: každý tah je mírně nakloněná hladká
     plotna s ostrým okrajem na jedné straně a sčesaným koncem s jemnými rýhami na druhé. Tři vrstvy tahů přes sebe (velké měkké, střední, drobné).
     Barva odstínu se mění jen o pár procent, rozdíl dělá drsnost, kov, náklon plošek a anizotropie (kolmo na tah).
     Pozor: albedo se tu dělí (1 - kov), aby plochy s větším kovem neztmavly (kovová složka nemá difuzní odraz).
     uA.x 0 = tahy všemi směry, 1 = svisle (Antico Velluto Verticale). */
  T.seta = `
/* Vrstva tahů v mřížce cs (m), poloosy sz (m). soft: 0 měkký okraj, 1 ostrý. rg: rozcuchání okraje a konce rýhami po směru tahu.
   gv: rozptyl lesku mezi tahy, tk: náklon plošky, hk: výška schůdků v mm.
   P1 = (lesk, tón, výška v mm, sčesání konce), P2 = (cos 2a, sin 2a, náklon x, náklon y), A = krytí; hodnoty jsou násobené krytím a skládají se
   podle náhodného pořadí tahů (nad/pod). */
void otLayer(vec2 p,float cs,vec2 sz,float sd,float vr,float soft,float rg,float gv,float tk,float hk,out vec4 P1,out vec4 P2,out float A){
 vec2 g=floor(p/cs);P1=vec4(0.);P2=vec4(0.);A=0.;float bz=-1.;
 float fy=min(1.,.42/(uFp*90.));
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
  vec2 c=g+vec2(float(i),float(j));
  vec2 r=hash2(c+sd),r2=hash2(c+sd+41.7),r3=hash2(c+sd+17.3);
  vec2 ct=(c+.18+.64*r)*cs;
  /* směr tahů se po stěně mění plynule (vějíře, víry), u svislého provedení kolísá kolem svislice */
  float fa=(noise(ct*1.5+sd)+.5*noise(ct*3.7+sd*2.+9.)-.75)*4.2;
  float an=mix(fa+(r2.x-.5)*1.3,1.5708+(r2.x-.5)*.45,vr);
  float cA=cos(an),sA=sin(an);
  vec2 d=p-ct;vec2 q=vec2(cA*d.x+sA*d.y,-sA*d.x+cA*d.y);
  vec2 hs=sz*(.7+.6*r3.x)*vec2(1.+.5*vr,1.-.3*vr);
  q.y+=q.x*q.x*(r2.y-.5)*1.2/hs.x;
  float u=q.x/hs.x,v=q.y/hs.y;
  if(abs(u)>=1.2)continue;
  /* rýhy po směru tahu: úzké (6 až 25 mm) a dlouhé (7 až 15 cm), z nich se skládá okraj i vnitřek tahu (mráz na okně) */
  float nA=noise(vec2(q.x*7.+r.x*30.,q.y*38.*fy+r.y*40.))*.6+noise(vec2(q.x*16.+r.y*30.,q.y*90.*fy+r.x*40.))*.4;
  float prof=pow(max(1.-u*u,0.),.3);
  float ed=abs(v)/max(prof,.03);
  float tail=1.-smoothstep(-1.,-.1,u);
  float mn=noise(q*9.+c*7.7)*.6+noise(q*21.+c*3.1)*.4;
  float val=1.-ed+(nA-.5)*rg*(1.+tail*1.3)+(mn-.5)*.75*rg-tail*.35*rg;
  float wd=mix(.5,.12,soft);wd=max(wd,1.6*uFp/hs.y);
  float m=smoothstep(0.,wd,val+(v>0.?0.:-.04));
  if(m<.003)continue;
  float z=hash(c+sd+3.3);
  float gl=(.65+(r.x-.5)*gv)*(1.-.5*tail)*(1.-.25*smoothstep(.5,1.,ed))+(nA-.5)*.32;
  float tn=(r3.y-.5)*.9-tail*.6+.5*(nA-.5);
  float ridge=smoothstep(.0,.12,val)*(1.-smoothstep(.12,.25,val))*step(0.,v);
  float ht=((r3.y-.5)*.14+ridge*.08+(nA-.5)*.1)*hk;
  vec2 tl=(vec2(-sA,cA)*(r2.y-.5)+vec2(cA,sA)*(r.y-.5)*.7)*tk*(1.-.5*tail);
  vec4 a1=vec4(gl,tn,ht,tail),a2=vec4(cos(2.*an),sin(2.*an),tl);
  if(z>bz){P1=a1*m+P1*(1.-m);P2=a2*m+P2*(1.-m);A=m+A*(1.-m);bz=z;}
  else{P1+=a1*m*(1.-A);P2+=a2*m*(1.-A);A+=m*(1.-A);}
 }
}
/* kruhové tahy širokým štětcem: oblouky s jemnými žíněmi */
vec2 swirl(vec2 p,float cs,float sd){
 vec2 g=floor(p/cs);float a=0.,v=0.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
  vec2 c=g+vec2(float(i),float(j));vec2 r=hash2(c+sd),r2=hash2(c+sd+7.7);
  vec2 d=p-(c+.15+.7*r)*cs;d+=(vec2(noise(p*9.),noise(p*9.+5.))-.5)*.09;d.x*=.8+.5*r.y;
  float l=length(d),R=cs*(.35+.3*r2.x);
  float an=atan(d.y,d.x)-r2.y*6.283;an=atan(sin(an),cos(an));
  float m=(1.-smoothstep(.25,.5,abs(l-R)/R))*(1.-smoothstep(1.2,2.6,abs(an)));
  m*=smoothstep(.3,.65,noise(p*14.+c*3.));
  float hr=noise(vec2(l*170.,an*3.+sd))*.6+noise(vec2(l*260.,an*4.))*.4;
  v=mix(v,hr-.45,m);a=mix(a,1.,m);
 }
 return vec2(v,a);
}
/* Antico Velluto Verticale: dlouhé svislé pásy hladítka podle předlohy výrobce. Jedna hrana pásu je rovná a ostrá (hrana hladítka),
   druhá potrhaná, uvnitř jemné svislé rýhy. Vrací (tón -1..1, krytí, hrana). */
vec3 pruhy(vec2 p,vec2 cs,float sd){
 vec2 g=floor(p/cs);float t=0.,a=0.,h=0.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
  vec2 c=g+vec2(float(i),float(j));vec2 r=hash2(c+sd),r2=hash2(c+sd+7.7),r3=hash2(c+sd+17.3);
  vec2 d=p-(c+vec2(.1+.8*r.x,.1+.8*r.y))*cs;
  d.x+=d.y*(r2.x-.5)*.12+(noise(vec2(d.y*2.2,r.x*40.))-.5)*.02;
  float side=r3.x<.5?-1.:1.,hw=cs.x*(.16+.36*r2.y),hl=cs.y*(.42+.4*r3.y);
  float x=d.x*side,trh=(noise(vec2(d.y*9.+r.x*50.,x*16.))*.55+noise(vec2(d.y*31.,x*44.+r.y*30.))*.45-.5);
  float ostra=1.-smoothstep(-.003-uFp,.003+uFp,x-hw);
  float potrh=smoothstep(-.012,.014,x+hw+trh*min(hw,.05)*1.5);
  float konec=1.-smoothstep(.75,1.,abs(d.y)/hl+trh*.35+(noise(vec2(x*55.,r.y*20.))-.5)*.3);
  float m=ostra*potrh*konec;if(m<.003)continue;
  float ryh=noise(vec2(x*75.,d.y*2.5+r.x*9.))*.6+noise(vec2(x*170.,d.y*5.))*.4-.5;
  float tn=(r3.y+r.y<.75?-.5:1.)*(.3+.6*r.y)+ryh*.6;
  t=mix(t,tn,m);a=mix(a,1.,m);h=max(h*(1.-m),m*(1.-smoothstep(0.,.016,abs(x-hw+.006))));
 }
 return vec3(t,a,h);
}
/* efekt Seta: krátké tahy štětcem v různých směrech, jemné stopy štětin */
vec2 brush(vec2 p,float cs,float sd){
 vec2 g=floor(p/cs);float v=0.,a=0.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
  vec2 c=g+vec2(float(i),float(j));vec2 r=hash2(c+sd),r2=hash2(c+sd+7.7),r3=hash2(c+sd+17.3);
  vec2 d=p-(c+.1+.8*r)*cs;float an=.785+1.5708*step(.5,r2.x)+(r3.x-.5)*.45,cA=cos(an),sA=sin(an);
  vec2 q=vec2(cA*d.x+sA*d.y,-sA*d.x+cA*d.y);q+=(vec2(noise(p*11.),noise(p*11.+5.))-.5)*.03;
  float m=(1.-smoothstep(.3,1.,length(q/(cs*vec2(1.1,.5)))))*smoothstep(.0,.6,r2.y+.3);
  float br=noise(vec2(q.x*14.+c.x,q.y*230.))*.6+noise(vec2(q.x*30.,q.y*480.+c.y))*.4;
  float t=(br-.5)*1.3+(hash(c+sd+2.)-.5)*.9;
  v=mix(v,t,m);a=mix(a,1.,m);
 }
 return vec2(v,a);
}
void surf(vec2 p,out S s){
 s=S0;vec3 b=lin(uCol);float vr=step(.5,uA.x)*step(uA.x,1.5);
 vec2 w=p+(vec2(noise(p*1.3+3.),noise(p*1.3+19.))-.5)*.14;
 vec4 a1,a2,b1,b2,c1,c2;float Aa,Ab,Ac;
 otLayer(w,.5,vec2(.36,.2),5.+uSeed,vr,.1,.8,.75,.03,.6,a1,a2,Aa);
 otLayer(w+2.3,.26,vec2(.18,.09),23.,vr,.3,.9,.28,.02,.8,b1,b2,Ab);
 otLayer(w+5.1,.13,vec2(.11,.03),47.,vr,.5,1.,.15,.01,.8,c1,c2,Ac);
 /* skládání zdola nahoru: základ (střední lesk), velké tahy, střední (krytí .6), drobné (krytí .32) */
 vec4 R1=a1+(1.-Aa)*vec4(.6,0.,0.,0.),R2=a2;
 const float topWeight=.32;
 float kb=.6*Ab,kc=topWeight*Ac;
 R1=b1*.6+(1.-kb)*R1;R2=b2*.6+(1.-kb)*R2;
 R1=c1*topWeight+(1.-kc)*R1;R2=c2*topWeight+(1.-kc)*R2;
 float G=clamp(R1.x,0.,1.),T=R1.y,tail=R1.w;
 float ang=.5*atan(R2.y,R2.x+1e-5),coh=min(1.,length(R2.xy));
 /* tah mírně mění tón (jen pár procent), ale hlavně lesk */
 vec3 col=tint(b,T*.14);
 col=mix(col,vec3(lum(col))*1.12+.02,.28*G);
 if(vr<.5){vec2 k1=swirl(w,.28,3.+uSeed),k2=swirl(w+.17,.18,31.+uSeed);
  float sw=k1.x+.7*k2.x,cl=fbmA(p+uSeed,2.6);
  float cm=fbmA(p+uSeed+4.,6.);col*=1.+.34*sw+.97*cl+.44*cm;col=mix(col,vec3(lum(col))*1.18+.03,clamp(sw*.45,0.,.22));
  G=clamp(G+sw*.35,0.,1.);}
 if(vr>.5){vec3 k1=pruhy(p+uSeed,vec2(.27,1.9),3.),k2=pruhy(p+uSeed+4.3,vec2(.16,1.2),29.);
  float sv=k1.x*.75+k2.x*.4;
  col*=1.+.27*sv+.09*(k1.z+.5*k2.z);col=mix(col,vec3(lum(col))*1.12+.02,clamp(sv*.3,0.,.22));
  G=clamp(G+sv*.42,0.,1.);}
 float compensation=1.;
 s.m=mix(.08,.5,G);
 s.r=mix(.80,.38,G)+tail*.08;
 s.an=vec2(-sin(ang),cos(ang))*coh*(.12+.3*G);
 /* sametové střídání matu a lesku */
 if(vr<.5){float gl=smoothstep(.3,.75,G+.35*fbmA(p+uSeed+9.,3.));s.r=mix(.82,.27,gl);s.m=mix(.06,.55,gl);compensation=.6;}
 if(uA.x>1.5){vec2 k1=brush(w,.2,11.+uSeed),k2=brush(w+.07,.13,57.+uSeed);
  float t=k1.x*.7+k2.x*.5,cl=fbmA(p+uSeed,2.4);
  vec3 c7=b*(1.+.3*t+.45*cl);float gl=clamp(.5+t*.8+cl*.5,0.,1.);
  c7=mix(c7,vec3(lum(c7))*1.2+.03,.3*gl);
  s.m=mix(.08,.5,gl);s.r=mix(.72,.3,gl);col=c7;s.tl=R2.zw*.3;s.h=.03*t;s.an=vec2(0.);}
 else{s.tl=R2.zw;s.h=R1.z;}
 /* Kompenzace kovu nesmí přepálit nejsvětlejší kanál krémového odstínu. */
 float peak=max(col.r,max(col.g,col.b));
 float room=max(0.,1.-peak)/compensation;
 s.m=mix(s.m,min(s.m,room),.55);
 s.c=clamp(col/max(peak,1.-compensation*s.m),0.,1.);}`;

  /* Encanto: měkké oblaky perleti. uA.z = 0 zlato, 1 stříbro, 2 zlato na fialovém podkladu. */
  T.encanto = `
void surf(vec2 p,out S s){
 s=S0;
 /* V metrech: nepravidelně zvlněná pole kolem 15–40 cm, bez společného směru. */
 vec2 q=rot(.58)*p+uSeed;
 vec2 w=q+.19*vec2(fbmA(q,4.1),fbmA(q+8.7,4.1));
 float cloud=fbmA(w,4.7)+.57*fbmA(rot(1.13)*w+2.6,10.5)
             +.24*fbmA(rot(-.32)*w+5.1,26.);
 float pearl=.1+.8*smoothstep(-.51,.49,cloud);
 float grain=grit(p,3.)-.5;
 float oro=step(1.5,uA.z);
 vec3 base=lin(uCol);
 float light=smoothstep(.15,.7,lum(base));
 /* Ostatní odstíny: stejná kresba, barva a síla odlesku podle vzorku z karty. */
 if(uA.z>3.5){
  float m4=mix(.07,.42,pearl)*(1.-.61*light);
  vec3 c4=base*mix(uMetB,uMetA,pearl)*(.97+.06*pearl+.055*grain);
  s.c=min(c4/(1.-.68*m4),vec3(1.));
  s.m=m4;s.r=.69-.29*pearl+.075*grain;
  s.h=.025*cloud+.042*grain;
  s.tl=(hash2(floor(p/uFp)+uSeed)-.5)*(.012+.048*pearl);
  return;
 }
 /* GOLD 07 podle Honzovy předlohy (15. 12.): měkké šampaňské zlato, tečkované přechody do šedomodré a tmavě olivové stíny. */
 if(uA.z>2.5){
  float sp=fbmA(rot(.9)*w+1.7,34.)+.6*fbmA(w+4.2,80.);
  float dark=smoothstep(-.05,.5,fbmA(w+11.7,2.2)+.18*sp);
  float blue=smoothstep(-.04,.3,fbmA(rot(.8)*w+7.3,3.6)+.5*fbmA(w+2.9,11.)+.34*sp);
  vec3 gold=lin(vec3(.81,.72,.50))*(.86+.26*pearl+.14*grain);
  vec3 c7=mix(gold,lin(vec3(.27,.31,.22))*(1.+.2*grain),.82*dark);
  c7=mix(c7,mix(base,lin(vec3(.48,.68,.66)),.72)*(1.-.25*dark+.1*grain),.88*blue);
  float m07=mix(.46,.14,blue)*(1.-.35*dark);
  s.c=min(c7/(1.-.55*m07),vec3(1.));
  s.m=m07;s.r=mix(.4,.62,blue)+.08*grain;
  s.h=.025*cloud+.042*grain;
  s.tl=(hash2(floor(p/uFp)+uSeed)-.5)*(.012+.048*pearl);
  return;
 }
 /* Odstín zůstává pod perletí patrný. U ORO přechází měď do světlého zlata. */
 vec3 sheen=mix(uMetB,uMetA,pearl);
 vec3 veil=mix(base,sheen,.105-.045*light);
 veil=mix(veil,sheen,oro*.66);
 vec3 color=mix(base,veil,pearl)*(.97+.08*pearl+.055*grain);
 /* Široký odraz světel scény, bez anizotropie štětin. U světlých bází necháme rezervu pro odlesk. */
 float metal=mix(.07,.42,pearl)*(1.-.61*light);
 s.c=min(color/(1.-.68*metal),vec3(1.));
 s.m=metal;
 s.r=.69-.29*pearl+.075*grain;
 s.h=.025*cloud+.042*grain;
 s.tl=(hash2(floor(p/uFp)+uSeed)-.5)*(.012+.048*pearl);
}`;

  /* MagicTouch. uA.z řada (0 metal, 1 Gold, 2 Matt, 3 Pearl).
     Podle fotek: nerezové hladítko nanáší široké ploché tahy (plošky), které se překrývají ve třech vrstvách; ploška je hranatá (rovné,
     mírně šikmé hrany, zaoblené rohy), poměr stran asi 2:1, 8–25 cm, směr tahů se plynule mění po 0,5–1 m. Každá ploška má o několik % jiný jas
     a lehce jiný náklon (proto se při dopadu světla od okna třpytí po ploškách), na hraně bývá tenký stříbrný proužek ostřihnutého materiálu.
     Nad tím leží světlý zakalený závoj (suchý přetah) s rýžkami ve směru tahu. Reliéf je jen krok na hraně plošky (desetiny mm). */
  T.magictouch = `
/* plošky hladítka. Každá buňka mřížky cs (m) nese jednu plochou plošku: zaoblený obdélník poloos sz (m) ve směru tahu; směr řídí plynulé pole,
   es = měkkost hrany (m). Plošky se skládají podle pořadí z (nejvyšší vyhraje), pořadí je náhodné.
   A = (tón -.5..+.5, náklon u, náklon v, stříbrná hrana 0..1), B = (pokrytí 0..1, směr tahu x, y, výška plošky -.5..+.5) */
void plates(vec2 p,float cs,vec2 sz,float sd,float es,out vec4 A,out vec4 B){
 vec2 g=floor(p/cs);float keep=1.,ws=0.;vec4 sa=vec4(0.);vec3 sb=vec3(0.);float sh=0.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
  vec2 c=g+vec2(float(i),float(j));vec2 r=hash2(c+sd),r2=hash2(c+sd+41.7),r3=hash2(c+sd+9.1);
  vec2 cp=(c+.1+.8*r)*cs;
  float an=r2.x*3.1416,cA=cos(an),sA=sin(an);
  vec2 d=p-cp;vec2 q=vec2(cA*d.x+sA*d.y,-sA*d.x+cA*d.y);
  q.x+=q.y*(r2.y-.5)*1.3;q.y+=q.x*(r3.y-.5)*.35;
  vec2 h=sz*(.65+.7*hash(c+sd+5.3));
  float rc=min(h.x,h.y)*.12;
  vec2 a2=abs(q)-h+rc;
  float dd=length(max(a2,0.))+min(max(a2.x,a2.y),0.)-rc+(noise(q*14.+c*5.)-.5)*.014+(noise(q*55.+c*2.)-.5)*.004;
  float m=1.-smoothstep(-es,es,dd);
  float w=m*exp(9.*r3.x);
  float lw=max(.0035,uFp*1.2);
  float ln=(1.-smoothstep(0.,lw,abs(dd+lw*.7)))*step(.6,r3.y)*smoothstep(.4,.62,noise(q*30.+c*3.))*smoothstep(0.,.7,q.x/h.x);
  vec2 u=q/h;
  vec4 t=vec4((hash(c+sd+2.2)-.5)+u.x*(r.x-.5)*.5+u.y*(r.y-.5)*.3,(r2.x-.5)+u.x*(r3.x-.5)*.6,(r2.y-.5)+u.y*(r3.y-.5)*.6,ln);
  sa+=w*t;sb+=w*vec3(cA,sA,r3.x-.5);ws+=w;keep*=1.-m;}
 float k=1./max(ws,1e-4);
 A=sa*k;B=vec4(1.-keep,normalize(sb.xy*k+vec2(1e-4,0.)),sb.z*k);}
/* Tahy podle Honzových předloh (zlatý Magictouch, šedá kuchyň): měkké nepravidelné "otisky" hladítka do všech stran,
   uvnitř jemné stopy po směru tahu a světlé šmouhy na jedné hraně. Vrací (tón, stopy, světlá hrana). */
vec3 dabs(vec2 p,float cs,vec2 sz,float sd,vec3 acc){
 vec2 g=floor(p/cs);
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
  vec2 c=g+vec2(float(i),float(j));vec2 r=hash2(c+sd),r2=hash2(c+sd+41.7),r3=hash2(c+sd+9.1);
  vec2 d=p-(c+.1+.8*r)*cs;float an=r2.x*6.2832,cA=cos(an),sA=sin(an);
  vec2 q=vec2(cA*d.x+sA*d.y,-sA*d.x+cA*d.y);q.y+=q.x*q.x*(r2.y-.5)*5.;
  vec2 e=q/(sz*(.7+.65*r3.x));
  float dd=length(e)+(noise(q*22.+c*5.)-.5)*.7+(noise(q*70.+c*2.)-.5)*.35;
  float m=(1.-smoothstep(.55,1.2,dd))*.88;
  if(m<.004)continue;
  float st=noise(vec2(q.x*16.+c.x,q.y*240.))*.6+noise(vec2(q.x*34.,q.y*560.+c.y))*.4-.5;
  float rim=smoothstep(.15,.7,e.y)*(1.-smoothstep(.75,1.1,dd))*smoothstep(.42,.7,noise(vec2(q.x*24.,q.y*130.)+c));
  float t=r3.y-.5+e.y*.35;
  acc=mix(acc,vec3(t,st,rim*step(.4,hash(c+sd+3.3))),m);}
 return acc;}
void surf(vec2 p,out S s){
 s=S0;vec3 b=lin(uCol);float ty=uA.z,mt=step(1.5,ty)*step(ty,2.5),pearlw=step(2.5,ty)*step(.7,lum(b));
 vec2 wp=p+vec2(fbmA(p+3.+uSeed,6.),fbmA(p+7.,6.))*.035;
 vec3 D=vec3(0.);
 D=dabs(wp,.17,vec2(.15,.085),5.+uSeed,D);
 D=dabs(wp+3.1,.13,vec2(.11,.05),23.+uSeed,D);
 D=dabs(wp+7.7,.19,vec2(.13,.04),61.+uSeed,D*.999);
 float cl=fbmA(wp+uSeed,1.6),md=fbmA(wp+5.,9.),gm=grit(p,4.),vs=vis(.004);
 float tone=D.x*.9+D.y*.55*vs+cl*.35+md*.3;
 float lite=D.z;
 float amp=mix(.64,.45,mt)*(1.-.72*pearlw);
 vec3 c=tint(b,tone*amp);
 c=mix(c,min(c*1.7+.09,vec3(1.)),lite*mix(.6,.4,mt)*(1.-.6*pearlw));
 c*=1.+(gm-.5)*mix(.09,.04,mt);
 s.c=c;
 s.h=tone*.07+lite*.05+(gm-.5)*.04;
 s.r=mt>.5?clamp(.8-lite*.1-tone*.06+(gm-.5)*.05,.4,.95):clamp(.6-tone*.22-lite*.12+(gm-.5)*.07,.25,.82);
 s.m=mt>.5?0.:mix((ty>2.5?.38:.5),.06,pearlw)+(gm-.5)*.15*(1.-pearlw);
 s.an=vec2(0.);
 s.tl=vec2(D.y,D.x)*mix(.022,.007,mt);}`;

  /* Varianta pro jedno vykreslení do tří map najednou (WEBGL_draw_buffers). Stejný výpočet jako HEAD, ale povrch se počítá
     3x místo 5x (původně se každá mapa pekla zvlášť a sklon znovu přepočítal celý povrch). Výsledek je stejný. */
  const MAIN_FROM = HEAD.indexOf('void main(){'), MAIN_TO = HEAD.indexOf('#define S0');
  const HEAD_MRT = '#extension GL_EXT_draw_buffers : require\n' + HEAD.slice(0, MAIN_FROM) + `void main(){
 vec2 p=uOrg+vUv*uSpan;S s;surf(p,s);
 float d0=(hash(gl_FragCoord.xy)-.5)/255.,d1=(hash(gl_FragCoord.xy+19.)-.5)/255.;
 S sx;S sy;float e=uFp;surf(p+vec2(e,0.),sx);surf(p+vec2(0.,e),sy);
 vec2 sl=clamp((vec2(s.h-sx.h,s.h-sy.h)/(e*1000.)+s.tl)/uNS,-1.,1.);sl=sign(sl)*sqrt(abs(sl));
 gl_FragData[0]=vec4(sqrt(clamp(s.c,0.,1.))+d0,clamp(s.r,.04,1.)+d0);
 gl_FragData[1]=vec4(sl*.5+.5+d1,clamp(s.h/uHR+.5,0.,1.),clamp(s.cav,0.,1.));
 gl_FragData[2]=vec4(clamp(s.m,0.,1.),clamp(s.an,-1.,1.)*.5+.5,clamp(s.co,0.,1.));
}
` + HEAD.slice(MAIN_TO);

  window.TM_VZ_MAT = { SURFACE: HEAD.slice(0, MAIN_FROM) + HEAD.slice(MAIN_TO), HEAD, HEAD_MRT: MAIN_FROM > 0 && MAIN_TO > MAIN_FROM ? HEAD_MRT : '', T };
})();
