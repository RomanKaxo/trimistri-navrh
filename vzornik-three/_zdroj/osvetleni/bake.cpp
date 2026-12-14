// Baked visibility in world coordinates, metres. g++ -O3 -fopenmp bake.cpp -lwebp -o bake
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <string>
#include <vector>
#include <webp/encode.h>
using namespace std;
struct Vec {
 float x,y,z;
 float operator[](int a)const{return a==0?x:a==1?y:z;}
 Vec operator+(Vec b)const{return {x+b.x,y+b.y,z+b.z};}
 Vec operator-(Vec b)const{return {x-b.x,y-b.y,z-b.z};}
 Vec operator*(float s)const{return {x*s,y*s,z*s};}
 float dot(Vec b)const{return x*b.x+y*b.y+z*b.z;}
 Vec cross(Vec b)const{return {y*b.z-z*b.y,z*b.x-x*b.z,x*b.y-y*b.x};}
};
struct Tri {Vec p,a,b,mid;bool lamp;};
struct Node {
 Vec lo={999,999,999},hi={-999,-999,-999};
 int first=0,last=0,left=-1,right=-1,split=0;
 void grow(Vec p){lo={min(lo.x,p.x),min(lo.y,p.y),min(lo.z,p.z)};hi={max(hi.x,p.x),max(hi.y,p.y),max(hi.z,p.z)};}
};
vector<Tri> tris;
vector<Node> nodes;
int build(int i,int j){
 int k=nodes.size();nodes.emplace_back();
 Node n; n.first=i;n.last=j;
 for(int u=i;u<j;++u){auto&t=tris[u];n.grow(t.p);n.grow(t.p+t.a);n.grow(t.p+t.b);}
 if(j-i>6){
  auto d=n.hi-n.lo;int axis=(d.x>d.y?0:1);if(d.z>d[axis])axis=2;
  int m=(i+j)/2;
  nth_element(tris.begin()+i,tris.begin()+m,tris.begin()+j,[axis](auto&a,auto&b){return a.mid[axis]<b.mid[axis];});
  n.split=axis;n.left=build(i,m);n.right=build(m,j);
 }
 nodes[k]=n;return k;
}
struct Ray {
 Vec p,d,inv; bool fromLamp;
 Ray(Vec start,Vec dir,bool l=false):p(start),d(dir),inv{1.f/dir.x,1.f/dir.y,1.f/dir.z},fromLamp(l){}
 bool hits(int k)const {
  const auto&n=nodes[k];
  float a=0,b=1;
  for(int j=0;j<3;j++){
   float near=(n.lo[j]-p[j])*inv[j],far=(n.hi[j]-p[j])*inv[j];
   a=max(a,min(near,far));b=min(b,max(near,far));
  }
  if(a>b)return false;
  if(n.left!=-1){
   bool reverse=d[n.split]<0;
   return hits(reverse?n.right:n.left)||hits(reverse?n.left:n.right);
  }
  for(int i=n.first;i<n.last;i++){
   const auto&t=tris[i];if(fromLamp&&t.lamp)continue;
   Vec h=d.cross(t.b);float det=t.a.dot(h);
   if(abs(det)<1.e-10f)continue;
   Vec s=p-t.p;float u=s.dot(h)/det;if(u<0||u>1)continue;
   Vec q=s.cross(t.a);float v=d.dot(q)/det;
   if(v<0||u+v>1)continue;
   float x=t.b.dot(q)/det;if(x>.0001f&&x<1)return true;
  }
  return false;
 }
};
constexpr int W=576,F=432,A=440,B=296,C=744,D=200,H=C+D;
float fract(float f){return f-floor(f);}
float noise(unsigned& seed){seed=1664525u*seed+1013904223u;return (seed>>8)*(1.f/16777216.f);}
constexpr float tau=6.28318530718f;
int main(int argc,char**argv){
 if(argc!=3)return 1;
 ifstream in(argv[1],ios::binary);
 Vec lamp;float rug[4];in.read((char*)&lamp,sizeof(Vec));in.read((char*)rug,sizeof(rug));
 string room=argv[1];
 float radius=room.find("kuchyn")!=string::npos?.32f:room.find("krb")!=string::npos?.26f:room.find("loznice")!=string::npos?.125f:.18f;
 struct {float shade;Vec a,b,c;} raw;
 while(in.read((char*)&raw,sizeof(raw)))tris.push_back({raw.a,raw.b-raw.a,raw.c-raw.a,(raw.a+raw.b+raw.c)*(1.f/3),raw.shade>0});
 if(tris.empty())return 2;
 build(0,tris.size());
 vector<Vec> field(W*H),soft(W*H);
 #pragma omp parallel for schedule(dynamic,4)
 for(int y=0;y<H;y++)for(int x=0;x<W;x++){
  const int ix=y*W+x;
  float X=5.4f*((x+.5f)/W-.5f);
  Vec p,n,t,b;
  if(y<A){
   float z=4.05f*(min(F-1,y)+.5f)/F;
   float h=abs(X-rug[0])<rug[2]*.5f&&abs(z-rug[1])<rug[3]*.5f?.02f:0;
   p={X,h+.002f,z};n={0,1,0};t={1,0,0};b={0,0,1};
  }else if(y<C){
   p={X,2.75f*(min(B-1,y-A)+.5f)/B,.002f};n={0,0,1};t={1,0,0};b={0,1,0};
  }else{
   bool l=x<W/2;
   p={l?-2.698f:2.698f,2.75f*(y-C+.5f)/D,4.05f*(x%(W/2)+.5f)/(W/2)};
   n={l?1.f:-1.f,0,0};t={0,0,1};b={0,1,0};
  }
  unsigned seed=(ix*2053183u)^95302543u;
  float ambient=0,sky=0,weight=0,direct=0;
  float ph=noise(seed),a=noise(seed),q=noise(seed);
  const int N=40;
  for(int i=0;i<N;i++){
    // Cosine-weighted hemisphere, exponentially decreasing contribution with distance.
    float u=(i+noise(seed))/N,theta=tau*fract(ph+i*.618033989f);
    Vec dir=n*sqrt(1-u)+t*(sqrt(u)*cos(theta))+b*(sqrt(u)*sin(theta));
    float reach=.026f-.64f*log(.002f+fract(q+i*.41421356f));
    ambient+=!Ray(p,dir*reach).hits(0);
    // Stratified sampling of the left window, including cosine and distance.
    Vec window={-2.70f,.58f+1.74f*fract(a+i*.618033989f),.53f+1.74f*u};
    Vec dw=window-p;
    float dd=dw.dot(dw);
    float w=max(0.f,dw.dot(n))/max(.001f,dd*dd);
    weight+=w;
    if(w>0&&!Ray(p,dw).hits(0))sky+=w;
    // The full area of the lamp contributes to a soft penumbra.
    float angle=tau*fract(a+i*.75487766f),rad=sqrt(1-pow(2*u-1,2.f));
    Vec dl=lamp+Vec{rad*cos(angle),2*u-1,rad*sin(angle)}*radius-p;
    direct+=!Ray(p,dl,true).hits(0);
  }
  field[ix]={ambient/N,weight>0?sky/weight:1,direct/N};
 }
 // Smooth sample noise without smearing high-contrast contacts under feet.
 for(int pass=0;pass<2;pass++){
  #pragma omp parallel for
  for(int y=0;y<H;y++)for(int x=0;x<W;x++){
   Vec sum={};float weight=0;
   for(int k=-3;k<=3;k++){
     int i=pass?x:clamp(x+k,0,W-1),j=pass?clamp(y+k,0,H-1):y;
     if((y<A)!=(j<A)||(y<C)!=(j<C)||(y>=C&&i/(W/2)!=x/(W/2)))continue;
     float v=exp(-.235f*k*k);sum=sum+field[j*W+i]*v;weight+=v;
   }
   soft[y*W+x]=sum*(1.f/weight);
  }
  field.swap(soft);
 }
 vector<uint8_t> rgb(W*H*3);
 for(int i=0;i<W*H;i++)for(int c=0;c<3;c++)rgb[3*i+c]=round(clamp(field[i][c],0.f,1.f)*255);
 uint8_t*out=nullptr;
 auto len=WebPEncodeRGB(rgb.data(),W,H,3*W,94,&out);
 if(!len)return 3;
 ofstream f(argv[2],ios::binary);f.write((char*)out,len);WebPFree(out);
 printf("%s %zu bytes\n",argv[2],len);
}
