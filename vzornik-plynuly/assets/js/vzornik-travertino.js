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
vec3 surf(vec2 p,float t,vec3 b,out float gl,out float h){
 gDir=uDir;if(uDir>3.5&&t>2.5&&t<3.5){gDir=2.;p*=2.4;} /* jemnější travertino */

 vec3 col;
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
  float gL=(1.-smoothstep(.22,.42,gN))*.5;
  pore*=mix(mix(1.9,1.,br),.12,sm);gD*=br;gL*=br;
  col*=1.-pore*mix(.12,.22,uFine);col*=1.-gD*.34+gL*.16;
  h=(lay-.5)*mix(.2,.04,sm)-pore*mix(.24,.1,br)-gD*.45+gL*.25;gl=mix(.1,.35,sm);
  if(gDir>3.5){ /* hodně strukturované: struktura z fotky skutečného vzorku firmy */
   float v=texture2D(uSample,p/1.25+uSeed).r-.5;
   float f=texture2D(uSample,p/1.25+uSeed,3.).r-.5;col=b*(1.+v*1.15+f*.7);h=v*1.3;gl=.07;}
 if(gDir>1.5&&gDir<2.5){float v=foto(uPh2,p/.9),k=.85,soft=fbm(p*1.3+uSeed)-.5;col=mix(col,b*(1.+soft*.35),.7)*(1.+v*k);h=v*k*.8;}
 if(t>2.5&&t<3.5&&gDir>1.5&&gDir<2.5){ /* Travertino Romano: velké mraky, světlé tahy hladítkem a hluboké póry */
  vec2 q=rot(.55)*p+(fbm(p*2.2)-.5)*.35;
  float cl=smoothstep(.32,.7,fbm(p*1.35+uSeed*3.))-.5,sm=smoothstep(.5,.72,fbm(vec2(q.x*1.3,q.y*4.6)+8.));
  float po=smoothstep(.66,.8,noise(vec2(q.x*26.,q.y*75.)))*smoothstep(.42,.62,fbm(q*vec2(2.,7.)+3.));
  col*=1.+cl*.55;col=mix(col,min(b*1.28+.06,vec3(1.)),sm*.55);col*=1.-po*.42*(1.-sm*.5);
  h=h*1.25*(1.-sm*.75)-po*.35+sm*.12;gl=.1+sm*.5;}
 if(t>2.5&&t<3.5&&gDir>1.5&&gDir<2.5){ /* Travertino Romano: přerušované vodorovné pásy dírek a drobků na hladkém podkladu */
  vec2 q=p;q.y+=(fbm(p*vec2(1.1,2.2))-.5)*.16+(noise(p*14.)-.5)*.012;
  float band=smoothstep(.48,.66,fbm(vec2(q.x*1.15,q.y*7.5)+uSeed*3.));
  float n1=noise(vec2(q.x*48.,q.y*105.))*.65+noise(q*165.+9.)*.35;
  float pit=smoothstep(.57,.7,n1)*band,crumb=(1.-smoothstep(.3,.43,n1))*band;
  float solo=smoothstep(.77,.86,noise(vec2(q.x*40.,q.y*90.)+21.))*(1.-band);
  float cl=fbm(p*1.2+uSeed)-.5,gr=noise(p*300.)-.5;
  col=b*(1.+cl*.2+(fbm(vec2(q.x*.8,q.y*6.)+4.)-.5)*.14+gr*.075*uFine)*(1.-pit*.4-solo*.22);
  col=mix(col,min(b*1.15+.03,vec3(1.)),crumb*.6);h=crumb*.2-pit*.42-solo*.2+gr*.015;gl=.07;}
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
