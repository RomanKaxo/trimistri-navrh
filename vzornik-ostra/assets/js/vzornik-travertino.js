/* Travertino: vzhled ze starší testovací verze (vzornik-test), na přání majitelů 5. 12. */
  window.TM_TRAVERTIN = `
#extension GL_OES_standard_derivatives : enable
precision highp float;
uniform vec2 uRes; uniform float uMode;
uniform sampler2D uPlate, uMask, uSample;
uniform mat3 uH; uniform vec2 uWall;
uniform float uTech, uTechP, uReveal, uSeed;
uniform vec3 uCol, uColP;
uniform float uFine,uDir;
float gDir;
uniform vec3 uM0,uM1,uM2;
uniform vec3 uFin,uMet;
uniform float uTime;
uniform float uProv;
float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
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
uniform sampler2D uPh0,uPh1,uPh2,uPh3,uPh4;
/* struktura z fotek vlastních realizací: náhodné výřezy se měkce prolínají, aby se neopakoval vzor */
float foto(sampler2D s,vec2 uv){
 vec2 g=floor(uv*2.),f=fract(uv*2.);float v=0.,ww=0.;
 for(int j=0;j<2;j++)for(int i=0;i<2;i++){
  vec2 o=vec2(float(i),float(j)),c=g+o,d=f-o;
  vec2 k=smoothstep(.15,.85,1.-abs(d));float w=k.x*k.y;
  vec2 off=.32+.36*vec2(hash(c+uSeed),hash(c+5.7));
  v+=(texture2D(s,off+d*.31).r-.5)*w;ww+=w*w;}
 return v/sqrt(max(ww,.0001));}
/* překrývající se tahy široké štětky do kříže: každý tah má vlastní tón a štětiny */
float kriz(vec2 p,float sc,float seed){
 vec2 g=floor(p*sc);float acc=0.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
  vec2 c=g+vec2(float(i),float(j));vec2 cp=(c+vec2(hash(c+seed),hash(c+seed+7.1)))/sc;
  float an=(hash(c+seed+2.2)>.5?.78:-.78)+(hash(c+seed+4.4)-.5)*.45;
  vec2 q=rot(an)*(p-cp)*sc;q.y+=q.x*q.x*.18;
  float e=q.x*q.x*.75+q.y*q.y*7.+(noise(q*vec2(3.,14.)+c)-.5)*.8;
  float m=smoothstep(1.15,.25,e);
  float br=noise(vec2(q.x*2.2,q.y*38.)+c*5.)-.5;
  acc=mix(acc,(hash(c+seed+9.9)-.5)*1.3+br*.9,m*.85);}
 return acc;}
vec3 surf(vec2 p,float t,vec3 b,out float gl,out float h){
 gDir=uDir;if(uDir>3.5&&t>2.5&&t<3.5){gDir=2.;p*=2.4;} /* jemnější travertino */

 vec3 col;
 if(t<.5){ /* betonová stěrka */
  float c1=fbm(p*1.2+uSeed),c2=fbm(p*4.5+3.),st=strokes(p,2.4,9.),gr=noise(p*420.);
  float v=(c1-.5)*.85+(c2-.5)*.45+(st-.5)*.55;
  float burn=smoothstep(.62,.8,strokes(p+5.,1.6,12.));v-=burn*.18;
  vec2 pc=p*170.;vec2 pf=fract(pc)-.5;
  float pr=step(.985,hash(floor(pc)))*smoothstep(.3,.1,length(pf))*step(.45,c2)*uFine;
  col=b*(1.+v*.7)*(1.+(gr-.5)*.07*uFine);col*=1.-pr*.35;
  h=v*.6+gr*.06-pr*.5;gl=.04;
 }else if(t<1.5){ /* benátský štuk */
  float s1=strokes(p,3.2,5.),s2=strokes(p+11.,7.,4.),c=fbm(p*1.1+uSeed);
  float v=(s1-.5)*1.15+(s2-.5)*.65+(c-.5)*.7;
  float vn=pow(1.-abs(sin((fbm(p*2.3)+s1*.5)*10.)),26.);
  col=b*(1.+v*.62);col=mix(col,b*.74,smoothstep(.54,.72,s1)*.55);col=mix(col,min(b*1.28+.03,vec3(1.)),vn*.45);
  h=v*.12;gl=.45+.5*s2;
 }else if(t<2.5){ /* marmorino */
  float c=fbm(p*2.4+uSeed),s=strokes(p,4.2,3.5),gr=noise(p*360.);
  float v=(c-.5)*.75+(s-.5)*.6;
  float vn=pow(1.-abs(sin((c+s*.3)*7.)),22.);
  col=b*(1.+v*.5)*(1.+(gr-.5)*.05*uFine);col=mix(col,min(b*1.12,vec3(1.)),vn*.25);
  h=v*.2+gr*.018;gl=.22+.25*s;
 }else if(t<3.5){ /* travertino */
  vec2 pp=abs(gDir-1.)<.5?p.yx:p;float br=gDir<1.5?1.:0.,sm=gDir>2.5&&gDir<3.5?1.:0.;vec2 q=pp;q.y+=(fbm(pp*vec2(.5,1.6))-.5)*.12;
  float band=sin(q.y*19.+fbm(pp*vec2(.8,5.))*3.)*.5+.5;
  float lay=fbm(vec2(q.x*.9,q.y*13.)+uSeed);
  col=b*(1.+(band-.5)*.1+(lay-.5)*.3)*(1.+(fbm(pp*3.)-.5)*.2);
  float pn=noise(vec2(pp.x*mix(22.,34.,uFine),q.y*mix(110.,190.,uFine)));
  float pore=smoothstep(.8,.9,pn)*smoothstep(.45,.6,noise(pp*vec2(3.,26.)));
  float lip=smoothstep(.7,.8,pn)*(1.-pore);
  /* kartáčování: husté jemné rýhy ve směru tahu, různě dlouhé, světlé hřbety a tmavá dna */
  float lf=mix(70.,210.,uFine);
  float gN=noise(vec2(pp.x*1.6+fbm(pp*vec2(.6,2.))*2.,q.y*lf+fbm(pp*vec2(.4,9.))*3.));
  float gD=smoothstep(.52,.82,gN)*(.55+.45*noise(vec2(pp.x*2.2,q.y*7.)));
  float gL=smoothstep(.42,.22,gN)*.5;
  pore*=mix(mix(1.9,1.,br),.12,sm);gD*=br;gL*=br;
  col*=1.-pore*mix(.12,.22,uFine);col*=1.-gD*.34+gL*.16;
  h=(lay-.5)*mix(.2,.04,sm)-pore*mix(.24,.1,br)-gD*.45+gL*.25;gl=mix(.1,.35,sm);
  if(gDir>3.5){ /* hodně strukturované: struktura z fotky skutečného vzorku firmy */
   float v=texture2D(uSample,p/1.25+uSeed).r-.5;
   float f=texture2D(uSample,p/1.25+uSeed,3.).r-.5;col=b*(1.+v*1.15+f*.7);h=v*1.3;gl=.07;}
 }else if(t<4.5){ /* patinování */
  float c=fbm(p*1.5+uSeed),m=fbm(p*6.+c*2.),sp=fbm(p*20.);
  float v=(c-.5)*1.1+(m-.5)*.7+(sp-.5)*.3;
  vec3 dk=b*vec3(.66,.62,.57),lt=min(b*1.16+.03,vec3(1.));
  col=mix(dk,lt,clamp(.55+v-(sp-.5)*.3*(1.-uFine),0.,1.));
  h=v*.3+sp*.08;gl=.1;
 }else if(t<5.5){ /* Ottocento a Seta */
  float s=strokes(p,5.5,2.4),c=fbm(p*1.8+uSeed);
  vec2 q=rot(.5+s*1.4)*p;float fib=noise(q*vec2(60.,700.));
  col=b*(1.+(s-.5)*.36+(c-.5)*.16)*(1.+(fib-.5)*.05*uFine);
  h=s*.08+fib*.03;gl=.35+.6*s;
 }else if(t<6.5){ /* limewash: jemně mráčkovitý matný vápenný nátěr, široké měkké tahy bez ostrých hran, teplejší a chladnější místa */
  float cl=fbm(p*.65+uSeed),md=fbm(p*2.1+cl*1.5+3.),st=strokes(p,2.1,1.7),st2=strokes(p+4.,4.3,1.4);
  float v=(cl-.5)*1.15+(md-.5)*.5+(st-.5)*.45+(st2-.5)*.22;
  vec3 dk=b*vec3(.80,.785,.75),lt=min(b*vec3(1.17,1.15,1.10)+.025,vec3(1.));
  col=mix(dk,lt,clamp(.5+v*1.9,0.,1.));
  col=mix(col,col*vec3(1.04,1.0,.93),smoothstep(.45,.75,fbm(p*1.3+7.))*.5);
  col*=1.+(noise(p*320.)-.5)*.045*uFine;
  /* tahy štětkou do kříže: dva směry štětin, v místech se překrývají */
  vec2 wp=p+(vec2(noise(p*3.),noise(p*3.+31.))-.5)*.09;vec2 a=rot(.78)*wp,bq=rot(-.78)*wp;
  float br=mix(noise(a*vec2(7.,90.))-.5,noise(bq*vec2(7.,90.)+9.)-.5,smoothstep(.35,.65,noise(p*3.5+2.)));
  col*=1.+br*.13;h=v*.07+br*.05;gl=0.;
 }else{ /* Encanto: barva z kartáče, mraky světlejších a tmavších míst, perleťový kovový závoj (zlatý nebo stříbrný) v měkkých tazích hladítka */
  float c=fbm(p*1.1+uSeed),st=strokes(p,4.6,3.),st2=strokes(p+6.,10.,2.6),m=fbm(p*4.+c*2.);
  float au=smoothstep(.25,.95,c*.45+st*.5+st2*.45+(m-.5)*.4);
  vec3 sh=gDir>.5?pow(vec3(.86,.87,.92),vec3(2.2)):pow(vec3(.90,.76,.52),vec3(2.2));
  vec3 dk=b*vec3(.80,.78,.82),lt=min(b*1.14+.02,vec3(1.));
  col=mix(dk,lt,au);col=mix(col,sh,smoothstep(.55,.88,st2)*.30*au+au*.10);
  col*=1.+(noise(p*400.)-.5)*.1*uFine;
  h=(st-.5)*.18+(st2-.5)*.08;gl=.3+.4*au;
 }
 float v=0.,k=0.;
 if(t<.5){v=foto(uPh0,p/.9);k=.5;}

 else if(t>2.5&&t<3.5&&gDir>1.5&&gDir<2.5){v=foto(uPh2,p/.9);k=.85;}
 else if(t>4.5&&t<5.5){v=foto(uPh3,p/1.1);k=.45;}
 else if(t>6.5&&t<7.5){v=foto(uPh4,p/1.1);k=.6;}
 if(k>0.){float soft=fbm(p*1.3+uSeed)-.5;float en=step(6.5,t),be=step(t,.5);col=mix(col,b*(1.+soft*.35),mix(.7,.25,en))*(1.+v*k);h=v*k*mix(mix(.35,.18,be),.8,step(2.5,t)*step(t,3.5));}
 /* zvýraznění kresby, aby stěrky na stěně vynikly */
 if(t>5.5&&t<6.5){ /* limewash */
  float a1=kriz(p,2.3,1.+uSeed),a2=kriz(p+.19,3.6,31.),cl=fbm(p*.9+uSeed)-.5;
  float w=a1*.75+a2*.45+cl*.7;
  col=mix(b*vec3(.70,.685,.65),min(b*vec3(1.26,1.24,1.19)+.04,vec3(1.)),clamp(.5+w*.8,0.,1.));
  col*=1.+(noise(p*300.)-.5)*.06*uFine;h=w*.13;gl=0.;}
 if(t>2.5&&t<3.5&&gDir>1.5&&gDir<2.5){ /* Travertino Romano: velké mraky, světlé tahy hladítkem a hluboké póry */
  vec2 q=rot(.55)*p+(fbm(p*2.2)-.5)*.35;
  float cl=smoothstep(.32,.7,fbm(p*1.35+uSeed*3.))-.5,sm=smoothstep(.5,.72,fbm(vec2(q.x*1.3,q.y*4.6)+8.));
  float po=smoothstep(.66,.8,noise(vec2(q.x*26.,q.y*75.)))*smoothstep(.42,.62,fbm(q*vec2(2.,7.)+3.));
  col*=1.+cl*.55;col=mix(col,min(b*1.28+.06,vec3(1.)),sm*.55);col*=1.-po*.42*(1.-sm*.5);
  h=h*1.25*(1.-sm*.75)-po*.35+sm*.12;gl=.1+sm*.5;}
 if(t>.5&&t<1.5){ /* benátský štuk: hloubka a lesk */
  float k1=strokes(p+21.,2.1,3.)-.5;col*=1.+k1*.55;gl=min(1.,gl+.2+max(k1,0.));}
 if(t<.5){float cl=fbm(p*1.15+uSeed*2.)-.5,st=strokes(p+8.,2.,7.)-.5;col*=1.+cl*.6+st*.35;h*=1.4;}
 if(t>3.5&&t<4.5){col=b*max(vec3(0.),1.+(col/max(b,vec3(.02))-1.)*1.55);}
 if(t>4.5&&t<5.5){float k2=strokes(p+14.,3.4,2.2)-.5;col*=1.+k2*.75;gl=clamp(gl+k2*1.2,0.,1.);}
/* Ottocento podle předlohy: sametové plochy s ostře utrženými světlými skvrnami po hladítku */
 if(t>4.5&&t<5.5){vec2 w=p+(vec2(fbm(p*4.),fbm(p*4.+13.))-.5)*.35;
  float a=fbm(w*2.1+uSeed),bb=fbm(rot(.9)*w*vec2(3.2,5.5)+7.),fl=smoothstep(.54,.6,a*.6+bb*.4),dk=smoothstep(.55,.68,fbm(w*2.8+31.));
  col=b*(1.+(a-.5)*.35+fl*.3-dk*.16)*(1.+(noise(p*380.)-.5)*.05*uFine);h=fl*.03;gl=.18+fl*.45;}
 /* Impérium podle předlohy: kovový povrch s jemným zrnem a velkými plochými tahy hladítka */
 /* Marmorino Naturale podle předlohy: hladká plocha s řídkými shluky důlků po tazích hladítka */
 if(t>1.5&&t<2.5&&gDir<.5){vec2 q=rot(1.15)*p+(vec2(fbm(p*3.),fbm(p*3.+5.))-.5)*.25;
  float cluster=smoothstep(.54,.72,fbm(vec2(q.x*2.1,q.y*4.5)+uSeed*5.)),pit=smoothstep(.6,.74,noise(vec2(q.x*34.,q.y*80.))*.65+noise(q*140.)*.35)*cluster;
  float tex=noise(p*230.)-.5,cl=fbm(p*1.4+uSeed)-.5;
  col=b*(1.+cl*.28+tex*.07*uFine)*(1.-pit*.34);col=mix(col,min(b*1.14+.02,vec3(1.)),smoothstep(.55,.75,strokes(p+3.,2.6,3.))*.4);
  h=cl*.04+tex*.025-pit*.3;gl=.22;}
 if(t>7.5&&t<8.5){float acc=0.;
  for(int i=0;i<3;i++){float fi=float(i);vec2 q=rot(.4+fi*1.15)*p*(2.1+fi*.55)+fi*7.3+uSeed;q+=(noise(q*.8)-.5)*.55;
   vec2 c=floor(q),f=fract(q);float edge=smoothstep(0.,.05,f.x)*smoothstep(0.,.4,f.y);acc+=(hash(c+fi*3.1)-.5)*mix(.45,1.,edge);}
  float gr=noise(p*430.)-.5,gr2=hash(floor(p*260.))-.5;
  col=b*(1.+acc*.2+(fbm(p*.8+4.)-.5)*.25)*(1.+(gr*.2+gr2*.14)*mix(.35,1.,uFine));
  h=acc*.012+gr*.02;gl=clamp(.55+acc*.5,0.,1.);}
 if(t>6.5&&t<7.5){vec2 w=p+(vec2(fbm(p*5.),fbm(p*5.+9.))-.5)*.3;float ve=smoothstep(.035,.0,abs(fbm(w*4.2+3.)-.5))*smoothstep(.42,.66,fbm(p*1.8+12.));col=mix(col,col*.68,ve*.8);col=mix(col,min(col*1.3+.03,vec3(1.)),smoothstep(.03,.0,abs(fbm(w*4.2+3.)-.545))*.45);h-=ve*.03;}
 if(t>6.5&&t<7.5){float k3=smoothstep(.5,.78,strokes(p+17.,3.8,3.));col*=1.+(fbm(p*1.6)-.5)*.35;col=mix(col,col*1.45+.03,k3*.6);gl=min(1.,gl+k3*.4);}
 if(t>1.5&&t<2.5&&gDir>.5){ /* marmorino v kombinaci barev: mramorování se šikmými žilami */
  vec2 w=p+(vec2(fbm(p*1.7),fbm(p*1.7+19.))-.5)*.55;
  float u=w.x*.89-w.y*.45,a=w.x*.45+w.y*.89;
  float cl=fbm(vec2(u*3.2,a*1.1)+uSeed),wi=fbm(vec2(u*9.,a*2.2)+4.);
  vec3 c0=uM0,c1=uM1,c2=uM2;
  vec3 mc=mix(pow(c0,vec3(2.2)),pow(c1,vec3(2.2)),smoothstep(.45,.75,cl*.6+wi*.4));
  mc*=1.+(fbm(p*6.)-.5)*.3;
  float band=abs(fract(u*.62+.13+(fbm(vec2(u*2.,a*.9))-.5)*.22)-.5);
  float vein=smoothstep(.11,.015,band+(fbm(p*14.)-.5)*.13);
  float thin=smoothstep(.035,.0,abs(fract(u*1.45+(fbm(p*2.6+8.)-.5)*.5)-.5))*smoothstep(.4,.65,fbm(p*3.+2.));
  mc=mix(mc,pow(c2,vec3(2.2))*(1.+(fbm(p*30.)-.5)*.7),max(vein,thin*.7));
  col=mc*(1.+v*.3);gl=max(gl,vein*.55);
 }
 if(t>.5&&t<1.5){ /* benátský štuk : leštěné vápno, měkké průsvitné vrstvy po hladítku, mramorová hloubka, lesk */
  vec2 wp=p+(vec2(fbm(p*2.3),fbm(p*2.3+11.))-.5)*.28;float acc=0.;
  for(int i=0;i<3;i++){float fi=float(i);vec2 q=rot(.5+fi*1.25)*wp*vec2(2.6+fi*.9,4.2+fi*1.3)+fi*5.7+uSeed;
   q+=(vec2(noise(q*.9),noise(q*.9+4.))-.5)*.8;vec2 c=floor(q),f=fract(q);
   float e=smoothstep(0.,.22,f.x)*smoothstep(1.,.55,f.x)*smoothstep(0.,.12,f.y)*smoothstep(1.,.35,f.y);acc+=(hash(c+fi*2.7)-.45)*e;}
  float cl=fbm(wp*1.25+uSeed)-.5,fine=fbm(wp*7.)-.5;
  col=b*(1.+cl*.5+acc*.34+fine*.13);col=mix(col,min(b*1.22+.045,vec3(1.)),smoothstep(.18,.55,acc)*.45);
  h=acc*.014;gl=clamp(.62+acc*.5+cl*.4,0.,1.);}
 if(t>5.5&&t<6.5){ /* limewash naživo: bez jasných tahů, jen měkké šmouhy a mraky vápna */
  vec2 wp=p+(vec2(fbm(p*1.9),fbm(p*1.9+23.))-.5)*.55;
  float cl=fbm(wp*1.05+uSeed)-.5,a=fbm(rot(.75)*wp*vec2(1.3,4.2)+3.)-.5,c=fbm(rot(-.65)*wp*vec2(1.5,5.)+17.)-.5,md=fbm(wp*5.5)-.5;
  float w=cl*1.25+mix(a,c,smoothstep(.35,.65,fbm(p*1.4+9.)))*.95+md*.28;
  col=mix(b*vec3(.76,.745,.715),min(b*vec3(1.19,1.175,1.14)+.03,vec3(1.)),smoothstep(-.52,.52,w));
  col*=1.+(noise(p*260.)-.5)*.05*uFine+(noise(rot(.75)*p*vec2(14.,70.))-.5)*.04;h=w*.035;gl=0.;}
 if(t>1.5&&t<2.5&&uProv>.5){ /* marmorino: kartáč nebo struktura */
  if(uProv<2.5){vec2 pp=uProv>1.5?p.yx:p;vec2 q=pp;q.y+=(fbm(pp*vec2(.5,1.6))-.5)*.1;
   float lf=mix(70.,200.,uFine),g=noise(vec2(pp.x*1.7+fbm(pp*vec2(.6,2.))*2.,q.y*lf+fbm(pp*vec2(.4,9.))*3.));
   float d=smoothstep(.52,.82,g)*(.55+.45*noise(vec2(pp.x*2.2,q.y*7.))),l=smoothstep(.42,.2,g);
   col*=1.-d*.3+l*.14+(fbm(vec2(q.x*.8,q.y*11.))-.5)*.24;h+=l*.14-d*.4;gl*=.7;}
  else{float v=texture2D(uSample,p/1.1+uSeed).r-.5,f=texture2D(uSample,p/1.1+uSeed,3.).r-.5;col*=1.+v*.8+f*.45;h+=v*1.1;gl=.1;}}
 if(t>6.5&&t<7.5){ /* Encanto na stěně: drobné překrývající se tahy kartáčem do všech stran, měkké zlatohnědé skvrny v sytém podkladu, perleťový kov, žádné černé žíly */
  vec2 wp=p+(vec2(fbm(p*5.),fbm(p*5.+14.))-.5)*.08;
  vec3 met=gDir>.5&&gDir<1.5?pow(vec3(.86,.87,.91),vec3(2.2)):pow(vec3(.86,.68,.43),vec3(2.2));
  float d1=kriz(wp,7.5,3.+uSeed),d2=kriz(wp+.07,12.,41.),big=fbm(p*1.05+uSeed)-.5,mid=fbm(wp*4.8+7.)-.5,sp=fbm(wp*15.)-.5;
  float w=big*.85+mid*1.15+d1*.42+d2*.28+sp*.55;
  float au=smoothstep(-.3,.55,w);
  vec3 dk=b*vec3(.92,.86,.96),mdc=b*1.12;
  col=mix(dk,mdc,smoothstep(-.45,.0,w));col=mix(col,mix(min(b*1.45+.04,vec3(1.)),met,.72),au*.92);
  col*=1.+(noise(rot(.8)*wp*vec2(30.,190.))-.5)*.12*uFine+(noise(p*400.)-.5)*.09*uFine+sp*.1;
  h=(d1*.5+mid)*.045;gl=clamp(.2+au*.62,0.,1.);}
 if(t>8.5&&t<9.5){ /* Veldecor: polotransparentní lazura, jemné mráčky po houbě nebo rukavici, matný povrch */
  vec2 wp=p+(vec2(fbm(p*4.),fbm(p*4.+21.))-.5)*.3;
  float cl=fbm(wp*1.4+uSeed)-.5,md=fbm(wp*5.2+9.)-.5,fn=fbm(wp*13.+3.)-.5,sw=fbm(rot(.7)*wp*vec2(3.,7.)+31.)-.5;
  float w=cl*.7+md*1.05+sw*.55+fn*.45;
  col=mix(b*vec3(.84,.80,.74),min(b*vec3(1.14,1.14,1.13)+.035,vec3(1.)),smoothstep(-.4,.42,w));
  col*=1.+(noise(p*300.)-.5)*.06*uFine;h=fn*.02;gl=.04;}
 if(t>9.5&&t<10.5){ /* MagicTouch: nepravidelné terče hladítkem 5–15 cm, světlejší setřené okraje, sametový kov / perleť / zlato / mat */
  float ty=gDir,tone=0.,rim=0.;
  vec2 wp=p+(vec2(noise(p*9.),noise(p*9.+7.))-.5)*.035;
  for(int k=0;k<3;k++){float fk=float(k),sc=9.5+fk*2.3;vec2 g=floor(wp*sc+fk*13.1);
   for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 c=g+vec2(float(i),float(j));
    vec2 cp=(c-fk*13.1+vec2(hash(c+fk),hash(c+fk+4.7)))/sc;
    vec2 q=rot(hash(c+2.9)*6.28)*(wp-cp)*sc*vec2(.9,1.5);
    float d=length(q)+(noise(q*3.5+c)-.5)*.45,m=smoothstep(1.,.82,d)*step(.3,hash(c+fk*5.3));
    float sh=(hash(c+8.8+fk)-.5)+q.x*.35;
    tone=mix(tone,sh,m*.85);rim=mix(rim,smoothstep(.55,.9,d)*smoothstep(-.2,.7,q.y),m*.9);}}
  float cl=fbm(p*.9+uSeed)-.5,gr=noise(p*430.)-.5;
  float amp=ty>1.5&&ty<2.5?.38:ty>2.5?.3:.62;
  col=b*(1.+tone*amp+cl*.34+gr*(ty>1.5&&ty<2.5?.08:.17)*mix(.4,1.,uFine));
  vec3 hi=ty>.5&&ty<1.5?pow(vec3(.97,.82,.48),vec3(2.2)):min(b*1.5+.08,vec3(1.));
  col=mix(col,hi,rim*(ty>1.5&&ty<2.5?.18:.5));
  h=tone*.025+rim*.045+gr*.012;gl=ty>1.5&&ty<2.5?.08:clamp(.3+tone*.55+rim*.4,0.,1.);}
 if(t>10.5){ /* Arteviva: bezespárá pryskyřičná stěrka, téměř jednolitá, slabé obloukové mraky a tmavší tahy po nerezovém hladítku, saténový mat */
  vec2 wp=p+(vec2(fbm(p*1.6),fbm(p*1.6+31.))-.5)*.5;
  float cl=fbm(wp*1.15+uSeed)-.5,md=fbm(wp*3.6+5.)-.5,st=strokes(wp,2.4,2.2)-.5,st2=strokes(wp+7.,4.8,2.8)-.5,gr=noise(p*330.)-.5;
  float dk=smoothstep(.1,.3,st2+md*.4);
  col=b*(1.+cl*.17+md*.09+st*.15-dk*.07+gr*.05*uFine);h=st*.025+gr*.008;gl=.2+.15*smoothstep(-.2,.25,st);}
 /* úpravy podle fotek vzorků ze vzorků (4. 12.) */
 if(t>.5&&t<1.5){ /* štuk: klidná leštěná plocha, hranaté překryté plošky po hladítku, téměř bez reliéfu */
  vec2 wp=p+(vec2(fbm(p*3.),fbm(p*3.+11.))-.5)*.16;float acc=0.;
  for(int i=0;i<3;i++){float fi=float(i);vec2 q=rot(.45+fi*1.1)*wp*vec2(3.1+fi*1.1,4.6+fi*1.4)+fi*5.7+uSeed;
   q+=(vec2(noise(q*.8),noise(q*.8+4.))-.5)*.7;vec2 c=floor(q),f=fract(q);
   float e=smoothstep(0.,.04,f.x)*smoothstep(1.,.45,f.x)*smoothstep(0.,.04,f.y)*smoothstep(1.,.6,f.y);
   float br=noise(vec2(q.x*2.,q.y*22.)+c)-.5;acc+=(hash(c+fi*2.7)-.5)*e*(1.+br*.7);}
  float cl=fbm(wp*1.2+uSeed)-.5;
  col=b*(1.+cl*.34+acc*.27+(fbm(wp*8.)-.5)*.07);col=mix(col,min(b*1.18+.035,vec3(1.)),smoothstep(.22,.6,acc)*.35);
  h=acc*.006;gl=clamp(.6+acc*.7+cl*.3,0.,1.);}
 if(t>1.5&&t<2.5&&gDir<.5&&uProv<.5){ /* Marmorino Naturale: téměř jednolitá matná plocha, slabé mráčky a jemné zrno */
  float cl=fbm(p*1.1+uSeed*5.)-.5,md=fbm(p*3.8+7.)-.5,st=strokes(p+3.,2.6,3.)-.5,gr=noise(p*330.)-.5;
  float pit=smoothstep(.76,.86,noise(p*95.))*smoothstep(.55,.72,fbm(p*2.7+2.));
  col=b*(1.+cl*.13+md*.07+st*.07+gr*.075*uFine)*(1.-pit*.14*uFine);h=gr*.015-pit*.08;gl=.12+.08*smoothstep(-.2,.25,st);}
 if(t>2.5&&t<3.5&&gDir>1.5&&gDir<2.5){ /* Travertino Romano: přerušované vodorovné pásy dírek a drobků na hladkém podkladu */
  vec2 q=p;q.y+=(fbm(p*vec2(1.1,2.2))-.5)*.16+(noise(p*14.)-.5)*.012;
  float band=smoothstep(.48,.66,fbm(vec2(q.x*1.15,q.y*7.5)+uSeed*3.));
  float n1=noise(vec2(q.x*48.,q.y*105.))*.65+noise(q*165.+9.)*.35;
  float pit=smoothstep(.57,.7,n1)*band,crumb=smoothstep(.43,.3,n1)*band;
  float solo=smoothstep(.77,.86,noise(vec2(q.x*40.,q.y*90.)+21.))*(1.-band);
  float cl=fbm(p*1.2+uSeed)-.5,gr=noise(p*300.)-.5;
  col=b*(1.+cl*.2+(fbm(vec2(q.x*.8,q.y*6.)+4.)-.5)*.14+gr*.075*uFine)*(1.-pit*.4-solo*.22);
  col=mix(col,min(b*1.15+.03,vec3(1.)),crumb*.6);h=crumb*.2-pit*.42-solo*.2+gr*.015;gl=.07;}
 if(t>9.5&&t<10.5){ /* MagicTouch podle knihy odstínů: měkké nepravidelné plochy s tenkými světlými zlomy */
  float ty=gDir,mat=ty>1.5&&ty<2.5?1.:0.;
  vec2 wp=p+(vec2(fbm(p*6.),fbm(p*6.+17.))-.5)*.16;
  float pa=fbm(wp*6.2+uSeed)-.5,pb=fbm(rot(1.1)*wp*8.5+5.)-.5,cl=fbm(p*1.1+3.)-.5,gr=noise(p*390.)-.5;
  float cr=smoothstep(.028,0.,abs(fbm(wp*5.+11.)-.5))*smoothstep(.4,.65,fbm(p*4.+2.));
  float cr2=smoothstep(.022,0.,abs(fbm(rot(.8)*wp*8.+29.)-.5))*smoothstep(.45,.68,fbm(p*5.+8.));
  float brk=smoothstep(.42,.68,noise(wp*38.+3.)),speck=smoothstep(.66,.85,noise(rot(.5)*wp*vec2(60.,190.)))*smoothstep(.45,.65,fbm(wp*9.+41.));
  float ridge=clamp(max(cr,cr2*.75)*brk*.8+speck*.55,0.,1.),tone=pa+pb*.7+smoothstep(-.02,.02,pa-pb)*.14-.07;
  col=b*(1.+tone*mix(.9,.48,mat)+cl*.22+gr*mix(.2,.07,mat)*mix(.4,1.,uFine));
  vec3 hi=ty>.5&&ty<1.5?pow(vec3(.97,.82,.48),vec3(2.2)):min(b*1.6+.1,vec3(1.));
  col=mix(col,hi,ridge*mix(.7,.22,mat));h=ridge*.04+tone*.015+gr*.01;gl=mat>.5?.08:clamp(.3+tone*.9+ridge*.5,0.,1.);}
 if(t>6.5&&t<7.5&&gDir<1.5){ /* Encanto podle Honzovy fotky: třpytivý pískovaný kov, světlý podklad s trhanými tmavšími skvrnami a jemnými svislými tahy */
  vec2 wp=p+(vec2(fbm(p*5.5),fbm(p*5.5+19.))-.5)*.22+(vec2(noise(p*38.),noise(p*38.+5.))-.5)*.022;
  float big=fbm(wp*1.55+uSeed),mid=fbm(wp*5.3+8.),fine=fbm(wp*17.+2.);
  float field=big*.62+mid*.38+(fine-.5)*.2;
  float grn=noise(p*120.)-.5;
  float patch=smoothstep(.515,.605,field+grn*.075+(noise(p*48.)-.5)*.05);
  float edge=smoothstep(.028,0.,abs(fbm(wp*3.6+27.)-.5+(fine-.5)*.07))*smoothstep(.45,.66,fbm(p*1.9+13.));
  float vz=noise(vec2(wp.x*85.,wp.y*7.))-.5,vm=smoothstep(.46,.7,fbm(p*2.4+33.));
  float drag=smoothstep(.08,.34,vz)*vm;
  float dk=clamp(patch+edge*.75+drag*.45,0.,1.);
  float gr=noise(p*340.)-.5,gr2=hash(floor(p*230.))-.5;
  float cl=fbm(p*.8+uSeed*4.)-.5;
  col=b*(1.25+cl*.28+(mid-.5)*.12);col=mix(col,b*.62,dk*.8);
  col*=1.+(gr*.24+gr2*.16)*mix(.3,1.,uFine);
  vec2 gc=p*260.;float gli=step(.965,hash(floor(gc)+7.))*smoothstep(.5,.15,length(fract(gc)-.5))*uFine;
  col+=gli*(1.-dk*.5)*(b*.55+.04);
  if(gDir>.5)col=mix(col,vec3(dot(col,vec3(.3,.55,.15))),.25);
  h=gr*.022-dk*.02;gl=clamp(.5-dk*.32+gli*.45,0.,1.);}
 if(t>6.5&&t<7.5&&gDir>1.5){ /* ORO 12 podle fotky realizace: fialový podklad a husté drobné zlatohnědé tahy kartáčem do všech stran */
  vec2 wp=p+(vec2(fbm(p*6.),fbm(p*6.+14.))-.5)*.09;
  float d1=kriz(wp,8.5,3.+uSeed),d2=kriz(wp+.07,13.,41.),d3=kriz(wp+.19,18.,87.);
  float big=fbm(p*1.25+uSeed)-.5,mid=fbm(wp*6.+7.)-.5,sp=fbm(wp*19.)-.5;
  float w=big*.75+mid*.95+d1*.32+d2*.26+d3*.18+sp*.6;
  float au=smoothstep(-.45,.6,w);
  vec3 fial=b*vec3(1.17,1.07,1.02),gold=pow(vec3(.74,.58,.42),vec3(2.2));
  col=mix(fial,gold,au*.82);col=mix(col,min(gold*1.3+.03,vec3(1.)),smoothstep(.35,.8,w)*.4);
  col*=1.+(noise(rot(.8)*wp*vec2(60.,150.))-.5)*.07*uFine+(noise(p*400.)-.5)*.12*uFine+sp*.1;
  h=(d1*.4+mid)*.04;gl=clamp(.15+au*.6,0.,1.);}
 if(t>1.5&&t<3.5&&uFin.x>.5){ /* travertino a marmorino s metalickou povrchovou úpravou */
  vec3 mt=pow(uMet,vec3(2.2));float mk=0.;
  if(uFin.x<1.5){ /* patina: kov usazený v pórech a prohlubních, mraky */
   float c=fbm(p*1.6+uSeed*2.),m=fbm(p*6.5+c*2.);mk=clamp(smoothstep(.42,.72,c*.65+m*.45)+smoothstep(.02,.16,-h),0.,1.);
   col*=1.+(c-.5)*.35;}
  else if(uFin.x<2.5){ /* Impérium: ploché překrývající se tahy hladítka */
   float acc=0.;for(int i=0;i<3;i++){float fi=float(i);vec2 q=rot(.4+fi*1.15)*p*(2.1+fi*.55)+fi*7.3+uSeed;q+=(noise(q*.8)-.5)*.55;
    vec2 c=floor(q),f=fract(q);acc+=(hash(c+fi*3.1)-.5)*mix(.45,1.,smoothstep(0.,.05,f.x)*smoothstep(0.,.4,f.y));}
   mk=clamp(.55+acc*.9,0.,1.);h+=acc*.012;}
  else{ /* Ottocento: utržené světlé skvrny po hladítku */
   vec2 w=p+(vec2(fbm(p*4.),fbm(p*4.+13.))-.5)*.35;float a=fbm(w*2.1+uSeed),bb=fbm(rot(.9)*w*vec2(3.2,5.5)+7.);
   mk=clamp(smoothstep(.5,.62,a*.6+bb*.4)+.12,0.,1.);}
  float sweep=pow(max(0.,sin((p.x*.9+p.y*.55)*1.7-uTime*.9+fbm(p*1.4)*2.2)),6.);
  float refl=clamp(smoothstep(.34,.68,fbm(p*vec2(.9,1.3)+3.+vec2(uTime*.05,0.)))+sweep*.55,0.,1.2),grain=noise(p*420.)-.5;
  float glint=step(.975,hash(floor(p*120.)))*pow(max(0.,sin(uTime*2.3+hash(floor(p*120.)+3.)*6.28)),8.)*uFine;
  col=(col-b)*1.18+b;col=max(col,vec3(0.));
  float lm=dot(mt,vec3(.3,.55,.15));vec3 sat=max(vec3(0.),lm+(mt-lm)*1.25);
  vec3 metal=sat*(.38+refl*1.65+grain*.4*uFine)+pow(refl,4.)*.24*uFin.y+glint*(sat+.25);
  col=mix(col,metal,mk*uFin.y);gl=clamp(mix(gl,.35+mk*.65,uFin.y)+uFin.z,0.,1.);
  col=mix(col,col*1.12+.015,uFin.z*smoothstep(.45,.75,strokes(p+9.,2.4,2.5)));}
 return col;}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
vec3 srgb(vec3 c){return pow(clamp(c,0.,1.),vec3(1./2.2));}
vec3 shoulder(vec3 x){return mix(x,.82+(x-.82)/(1.+(x-.82)*4.),step(.82,x));}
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
 float g1,h1,g0,h0,gx,hx,gy,hy;
 vec3 cur=lin(uCol),prv=lin(uColP);
 vec3 c1=surf(p,uTech,cur,g1,h1);
 vec3 n=vec3(0.,0.,1.);
 if(uMode>.5){ /* reliéf v detailu přes posunuté vzorky */
  float e=.0015;
  surf(p+vec2(e,0.),uTech,cur,gx,hx);surf(p+vec2(0.,e),uTech,cur,gy,hy);
  n=normalize(vec3((h1-hx)*9.,(h1-hy)*9.,1.));
 }else{ /* v místnosti reliéf z derivací obrazovky: bez dalších výpočtů povrchu */
  n=normalize(vec3(-dFdx(h1)*.5,-dFdy(h1)*.5,1.));
 }
 vec3 L=normalize(vec3(-.55,.35,.75));
 float rel=clamp(dot(n,L)/L.z,.62,1.3);
 vec3 col=c1*rel;float gl=g1;
 if(uReveal<.999){
  vec3 c0=surf(p,uTechP,prv,g0,h0);
  float front=wuv.x+(noise(wuv*vec2(3.,11.)+uSeed)-.5)*.14+sin(wuv.y*34.)*.012;
  float r=uReveal*1.3-.12;
  float cov=smoothstep(r,r-.035,front);
  float wet=smoothstep(r-.16,r-.01,front)*cov;
  col=mix(c0,col,cov)*(1.-wet*.22);gl=mix(g0,g1,cov);
 }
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
