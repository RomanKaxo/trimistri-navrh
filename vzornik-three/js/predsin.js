import * as THREE from 'three';

// Hall furniture, in metres. Only the fixed elements touch the sample wall.
export default function foyer(_wall,_room,hq) {
  const room = new THREE.Group();
  room.name = 'Předsíň';
  const V = THREE.Vector3;
  const mat = (color, roughness = .72, metalness = 0, props = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...props });
  const put = (geo, material, x, y, z) => {
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.set(x,y,z);
    room.add(mesh);
    return mesh;
  };

  function box(material, x,y,z, w,h,d, r = 0) {
    if (!r) return put(new THREE.BoxGeometry(w,h,d),material,x,y,z);
    // Flat central faces with two rings of geometry forming the rounded edge.
    const g = new THREE.BoxGeometry(2,2,2,5,5,5);
    const {position:p,normal:n} = g.attributes;
    const corner = new V(), dir = new V();
    const half = new V(w/2,h/2,d/2);
    r = Math.min(r,half.x,half.y,half.z);
    const edge = t => Math.sign(t) * Math.max(Math.abs(t)-.201,0);
    for(let i=0;i<p.count;i++){
      const a=p.getX(i),b=p.getY(i),c=p.getZ(i);
      dir.set(edge(a),edge(b),edge(c)).normalize();
      corner.set(Math.sign(a)*(half.x-r),Math.sign(b)*(half.y-r),Math.sign(c)*(half.z-r));
      corner.addScaledVector(dir,r);
      p.setXYZ(i,corner.x,corner.y,corner.z);
      n.setXYZ(i,dir.x,dir.y,dir.z);
    }
    return put(g,material,x,y,z);
  }
  function round(material, x,y,z,rx,ry,rz) {
    const mesh = put(new THREE.SphereGeometry(1,20,12),material,x,y,z);
    mesh.scale.set(rx,ry,rz);
    return mesh;
  }
  const cylinder = (m,x,y,z,top,bottom,h,n=24) =>
    put(new THREE.CylinderGeometry(top,bottom,h,n),m,x,y,z);
  const disc = (m,x,y,z,r,h) => {
    const mesh = cylinder(m,x,y,z,r,r,h,40);
    mesh.rotation.x=Math.PI/2;
    return mesh;
  };
  function rail(m,points,r){
    const curve = new THREE.CatmullRomCurve3(points.map(([x,y,z])=>new V(x,y,z)));
    return put(new THREE.TubeGeometry(curve,Math.max(3,points.length * 3),r,8,false),m,0,0,0);
  }
  // Fine, deterministic oak fibres and upholstery weave at the scale of the furniture.
  let seed=123;
  const noise=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)-.5;
  function grain(cloth=false) {
    const n=256, data=new Uint8Array(n*n*4);
    const fibres=Array.from({length:n},()=>noise());
    for (let y=0;y<n;y++) for(let x=0;x<n;x++){
      const i=(y*n+x)*4;
      const t=x+2.6*Math.sin(y*.020+x*.051)+.96*Math.sin(x*.07-y*.036);
      const value=cloth ? (219+noise()*48+((x^y)&1)*12) :
        (218+fibres[Math.round(t)&255]*25+noise()*16+8*Math.sin(.28*t)+7*Math.cos(.059*t)+6*Math.sin(1.72*t));
      data[i]=data[i+1]=data[i+2]=Math.min(255,Math.round(value));data[i+3]=255;
    }
    const map=new THREE.DataTexture(data,n,n);
    map.generateMipmaps=true;
    map.minFilter=THREE.LinearMipmapLinearFilter;map.magFilter=THREE.LinearFilter;
    map.wrapS=map.wrapT=THREE.RepeatWrapping;
    map.colorSpace=THREE.SRGBColorSpace;
    map.needsUpdate=true;
    return map;
  }
  const wood = grain(), fabric = grain(true);
  const horizontal = wood.clone();
  horizontal.rotation = Math.PI/2;
  horizontal.needsUpdate = true;
  const oak = mat(0xe4b67d,.56,0,{map:wood});
  const board = mat(0xdbae79,.55,0,{map:horizontal});
  const walnut = mat(0x92613c,.62,0,{map:wood});
  const black = mat(0x29251f,.35,.55);
  const brass = mat(0xc39659,.32,.72);
  const cream = mat(0xfff1d8,.95,0,{map:fabric});
  const piping = mat(0xb49b7c,.91);
  const tan = mat(0x98502a,.58);
  const terracotta = mat(0xcc7148,.84,0,{map:fabric});
  const sage = mat(0x607068,.6);
  const paper = mat(0xe8dbc4);

  if(hq){
    const {surface}=hq;
    surface(oak,'oak',1.45,3,.68,.14);
    surface(board,'oak',2,1.3,.82,.16);
    board.map.rotation=Math.PI/2;
    surface(walnut,'oak',1,2,.81,.19);
    surface(cream,'weave',6,1.4,.74,.36);
    surface(terracotta,'linen',2.4,2.4,.85,.39);
    surface(tan,'loop',3,2,.44,.28);
    surface(brass,'steel',2,1,.13,.08);
    tan.roughness=.42;
  }

  // Rebated door, stepped casing, inset panels, cylinder lock and brushed lever.
  const door=-1.85;
  const frame=mat(0xe5dfcf,.48), doorLeaf=mat(0x50615d,.54),panel=mat(0x465854,.62);
  if(hq){
    for(const paint of [doorLeaf,panel])hq.surface(paint,'oak',3,4,.21,.069);
  }
  box(black,door,1.065,.047,1.02,2.13,.072);
  box(doorLeaf,door,1.06,.091,.96,2.092,.036);
  box(brass,door,.012,.102,1.01,.024,.18);
  for(const s of [-1,1]){
    box(frame,door+s*.534,1.1,.075,.082,2.2,.138,.005);
    box(frame,door+s*.561,1.1,.15,.022,2.2,.02,.004);
  }
  box(frame,door,2.157,.081,1.142,.092,.146,.006);
  box(frame,door,2.20,.145,1.16,.024,.032,.004);
  for(const [y,h] of [[.511,.72],[1.525,.934]]){
    box(panel,door,y,.113,.702,h,.012);
    for(const s of [-1,1]){
      box(doorLeaf,door+s*.354,y,.127,.032,h+.032,.031,.007);
      box(doorLeaf,door,y+s*h*.5,.127,.70,.032,.031,.007);
    }
  }
  for(const y of [.24,1.03,1.91]) cylinder(black,door-.482,y,.132,.011,.011,.088,12);
  disc(brass,door,1.535,.125,.014,.017);
  disc(black,door,1.535,.136,.009,.006);
  const hx=door+.408;
  for(const y of [.894,1.006])disc(black,hx,y,.126,.032,.032);
  disc(brass,hx,.894,.145,.013,.012);
  disc(black,hx,1.006,.17,.016,.06);
  box(black,hx-.063,1.006,.204,.156,.025,.028,.009);

  // Bent steel sled base with a slatted shoe shelf and corded bench seat.
  const bx=-.455;
  for(const s of [-1,1]){
    const x=bx+s*.615;
    box(black,x,.016,.325,.035,.032,.462,.007);
    for(const z of [.11,.54]) box(black,x,.18,z,.035,.34,.031);
  }
  for(let i=0;i<5;i++) box(board,bx,.115,.155+i*.087,1.203,.025,.076);
  box(board,bx,.363,.327,1.367,.059,.501,.012);
  box(cream,bx,.451,.328,1.35,.124,.502,.055);
  box(piping,bx,.453,.578,1.251,.005,.004);
  const cushion=box(terracotta,-.91,.714,.196,.411,.409,.199,.092);
  cushion.rotation.set(-.19,.25,-.16);
  // Sandstone-coloured low trainers. A dark inner collar and contrasting soles keep them legible at phone scale.
  for(const x of [-.62,-.457]){
    box(paper,x,.145,.367,.12,.034,.29,.016);
    box(sage,x,.181,.364,.116,.067,.286,.031);
    round(sage,x,.209,.312,.058,.052,.095);
    round(black,x,.244,.281,.041,.013,.055);
    for(let i=0;i<3;i++) box(paper,x,.238-i*.01,.377+i*.018,.079,.006,.008).rotation.x=.38;
  }

  // Coat rail and a leather saddle bag.
  box(board,bx,1.68,.041,1.18,.081,.054,.009);
  for(const x of [-.927,-.61,-.3,.018]){
    disc(black,x,1.68,.11,.015,.087);
    disc(walnut,x,1.68,.15,.036,.023);
  }
  const tx=-.298;
  rail(tan,[[tx-.156,1.27,.14],[tx-.09,1.56,.127],[tx,1.70,.12],[tx+.083,1.56,.127],[tx+.158,1.27,.14]],.009);
  box(tan,tx,1.16,.131,.36,.276,.143,.05);
  box(tan,tx,1.214,.196,.35,.158,.057,.027);
  box(walnut,tx,1.15,.224,.042,.137,.014,.005);
  box(brass,tx,1.132,.235,.055,.04,.012,.003);

  // Two oak-fronted cabinets, recessed toe, narrow reeding and a stone top.
  const cx=1.16;
  for(const x of [.505,1.815]) for(const z of [.131,.419]){
    cylinder(black,x,.126,z,.016,.012,.246,12);
    cylinder(brass,x,.019,z,.013,.013,.038,12);
  }
  box(black,cx,.242,.275,1.402,.04,.35);
  box(walnut,cx,.535,.237,1.409,.568,.405,.007);
  for(const x of [cx-.35,cx+.35]){
    box(oak,x,.535,.445,.69,.544,.04,.006);
    // Only the longitudinal edges of the narrow oak slats are visible.
    const rib=new THREE.CylinderGeometry(1,1,.537,12);
    rib.scale(.015,1,.013);
    for(let i=0;i<18;i++)put(rib,oak,x+(i-8.5)*.038,.535,.468);
  }
  for(const x of [cx-.043,cx+.043]){
    box(black,x,.535,.491,.017,.155,.029,.005);
    box(brass,x,.535,.507,.015,.151,.006);
  }
  const stone=mat(0xeee7d9,.44);
  if(hq)hq.surface(stone,'glaze',3,1,.23,.09);
  box(stone,cx,.84,.259,1.471,.049,.46,.009);

  // A soft reflection in a narrow dark bronze frame.
  const mx=1.094,my=1.593;
  disc(black,mx,my,.048,.464,.065);
  const mirror=mat(0xbec9c8,.128,.86);
  const glass=put(new THREE.CircleGeometry(.445,64),mirror,mx,my,.084);
  glass.castShadow=false;glass.receiveShadow=false;
  put(new THREE.TorusGeometry(.449,.009,8,64),brass,mx,my,.084);

  // Key dish, books and glazed vase with a few eucalyptus stems.
  const ceramic=mat(0xb78163,.36);
  if(hq)hq.surface(ceramic,'glaze',2,1,.33,.2);
  const potX=.646;
  const vaseProfile=[[0,0],[.061,0],[.077,.026],[.09,.088],[.079,.138],[.046,.185],[.032,.22],[.032,.248],[.023,.248],[.023,.218]];
  put(new THREE.LatheGeometry(vaseProfile.map(([x,y])=>new THREE.Vector2(x,y)),28),ceramic,potX,.865,.259);
  const leaves=mat(0x77836a,.8);
  for(const side of [-1,0,1]){
    const h=1.495-Math.abs(side)*.103;
    rail(walnut,[[potX,1.081,.259],[potX+side*.036,1.205,.257],[potX+side*.153,h,.279]],.0025);
    for(let i=0;i<5;i++){
      const s=i%2?-1:1, t=.23+.17*i;
      const leaf=round(leaves,potX+side*.15*t*t+s*.029,1.102+t*(h-1.10),.273+s*.01,.042,.020,.008);
      leaf.rotation.set(-.38,.26*s,s*.50);
    }
  }
  box(sage,.913,.887,.288,.261,.043,.19,.004);
  box(paper,.925,.921,.298,.257,.027,.194,.004).rotation.y=.11;
  cylinder(stone,1.286,.882,.307,.106,.08,.032,32);
  put(new THREE.TorusGeometry(.102,.006,8,36),stone,1.286,.9,.307).rotation.x=Math.PI/2;
  put(new THREE.TorusGeometry(.022,.002,6,16),brass,1.25,.904,.296).rotation.x=Math.PI/2;
  box(black,1.295,.905,.318,.074,.009,.032,.004).rotation.y=-.49;

  // Opal globe. Keep the emitter out of the baked and live shadow maps.
  const lx=1.71,lz=.295;
  cylinder(black,lx,.878,lz,.103,.106,.026);
  cylinder(walnut,lx,.991,lz,.051,.081,.21);
  cylinder(brass,lx,1.095,lz,.048,.059,.035);
  const opal=mat(0xfff3de,.43,0,{emissive:0xffc888,emissiveIntensity:0});
  const globe=round(opal,lx,1.235,lz,.135,.135,.135);
  globe.castShadow=globe.receiveShadow=false;globe.userData.noBake=true;
  room.userData.setLight=name=>{opal.emissiveIntensity=name==='noc'?2.15:name==='vecer'?1.65:0;};
  if(hq){
    glass.removeFromParent();
    hq.mirror(room,mx,my,.086,.445);
    hq.contact(room,potX,.865,.259,.26,.23);
    hq.contact(room,lx,.865,lz,.34,.31);
    hq.contact(room,-.91,.514,.21,.58,.35);
    // Stitched flap and brass strap fittings.
    const thread=mat(0xe4b484,.81);
    rail(thread,[[tx-.156,1.267,.224],[tx-.154,1.169,.224],[tx-.14,1.15,.225],
      [tx,1.147,.225],[tx+.14,1.15,.225],[tx+.154,1.169,.224],[tx+.156,1.267,.224]],.00155);
    for(const side of [-1,1]){
      put(new THREE.TorusGeometry(.016,.003,6,16),brass,tx+side*.152,1.302,.152);
      disc(brass,tx+side*.132,1.17,.225,.005,.004);
    }
    disc(black,tx,1.132,.242,.007,.004);
    {
      const slats=room.children.filter(o=>o.material===oak && o.geometry.type==='CylinderGeometry');
      for(const rib of slats){
        const g=rib.geometry=rib.geometry.clone(),uv=g.attributes.uv;
        for(let j=0;j<uv.count;j++)uv.setX(j,uv.getX(j)*.22+rib.position.x*1.41);
      }
    }
    // Pillow with a pinched seam and short creases under tension.
    const g=cushion.geometry=new THREE.SphereGeometry(1,36,22);
    const p=g.attributes.position;
    const power=a=>Math.sign(a)*Math.pow(Math.abs(a),.44);
    for(let i=0;i<p.count;i++){
      const u=power(p.getX(i)),v=power(p.getY(i)),w=power(p.getZ(i));
      const crease=.014*Math.cos(17*u+3*v)*Math.pow(Math.abs(v),5);
      p.setXYZ(i,.22*u*(.94+.08*v*v),.214*v*(.95+.065*u*u),w*(.126-.035*(u*u+v*v)+crease));
    }
    g.computeVertexNormals();
    const ring=[];
    for(let i=0;i<=48;i++){
      const t=i*Math.PI/24,u=power(Math.cos(t)),v=power(Math.sin(t));
      ring.push([.22*u*(.94+.08*v*v),.214*v*(.95+.065*u*u),0]);
    }
    cushion.add(rail(piping,ring,.0026));
    // Opal glass falls off towards the thicker edge.
    opal.onBeforeCompile=sh=>{
      sh.fragmentShader=sh.fragmentShader.replace('#include <emissivemap_fragment>',
        '$&\n totalEmissiveRadiance *= .34 + .92*pow(max(dot(normal,normalize(vViewPosition)),0.),2.);');
    };
  }
  return room;
}

