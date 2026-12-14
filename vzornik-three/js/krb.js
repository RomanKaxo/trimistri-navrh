import * as THREE from 'three';
import { mergeGeometries } from '../vendor/three/utils/BufferGeometryUtils.js';

// Static material maps, generated once per visit. There is no animation loop.
function surfaces() {
  let seed = 7521;
  const rand = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
  const grid = Float32Array.from({ length: 65536 }, rand);
  const at = (i,j) => grid[(i&255) + ((j&255)<<8)];
  function noise(x,y) {
    const i = Math.floor(x), j = Math.floor(y);
    let u=x-i,v=y-j;
    u*=u*(3-2*u); v*=v*(3-2*v);
    return (at(i,j)*(1-u)+at(i+1,j)*u)*(1-v)+(at(i,j+1)*(1-u)+at(i+1,j+1)*u)*v;
  }
  const clamp = x => Math.max(0, Math.min(1,x));
  function map(w,h,paint) {
    const pixels=new Uint8ClampedArray(w*h*4);
    for(let i=0;i<w*h;i++) pixels.set(paint((i%w+.5)/w, (Math.floor(i/w)+.5)/h),4*i);
    const tex = new THREE.DataTexture(new Uint8Array(pixels.buffer),w,h);
    tex.colorSpace=THREE.SRGBColorSpace;
    tex.generateMipmaps=true;
    tex.minFilter=THREE.LinearMipmapLinearFilter; tex.magFilter=THREE.LinearFilter;
    tex.needsUpdate=true;
    return tex;
  }

  const brick=map(256,256,(u,v)=>{
    const x=u*5+.5*(Math.floor(v*9)%2),y=v*9;
    const c=(x%1<.018 || y%1<.044) ? 31 : 69+15*at(Math.floor(x),Math.floor(y))+14*rand();
    const a=c*(1-.65*v);
    return [a,a*.63,a*.44,255];
  });
  const char=map(256,64,(u,v)=>{
    const n=noise(u*9,v*7)+.42*noise(u*34,v*15)+.15*noise(u*81,v*36);
    const ember=clamp(1-17*Math.abs(n-.73))*clamp(1.3-1.6*noise(u*12,v*4));
    const a=15+32*n+14*rand();
    return [a+ember*285,a*.69+ember*100,a*.55,255];
  });
  // Rising plumes with a broad orange envelope and intertwined hot cores.
  const flames=map(384,256,(u,h)=>{
    const x=2*u-1;
    const sway=.24*(noise(5*u,5*h)-.5)+.105*(noise(16*u,9*h)-.5);
    const w=x+sway*(.24+h*1.5);
    const f=noise(12*w,1.8*h)+.54*noise(28*w,4*h)+.21*noise(51*w,14*h)+.1*noise(114*w,28*h);
    const falloff=clamp(1-Math.pow(Math.abs(x)*1.12,2));
    const heat=clamp((1.1 + (f-.95)*1.18)*falloff - 1.37*h);
    const glow=Math.exp(-4.3*x*x-4.8*h*h)*.48;
    const a=(glow+clamp(heat*4.8))*clamp(12*(1-h))*clamp(16*h)*clamp(9*(1-Math.abs(x)));
    return [255,38+238*Math.sqrt(heat),8+158*heat*heat,255*a];
  });
  const bed=map(256,128,(u,v)=>{
    const n=noise(u*27,v*16)+.34*noise(u*61,v*33)+.17*rand();
    const heat=clamp(1.4-5*Math.abs(n-.69))*Math.sin(v*Math.PI)*Math.sin(u*Math.PI);
    return [26+350*heat,10+155*heat*heat,6+31*heat,255];
  });
  // Soft heat reflected on the lining and a faint window reflection in the glass.
  const glow=map(128,96,(u,v)=>{
    const falloff=Math.exp(-8*(u-.5)**2-4*(v-.24)**2);
    return [255,96,12,190*falloff];
  });
  const reflection=map(128,64,(u,v)=>{
    const x=u-.065*v;
    const light=clamp((x-.06)*70)*clamp((.36-x)*70)*clamp((v-.26-.3*x)*50);
    const a=light*(Math.abs(x-.21)<.008 ? .12 : 1);
    return [185,208,221,255*a];
  });
  return {brick,char,flames,bed,glow,reflection};
}

