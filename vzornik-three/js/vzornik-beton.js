/* Beton a travertino pro Three.js verzi: přepis starých fotkových shaderů (vzornik-sterky.js, vzornik-travertino.js)
   do stejného formátu jako ostatní techniky, tedy surf(p, S) v metrech stěny. Struktura se bere z fotek vlastních realizací (uPh0).
   Výška s.h je v milimetrech; převod ze starých jednotek je koeficient KH. */
(function () {
  const MAT = window.TM_VZ_MAT;
  const COMMON = `
const float KH=5.;
/* tahy hladítkem: v každé buňce jiný směr, buňky se měkce prolínají */
float strokesB(vec2 p,float sc,float len){
 vec2 g=floor(p*sc);float acc=0.,ws=0.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
  vec2 c=g+vec2(float(i),float(j));vec2 cp=(c+vec2(hash(c),hash(c+7.1)))/sc;
  float d=length(p-cp)*sc;float w=exp(-d*d*1.7);
  vec2 q=rot(hash(c+3.3)*3.1416)*(p-cp)*sc;
  float bow=q.x*q.x*.35;
  acc+=noise(vec2(q.x*1.3,(q.y+bow)*len)+c*13.)*w;ws+=w;}
 return acc/ws;}
`;
  MAT.T.beton = COMMON + `
float zf(vec2 q,float fx,float fy){return noise(vec2(q.x*fx,q.y*fy))*.62+noise(vec2(q.x*fx*2.3,q.y*fy*2.1)+3.)*.38;}
void surf(vec2 p,out S s){
 s=S0;vec3 b=lin(uCol);float lb=lum(b);
 vec2 wp=p+vec2(fbmA(p+3.,2.2),fbmA(p+14.,2.2))*.06;
 float e1,e2,e3;vec2 d1,d2,d3,l1,l2,l3;vec4 x1,x2,x3;
 float t1=strokes(wp,.36,vec2(.27,.09),0.,3.14,5.+uSeed,.4,.64,e1,d1,l1,x1);
 float t2=strokes(wp+2.3,.21,vec2(.16,.055),0.,3.14,23.,.4,.5,e2,d2,l2,x2);
 float t3=strokes(wp+7.9,.12,vec2(.09,.03),0.,3.14,41.,.5,.5,e3,d3,l3,x3);
 float cl=fbmA(wp+uSeed,1.7),md=fbmA(wp+7.,5.5),fi=fbmA(wp,16.);
 float tone=t1*.75+t2*.45+t3*.22;
 /* nezatažené ostrůvky: hladké tvary protažené podle tahu (tři směry plynule přecházejí), utržený okraj dodá jemný šum */
 vec3 fw=vec3(noise(wp*.9+1.),noise(wp*.9+7.),noise(wp*.9+13.));fw=fw*fw*fw;fw/=fw.x+fw.y+fw.z;
 vec2 uA=rot(.55)*wp,uB=rot(-.5)*wp+3.,uC=rot(1.45)*wp+9.;
 float zl=dot(vec3(zf(uA,1.5,4.8),zf(uB,1.5,4.8),zf(uC,1.5,4.8)),fw);
 float zs=dot(vec3(zf(uA+5.,3.2,9.),zf(uB+5.,3.2,9.),zf(uC+5.,3.2,9.)),fw);
 vec2 uv=uA*fw.x+uB*fw.y+uC*fw.z;
 float zb=noise(wp*1.3+uSeed*9.)*.7+noise(wp*3.1+6.)*.3;
 float rag=(noise(p*42.)-.5)*.1+(noise(p*105.)-.5)*.04*vis(.0095);
 float isl=max(smoothstep(.0,.03,zl*.8+zb*.2+rag-.672),smoothstep(.0,.03,zs*.74+zb*.26+rag-.715));
 float cr=noise(p*190.)*.5+noise(p*105.+3.)*.5;
 float pit=smoothstep(.72,.8,noise(p*140.+7.))*isl;
 float sk=dot(vec3(noise(vec2(uA.x*2.2,uA.y*15.)+4.),noise(vec2(uB.x*2.2,uB.y*15.)+8.),noise(vec2(uC.x*2.2,uC.y*15.)+2.)),fw)-.5;
 vec2 pc=p*130.;vec2 pf=fract(pc)-.5;
 float pr=step(.9985,hash(floor(pc)))*(1.-smoothstep(.12,.36,length(pf)))*vis(.0077);
 float ln=((1.-smoothstep(0.,.05,abs(e1-.9)))+(1.-smoothstep(0.,.05,abs(e2-.9)))*.7)*smoothstep(.45,.72,noise(wp*13.+3.));
 float v=cl*.46+md*.2+tone*.22+fi*.03+sk*.11;
 vec3 c=tint(b,v);
 float itn=mix(.9,1.2,1.-smoothstep(.12,.6,lb));
 c*=mix(1.,itn*(1.+(cr-.5)*.4)*(1.-pit*.18),isl)-pr*.14;
 c+=isl*(1.-smoothstep(.1,.5,lb))*(.025+(cr-.5)*.05);
 float pol=smoothstep(.45,.75,fbmA(wp+9.,3.2)+.5);
 c*=1.+pol*(1.-e2)*.02;
 s.c=c;
 s.r=clamp(.88-pol*(1.-e2)*.22-tone*.06+isl*.1,.5,1.);
 s.h=(tone*.14+fi*.07+sk*.05+ln*.05+isl*(.25+(cr-.5)*.4-pit*.1)+smoothstep(.7,1.,e1)*.05-pr*.16);
 s.cav=clamp(pr*.7+isl*pit*.6,0.,1.);
}
`;
  MAT.T.travertino = COMMON + `
void surf(vec2 p,out S s){
 s=S0;vec3 b=lin(uCol);float gl,h;
 float gDir=uA.x;if(gDir>3.5){gDir=2.;p*=2.4;}
 vec3 col;
 vec2 pp=abs(gDir-1.)<.5?p.yx:p;float br=gDir<1.5?1.:0.,sm=gDir>2.5&&gDir<3.5?1.:0.;vec2 q=pp;q.y+=(fbm(pp*vec2(.5,1.6))-.5)*.12;
 float band=sin(q.y*19.+fbm(pp*vec2(.8,5.))*3.)*.5+.5;
 float lay=fbm(vec2(q.x*.9,q.y*13.)+uSeed);
 col=b*(1.+(band-.5)*.1+(lay-.5)*.3)*(1.+(fbm(pp*3.)-.5)*.2);
 float pn=noise(vec2(pp.x*34.,q.y*190.));
 float pore=smoothstep(.8,.9,pn)*smoothstep(.45,.6,noise(pp*vec2(3.,26.)));
 float lf=210.;
 float gN=noise(vec2(pp.x*1.6+fbm(pp*vec2(.6,2.))*2.,q.y*lf+fbm(pp*vec2(.4,9.))*3.));
 float gD=smoothstep(.52,.82,gN)*(.55+.45*noise(vec2(pp.x*2.2,q.y*7.)));
 float gL=(1.-smoothstep(.22,.42,gN))*.5;
 pore*=mix(mix(1.9,1.,br),.12,sm);
 /* Zahlazení přeruší světlou i tmavou stranu rýh ve stejném místě. */
 float brush=br*mix(.25,1.,smoothstep(.43,.70,noise(vec2(pp.x*3.6,q.y*8.)+uSeed)));
 gD*=brush;gL*=brush;
 col*=1.-pore*.22;col*=1.-gD*.34+gL*.16;
 h=(lay-.5)*mix(.2,.04,sm)-pore*mix(.24,.1,br)-gD*.45+gL*.25;gl=mix(.1,.35,sm);
 if(uA.w>.5){ /* strukturu dodá fotka skutečného vzorku (detailní mapa); tady jen klidné tónování plochy */
  float cl=fbm(p*1.1+uSeed)-.5,c2=fbm(p*3.7+4.)-.5;
  col=b*(1.+cl*.16+c2*.07);h=0.;gl=.2;}
 else if(gDir>1.5&&gDir<2.5){ /* hrubší a jemnější: přerušované vodorovné pásy dírek a drobků na hladkém podkladu */
/* podle fotek realizací: v pásech je propadlá zrnitá krupice (tmavší), v ní zůstávají hladké hřbety stlačené hladítkem
     s okrajem roztrhaným ve směru tahu; mezi pásy souvislá hladká plocha s ojedinělými důlky */
  vec2 q=p;q.y+=(fbm(p*vec2(1.1,2.2))-.5)*.16+(noise(p*14.)-.5)*.012;
  float bv=fbm(vec2(q.x*1.15,q.y*7.5)+uSeed*3.);
  vec2 w=q+vec2(fbm(q*vec2(9.,30.)+2.)-.5,0.)*.05;
  float n1=noise(vec2(w.x*17.,w.y*62.))*.46+noise(vec2(w.x*44.,w.y*128.)+3.)*.32+noise(w*vec2(120.,230.)+9.)*.22;
  float g=smoothstep(0.,.03,n1-.6+(bv-.5)*1.55);
  float gr=noise(p*300.)-.5,g2=noise(p*150.+5.)-.5;
  float rim=g*(1.-smoothstep(.0,.07,n1-.6+(bv-.5)*1.55-.03));
  float cl=fbm(p*1.2+uSeed)-.5,sw=fbm(vec2(q.x*.8,q.y*6.)+4.)-.5;
  col=b*(1.+cl*.2+sw*.14+gr*.05);
  col*=1.-g*(.13+g2*.2+gr*.16)-rim*.1;
  col=mix(col,min(b*1.1+.02,vec3(1.)),(1.-g)*smoothstep(.45,.7,bv)*.35);
  h=-g*(.34+g2*.22+gr*.14)-rim*.12+gr*.012;gl=mix(.2,.02,g);}
 s.c=clamp(col,0.,1.);s.r=clamp(.85-gl*.8,.35,.95);s.m=0.;
 /* Patina v pórech a ve vrstvách. Odlesk se řídí osvětlením a úhlem kamery. */
 if(uB.x>.5){
  float cloud=fbm(p*1.6+uSeed*2.),fleck=fbm(p*6.5+cloud*2.);
  float patina=smoothstep(.42,.72,cloud*.65+fleck*.45);
  float depth=smoothstep(.02,.16,-h);
  float mask=clamp(br>.5 ? .24*patina+brush*depth : patina*mix(1.,.35,sm)+depth,0.,1.);
  s.c*=1.+(cloud-.5)*.35;
  s.m=mask*uB.y;
  s.r=mix(s.r,.32+.14*noise(p*70.),s.m);
  s.co=uB.z*.8;
 }
 s.h=h*KH;s.cav=clamp(-h*.9,0.,1.);}`;
})();