// Shared by the three detailed interiors. The original builders still run
// unchanged on touch devices and in lite mode.
export async function finishes(base, names) {
  const tiles = {}, loader = new THREE.TextureLoader();
  await Promise.all(names.split(' ').map(async name => {
    try {
      const t = await loader.loadAsync(base+'tex/'+name+'.webp');
      t.wrapS=t.wrapT=THREE.RepeatWrapping;
      t.anisotropy=4;
      tiles[name]=t;
    } catch { console.warn('Chybí detail povrchu',name); }
  }));
  // Pack settings on the texture so they survive colour batching.
  function surface(m,name,u,v,strength,relief) {
    if (!tiles[name]) return m;
    const t=tiles[name].clone();
    t.repeat.set(u,v);
    t.userData.finish={strength,relief};
    m.map=t;
    m.bumpMap=null;
    return m;
  }
  function finish(root) {
    const seen=new Set();
    root.traverse(o=>{
      const m=o.material, settings=m?.map?.userData.finish;
      if (!settings || seen.has(m)) return;
      seen.add(m);
      const previous=m.onBeforeCompile;
      m.customProgramCacheKey=()=>'grain-'+settings.strength+'-'+settings.relief;
      m.onBeforeCompile=sh=>{
        previous.call(m,sh);
        sh.fragmentShader=sh.fragmentShader.replace('#include <map_fragment>',`
          vec3 grain = texture2D(map,vMapUv).rgb - .502;
          grain *= 1. - smoothstep(.032,.12,max(fwidth(vMapUv.x),fwidth(vMapUv.y)));
          diffuseColor.rgb *= .93 + grain.b * ${settings.strength.toFixed(3)};
        `).replace('#include <roughnessmap_fragment>',`
          $&
          roughnessFactor = clamp(roughnessFactor - grain.b*.18,.12,1.);
        `).replace('#include <normal_fragment_maps>',`
          $&
          vec3 fibres = vec3(grain.xy,0.);
          normal = normalize(normal + fibres*${settings.relief.toFixed(3)});
        `);
      };
    });
    return root;
  }
  // Soft contact on small props outside the baked floor atlas.
  let shadow;
  function contact(root,x,y,z,w,d,opacity=.39) {
    if (!shadow) {
      const c=document.createElement('canvas');c.width=c.height=64;
      const ctx=c.getContext('2d'),g=ctx.createRadialGradient(32,32,0,32,32,32);
      g.addColorStop(0,'black');g.addColorStop(.46,'#0009');g.addColorStop(1,'#0000');
      ctx.fillStyle=g;ctx.fillRect(0,0,64,64);shadow=new THREE.CanvasTexture(c);
    }
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,d),
      new THREE.MeshBasicMaterial({map:shadow,transparent:true,opacity,depthWrite:false}));
    mesh.rotation.x=-Math.PI/2; mesh.position.set(x,y,z);root.add(mesh);
  }
  return {tiles,surface,finish,contact,mirror:roomMirror};
}

