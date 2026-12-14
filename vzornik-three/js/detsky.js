import * as THREE from 'three';

// World coordinates in metres. The roof remains open to reveal the sample wall.
export default function kidsRoom(_wall,_room,hq) {
  const room = new THREE.Group();
  room.name = 'Dětský pokoj';
  const pi = Math.PI;
  const matte = (color, roughness=.85, extra={}) =>
    new THREE.MeshStandardMaterial({color, roughness, ...extra});
  // Tiny repeating fibres in linear light. Deterministic across room switches.
  function grain(wood=false) {
    const n=256, data=new Uint8Array(n*n*4);
    let seed=231;
    for(let i=0;i<n*n;i++){
      const u=i%n, v=Math.floor(i/n);
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const t=2*pi*u/n, f=v+.76*Math.sin(t)+.36*Math.sin(2*t+.2*v);
      const c=wood?220+11*Math.sin(f*2*pi/16)+7*Math.cos(f*2*pi/5.33)+21*seed/4294967296
        :205+38*seed/4294967296+10*Math.cos(2*pi*u/4)*Math.sin(2*pi*v/4);
      const j=i*4; data[j]=data[j+1]=data[j+2]=c; data[j+3]=255;
    }
    const map=new THREE.DataTexture(data,n,n);
    map.wrapS=map.wrapT=THREE.RepeatWrapping;
    map.generateMipmaps=true;
    map.minFilter=THREE.LinearMipmapLinearFilter; map.magFilter=THREE.LinearFilter;
    if(!wood)map.repeat.set(3,2);
    map.needsUpdate=true;
    return map;
  }
  const fibre=grain(), oak=matte(0xe4b57f,.62,{map:grain(true)});
  const fabric=color=>matte(color,.95,{map:fibre,bumpMap:fibre,bumpScale:.0012});
  const birch=matte(0xf2d5a5), oat=matte(0xf4e8d4), bark=matte(0x98603f), coal=matte(0x39271f);
  const sage=matte(0x719489), clay=matte(0xc27756), honey=matte(0xe6b263), teal=matte(0x38625f);
  let moss=fabric(0x8ea99a);
  const linen=fabric(0xfff6df), terracotta=fabric(0xe08c61), plush=fabric(0xbf8050);
  if(hq){
    const {surface}=hq;
    surface(oak,'oak',2,1,.73,.16);
    surface(sage,'glaze',2,2,.19,.09);
    sage.roughness=.42;
    surface(plush,'loop',4,2,1.08,.64);
    surface(linen,'linen',3,2,.76,.35);
    surface(terracotta,'weave',2,2,.82,.39);
    surface(moss,'weave',6,6,.86,.46);
  }
  const boxGeo=new THREE.BoxGeometry(), globe=new THREE.SphereGeometry(1,18,12);
  function put(geometry,material,x,y,z,parent=room) {
    const m=new THREE.Mesh(geometry,material); m.position.set(x,y,z);
    m.castShadow=m.receiveShadow=true; parent.add(m); return m;
  }
  function box(mat,x,y,z,w,h,d,parent) {
    if(hq && Math.min(w,h,d)>.018){
      // Three intervals per axis keep faces flat between radiused edges.
      const geo=new THREE.BoxGeometry(2,2,2,3,3,3);
      const {position:p,normal:n,uv}=geo.attributes;
      const r=Math.min(.006,w*.21,h*.21,d*.21);
      const core=new THREE.Vector3(w/2-r,h/2-r,d/2-r);
      const dir=new THREE.Vector3(),v=new THREE.Vector3();
      const edge=t=>Math.abs(t)>.5?Math.sign(t):0;
      for(let i=0;i<p.count;i++){
        v.fromBufferAttribute(p,i);
        dir.set(edge(v.x),edge(v.y),edge(v.z)).normalize();
        v.set(Math.sign(v.x),Math.sign(v.y),Math.sign(v.z)).multiply(core).addScaledVector(dir,r);
        p.setXYZ(i,v.x,v.y,v.z);
        if(mat===oak){
          const a=Math.abs(n.getX(i))?v.z:v.x,b=Math.abs(n.getY(i))?v.z:v.y;
          const vertical=h>w && h>d;
          uv.setXY(i,(vertical?b:a)*.64+x,(vertical?a:b)*3+y);
        }
        n.setXYZ(i,dir.x,dir.y,dir.z);
      }
      return put(geo,mat,x,y,z,parent);
    }
    const mesh=put(boxGeo,mat,x,y,z,parent);mesh.scale.set(w,h,d);return mesh;
  }
  function ball(mat,x,y,z,r,h,d,parent) {
    const mesh=put(globe,mat,x,y,z,parent);mesh.scale.set(r,h,d);return mesh;
  }
  function cylinder(mat,x,y,z,top,bottom,h,parent) {
    return put(new THREE.CylinderGeometry(top,bottom,h,24),mat,x,y,z,parent);
  }
  function cushion(mat,x,y,z,w,h,d,r,fluff=0) {
    const geom=hq && fluff>.02?new THREE.BoxGeometry(w,h,d,24,18,8):new THREE.BoxGeometry(w,h,d,12,10,8);
    const p=geom.attributes.position, v=new THREE.Vector3(), core=new THREE.Vector3();
    const half=new THREE.Vector3(w/2-r,h/2-r,d/2-r),low=half.clone().negate();
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i);core.copy(v).clamp(low,half);
      const u=v.x*2/w, t=v.y*2/h;
      v.sub(core).setLength(r).add(core);
      v.z+=Math.sign(v.z)*fluff*(1-u*u)*(1-t*t);
      if(hq && fluff>.02){
        const gather=Math.pow(Math.abs(t),4)*Math.sin(17*u+3*t)+Math.pow(Math.abs(u),5)*Math.cos(14*t-u);
        v.z+=v.z*fluff*1.6*gather;
      }
      v.y+=fluff*(.085*Math.cos(4.5*u+t)+.06*Math.sin(11*u-2*t));
      p.setXYZ(i,v.x,v.y,v.z);
    }
    geom.computeVertexNormals();
    return put(geom,mat,x,y,z);
  }

  // Low daybed, rails and solid timber house frame.
  const cx=-.77;
  for(const z of [.145,1.235]){
    box(oak,cx,.207,z,2.1,.155,.066);
    box(oak,cx,1.32,z,2.17,.064,.064);
    for(const dir of [-1,1]){
      const x=cx+dir*1.04;
      box(oak,x,.66,z,.066,1.32,.066);
      box(oak,cx+dir*.52,1.635,z,1.242,.063,.062).rotation.z=-dir*Math.atan2(.63,1.04);
      for(const y of [.205,1.32])
        cylinder(bark,x,y,z+.0335,.009,.009,.003).rotation.x=pi/2;
    }
  }
  for(const dir of [-1,1]){
    const x=cx+dir*1.04;
    for(const [y,h] of [[.207,.155],[.714,.054],[1.32,.064]])box(oak,x,y,.69,.059,h,1.03);
    for(let i=0;i<6;i++)box(birch,x,.488,.28+i*.164,.036,.414,.061);
  }
  box(oak,cx,1.955,.69,.065,.057,1.15);
  box(oak,cx,.695,.145,2.02,.049,.043);
  cushion(linen,cx,.346,.69,2.01,.186,1.026,.061);
  cushion(linen,-1.49,.602,.56,.295,.468,.772,.095,.028).rotation.z=.22;
  const first=cushion(terracotta,-1.235,.603,.87,.428,.376,.194,.075,.075);
  first.rotation.set(-.19,.25,-.085);
  const second=cushion(linen,-.94,.578,.358,.521,.38,.158,.067,.067);
  second.rotation.set(-.31,-.075,.09);

  // The quilt rounds the mattress edge, falls over the rail, and gathers
  // in broad folds where its weight is supported by the timber.
  const quiltGeo=new THREE.PlaneGeometry(1,1,44,42), qp=quiltGeo.attributes.position;
  const hem=[];
  for(let i=0;i<qp.count;i++){
    const u=(i%45)/44, t=Math.floor(i/45)/42;
    const edge=Math.max(0,Math.min(1,(t-.67)/.135)), drop=Math.max(0,(t-.805)/.195);
    const ridge=.5*pi*edge;
    const gather=hq ? .018*Math.sin(16*u+3*Math.sin(3*t))+.009*Math.cos(39*u-8*t)*Math.sin(6*t):0;
    const folds=gather+.009*Math.sin(u*29+t*1.7)+.006*Math.sin(u*53+t*5)+.004*Math.cos(u*17-t*12);
    const x=-1.108+1.317*u+.036*Math.cos(6*t)*Math.pow(1-u,3);
    const y=.504+.044*Math.sin(pi*u)+folds-.122*(1-Math.cos(ridge))-.228*drop;
    const z=.171+Math.min(t,.67)*1.44+.19*Math.sin(ridge)+folds*(edge+drop)*1.04;
    qp.setXYZ(i,x,y,z);
    if(i>=42*45)hem.push(new THREE.Vector3(x,y,z));
  }
  quiltGeo.computeVertexNormals();moss.side=THREE.DoubleSide;
  if(hq){
    const colors=[];
    for(let i=0;i<qp.count;i++){
      const u=i%45,t=Math.floor(i/45);
      const stripe=[36,38,39].includes(t);
      const seam=(u%8===2 || t%9===1);
      const ao=Math.exp(-((u-21)**2/42+(t-21)**2/17));
      const shade=(1-.48*ao)*(seam ? .85 : 1.);
      colors.push(...(stripe?[1.86,1.33,1.12]:[.86,.99,.96]).map(x=>x*shade));
    }
    quiltGeo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    moss=moss.clone();moss.vertexColors=true;
  }
  put(quiltGeo,moss,0,0,0);
  put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hem),44,.006,6,false),linen,0,0,0);
  // Narrow piping and folded edge of the blanket.
  cushion(hq?fabric(0x839d90):moss,-1.018,.523,.747,.155,.091,1.105,.043,.004).rotation.y=-.018;

  // A seated teddy with a linen muzzle and embroidered eyes.
  const teddy=new THREE.Group();
  room.add(teddy);teddy.position.set(-.48,.546,.883);teddy.rotation.y=.22;
  ball(plush,0,.135,0,.135,.16,.104,teddy);
  ball(plush,0,.34,.012,.16,.144,.139,teddy);
  for(const sign of [-1,1]){
    const s=sign;
    ball(plush,s*.114,.435,.009,.07,.07,.049,teddy);
    ball(terracotta,s*.12,.441,.047,.043,.043,.015,teddy);
    ball(coal,s*.059,.355,.141,.013,.014,.008,teddy);
    ball(plush,s*.143,.155,.016,.047,.103,.057,teddy).rotation.z=s*.48;
    ball(plush,s*.1,.059,.089,.073,.065,.111,teddy);
    ball(linen,s*.102,.057,.189,.044,.042,.016,teddy);
  }
  ball(linen,0,.297,.14,.08,.063,.034,teddy);
  ball(coal,0,.322,.172,.028,.019,.011,teddy);
  // Linen bunting draped between the posts behind the bedding.
  const line=t=>new THREE.Vector3(cx-1.026+t*2.052,1.313-.173*4*t*(1-t),.196);
  put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0,.25,.5,.75,1].map(line)),24,.004,5),birch,0,0,0);
  [clay,oat,sage,honey,oat,clay,sage,honey].forEach((mat,i)=>{
    const t=(i+.5)/8,p=line(t);
    const shape=new THREE.Shape();shape.moveTo(-.081,0);shape.lineTo(0,-.153);shape.lineTo(.081,0);shape.closePath();
    put(new THREE.ExtrudeGeometry(shape,{depth:.006,bevelEnabled:false}),mat,p.x,p.y,p.z).rotation.z=Math.atan(.337*(2*t-1));
  });

  // Low bookcase with two painted cupboards and an open oak centre.
  for(const x of [.81,2.19])for(const z of [.184,.48])
    cylinder(oak,x,.073,z,.039,.024,.146).rotation.z=(x<1.5?-1:1)*.14;
  box(bark,1.5,.457,.113,1.56,.634,.019);
  for(const y of [.152,.772])box(oak,1.5,y,.332,1.6,.036,.465);
  for(const x of [.733,1.178,1.822,2.267])box(oak,x,.462,.33,.026,.584,.421);
  for(const x of [.955,2.045]){
    box(sage,x,.462,.533,.413,.575,.031);
    ball(birch,x+(x<1.5?.15:-.15),.53,.561,.025,.025,.023);
  }
  box(oak,1.5,.42,.33,.622,.022,.421);
  box(birch,1.5,.42,.545,.622,.022,.01);
  for(const [i,cover] of [teal,honey,clay,oat,sage,bark].entries()){
    const x=1.235+i*.054, h=[.263,.227,.221,.287,.264,.217][i];
    box(cover,x,.431+h/2,.378,.051,h,.228);
    box(birch,x,.431+h-.052,.493,.05,.009,.003);
    box(birch,x,.471,.493,.05,.005,.003);
  }
  box(clay,1.579,.564,.378,.065,.258,.233).rotation.z=.34;
  for(const [i,cover] of [sage,clay,honey].entries()){
    const x=1.416+i*.012, y=.192+i*.046;
    box(cover,x,y,.364,.34-i*.034,.044,.249);
    box(oat,x-.005,y,.489,.314-i*.034,.031,.003);
  }
  // Wooden stacking arches.
  for(const [i,mat] of [clay,honey,birch,sage,teal].entries())
    put(new THREE.TorusGeometry(.205-i*.043,.021,8,24,pi),mat,1.074,.79,.369).scale.z=1.85;

  // Glazed stoneware lamp, with the point light supplied by the scene.
  cylinder(teal,1.93,.808,.36,.076,.073,.036);
  ball(sage,1.93,.884,.36,.111,.094,.111);
  cylinder(teal,1.93,.97,.36,.038,.05,.074);
  const shade=matte(0xffedcd,.9,{emissive:0xffbc75,emissiveIntensity:0,side:THREE.DoubleSide});
  const shadeMesh=put(new THREE.CylinderGeometry(.124,.174,.21,48,1,true),shade,1.93,1.085,.36);
  shadeMesh.userData.noBake=true;shadeMesh.castShadow=false;
  room.userData.setLight=name=>{
    shade.emissiveIntensity=name==='noc'?1.9:name==='vecer'?1.42:0;
  };

  // Pull-along wooden truck beside the rug's centre.
  const truck=new THREE.Group();
  room.add(truck);truck.position.set(.84,.021,1.79);truck.rotation.y=.42;
  box(oak,0,.092,0,.507,.064,.207,truck);
  box(clay,-.141,.163,0,.193,.085,.202,truck);
  box(clay,-.103,.252,0,.118,.123,.198,truck);
  box(teal,-.103,.259,0,.087,.075,.201,truck);
  box(clay,-.101,.317,0,.149,.022,.21,truck);
  box(sage,.115,.179,0,.262,.111,.207,truck);
  for(const x of [-.155,.155])for(const s of [-1,1]){
    cylinder(bark,x,.066,s*.115,.066,.066,.044,truck).rotation.x=pi/2;
    cylinder(birch,x,.066,s*.139,.023,.023,.01,truck).rotation.x=pi/2;
  }
  if(hq){
    // Embroidered muzzle and two highlights in the bead eyes.
    const path=[[0,.319,.182],[0,.292,.175],[-.014,.282,.174],[-.034,.289,.171]];
    for(const sign of [-1,1]){
      const points=path.map(([x,y,z])=>new THREE.Vector3(x*sign,y,z));
      put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),9,.0024,5),coal,0,0,0,teddy);
      ball(oat,sign*.059-.003,.36,.149,.0036,.0036,.002,teddy);
    }
    hq.contact(room,1.93,.791,.36,.33,.31);
    hq.contact(room,1.074,.791,.369,.63,.18);
    hq.contact(room,.84,.022,1.79,.79,.43);
    hq.surface(shade,'linen',4,1,.54,.24);
    if(shade.map)shade.onBeforeCompile=sh=>{
      sh.fragmentShader=sh.fragmentShader.replace('#include <emissivemap_fragment>',
        '$&\n totalEmissiveRadiance *= .42 + .81*sin(3.14159*vMapUv.y);');
    };

    for(const [y,r] of [[.98,.174],[1.19,.124]]){
      const trim=put(new THREE.TorusGeometry(r,.0035,6,40),birch,1.93,y,.36);
      trim.rotation.x=pi/2; trim.castShadow=false;
    }
  }
  return room;
}