export default function fireplace(plaster = new THREE.MeshPhysicalMaterial(), {W=5.4,H=2.75}={}) {
  const group = new THREE.Group();
  group.name = 'Rohový krb';
  group.position.x=.04;
  const maps=surfaces();
  const surface=(color,roughness=.75,metalness=0,extra={})=>
    new THREE.MeshStandardMaterial({color,roughness,metalness,...extra});
  const iron=surface(0x19191b,.43,.54);
  const lip=surface(0x494848,.36,.72);
  const dark=surface(0x080809,.94);
  const brick=surface(0x887567,.98,0,{map:maps.brick});
  const logMat=surface(0x694331,.95,0,{map:maps.char,emissiveMap:maps.char,emissive:0xff7730});
  const coal=new THREE.MeshBasicMaterial({map:maps.bed,toneMapped:false});
  function add(geo,material,x,y,z) {
    const o=new THREE.Mesh(geo,material);
    o.position.set(x,y,z);
    o.castShadow=o.receiveShadow=true;
    group.add(o);
    return o;
  }
  const box=(m,w,h,d,x,y,z)=>add(new THREE.BoxGeometry(w,h,d),m,x,y,z);

  // Unwrap the front and returns at the same physical scale as the back wall.
  // Leave the opening clear on both faces, including the glass-to-glass joint.
  const blocks=[];
  function masonry(left,right,bottom,top,back,front) {
    const g=new THREE.BoxGeometry(right-left,top-bottom,front-back);
    g.translate((right+left)/2,(top+bottom)/2,(back+front)/2);
    const {position:p,normal:n,uv}=g.attributes;
    for(let i=0;i<p.count;i++){
      const u=p.getX(i)+n.getX(i)*(.66-p.getZ(i));
      uv.setXY(i,.5+u/W,(p.getY(i)+n.getY(i)*(.66-p.getZ(i)))/H);
    }
    blocks.push(g);
  }
  masonry(-.55,.55,.035,.39,.002,.66);
  masonry(-.55,-.23,.39,.94,.002,.66);
  masonry(-.23,.55,.39,.94,.002,.18);
  masonry(-.55,.55,.94,H,.002,.66);
  add(mergeGeometries(blocks),plaster,0,0,0);
  box(dark,1.062,.035,.637,0,.0175,.32);

  // Thin recessed-looking air slots, with a folded steel edge and dark fins.
  function vent(x,y,w,depth) {
    box(iron,w,.064,.009,x,y,.664);
    box(dark,w-.012,.051,.003,x,y,.67);
    for(const dy of [-.016,0,.016]) box(lip,w-.014,.002,.004,x,y+dy,.672);
    if(depth){
      box(iron,.009,.064,depth,.554,y,.668-depth/2);
      box(dark,.003,.051,depth-.008,.56,y,.668-depth/2);
      for(const dy of [-.016,0,.016]) box(lip,.004,.002,depth-.01,.562,y+dy,.668-depth/2);
    }
  }
  vent(.165,2.07,.77,.41);
  vent(-.22,H-.174,.46,0);
  vent(.24,.155,.435,0);

  // Firebox lining, sill, header and the two vertical jambs.
  box(brick,.76,.53,.024,.16,.665,.194);
  box(brick,.025,.53,.45,-.217,.665,.424);
  for(const y of [.412,.918]){
    box(iron,.788,.044,.487,.161,y,.427);
    box(lip,.786,.004,.009,.16,y+.016,.669);
    box(lip,.009,.004,.484,.552,y+.016,.427);
  }
  box(iron,.042,.462,.043,-.212,.665,.648);
  box(iron,.044,.462,.042,.533,.665,.201);
  box(iron,.013,.126,.024,-.211,.634,.693);
  for(const y of [.576,.692]) box(lip,.011,.01,.03,-.211,y,.679);

  box(coal,.682,.012,.367,.169,.441,.438);
  for(const [x,y,z,l,a,t] of [
    [.12,.479,.39,.51,.06,.19],[.202,.48,.54,.49,-.07,-.12],
    [.071,.557,.47,.372,.32,-.33],[.267,.553,.442,.361,-.31,.24]
  ]){
    const log=add(new THREE.CylinderGeometry(.038,.046,l,12),logMat,x,y,z);
    log.rotation.set(t,0,a+Math.PI/2,'YXZ');
  }
  const flameMat=new THREE.MeshBasicMaterial({map:maps.flames,transparent:true,
    blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
  flameMat.forceSinglePass=true;
  function pane(mat,x,y,z,w,h,angle) {
    const mesh=add(new THREE.PlaneGeometry(w,h),mat,x,y,z);
    mesh.rotation.y=angle;
    mesh.castShadow=mesh.receiveShadow=false;
    mesh.userData.noBake=true;
    mesh.renderOrder=mat.blending===THREE.AdditiveBlending ? 1 : 2;
  }
  const glowMat=new THREE.MeshBasicMaterial({map:maps.glow,transparent:true,
    blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false});
  pane(glowMat,.17,.665,.208,.74,.46,0);
  pane(flameMat,.158,.654,.332,.669,.41,0);
  pane(flameMat,.071,.626,.491,.397,.328,-.39);
  pane(flameMat,.296,.596,.471,.343,.285,1.05);

  const glass=surface(0xa6bac4,.085,.65,{transparent:true,depthWrite:false,envMapIntensity:2});
  pane(glass,.178,.665,.651,.738,.462,0);
  pane(glass,.547,.665,.4365,.429,.462,Math.PI/2);
  const glint=new THREE.MeshBasicMaterial({map:maps.reflection,transparent:true,depthWrite:false});
  pane(glint,.178,.665,.652,.738,.462,0);
  group.userData.setLight=(name,pulse=1)=>{
    flameMat.opacity=(name==='noc' ? .86 : name==='vecer' ? .94 : 1)*pulse;
    logMat.emissiveIntensity=name ? 1.12*pulse : .72;
    glass.opacity=name ? .09 : .16;
    glint.opacity=name==='noc' ? .016 : name==='vecer' ? .048 : .105;
    glowMat.opacity=name ? .84*pulse : .54;
  };
  return group;
}