// Analytic opposite wall, recessed opening, ceiling and window. Trace only
// pixels inside the glass. No render target or second pass through the room.
function roomMirror(root,x,y,z,r) {
  const m=new THREE.MeshBasicMaterial(); m.defines={USE_UV:1};
  const glass=new THREE.Mesh(new THREE.CircleGeometry(r,80),m);
  glass.position.set(x,y,z); root.add(glass);
  const tint={value:new THREE.Color()};
  const previous=root.userData.setLight;
  root.userData.setLight=name=>{
    previous?.(name);
    tint.value.setRGB(...(name==='noc'?[.115,.14,.21]:name==='vecer'?[.51,.32,.21]:[.86,.89,.88]));
  };
  m.customProgramCacheKey=()=>'interior-glass';
  m.onBeforeCompile=sh=>{
    sh.uniforms.uTint=tint;
    sh.vertexShader='varying vec3 vGlass;\n'+sh.vertexShader.replace('#include <project_vertex>',
      '$&\n vGlass=(modelMatrix*vec4(position,1.)).xyz;');
    sh.fragmentShader='varying vec3 vGlass; uniform vec3 uTint;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 d=reflect(normalize(vGlass-cameraPosition),vec3(0.,0.,1.));
      vec3 dist=(mix(vec3(-2.7,0.,0.),vec3(2.7,2.75,6.5),step(vec3(0.),d))-vGlass)
        / (sign(d+1e-7)*max(abs(d),vec3(.00001)));
      float t=min(dist.x,min(dist.y,dist.z));
      vec3 q=vGlass+d*t;
      float corner=min(2.7-abs(q.x),6.5-q.z);
      float edge=min(q.y,2.75-q.y);
      float wash=.58-.057*q.x+.085*q.y;
      float wall=wash*(.74+.26*smoothstep(0.,.35,edge));
      if(t==dist.z){
        float frame=max(abs(q.x-1.91)-.51,q.y-2.21);
        wall*=.64+.36*smoothstep(.04,.19,frame);
        wall=mix(wall,1.,1.-smoothstep(.056,.076,abs(frame)));
        float reveal=smoothstep(1.56,1.61,q.x)*(1.-smoothstep(2.24,2.29,q.x));
        float light=.085+.073*q.y+reveal*(.25+.23*smoothstep(1.7,2.1,q.x));
        light*=1.-.56*smoothstep(2.04,2.075,q.x)*(1.-smoothstep(2.10,2.13,q.x));
        wall=mix(wall,light,1.-smoothstep(-.05,-.015,frame));
      }else if(t==dist.x){
        wall*=.77+.23*smoothstep(0.,.38,6.5-q.z);
        if(q.x<0. && abs(q.z-1.4)<.9 && abs(q.y-1.45)<.9) wall=2.8;
      }else wall=wash*(q.y<1.?.59:1.13)*(.76+.24*smoothstep(0.,.4,corner));
      float rim=smoothstep(.468,.5,length(vUv-.5));
      outgoingLight=uTint*(wall*.79+.029+.12*rim)*vec3(.94,.99,1.);
      #include <opaque_fragment>`);
  };
}
