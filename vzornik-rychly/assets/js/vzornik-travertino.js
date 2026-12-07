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
uniform vec2 uOrg,uSpan;
vec3 surf(vec2 p,float t,vec3 b,out float gl,out float h){
 vec3 tx=texture2D(uSample,(p-uOrg)/uSpan).rgb;
 vec3 col=max(b*(tx.r*2.5)+tx.g*.5,vec3(0.));h=tx.b*2.-1.;
 gl=uDir<1.5?.1:(uDir>2.5&&uDir<3.5?.35:.07);
 if(uDir>3.5)p*=2.4;
 if(uFin.x>.5){ /* travertino a marmorino s metalickou povrchovou úpravou */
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
