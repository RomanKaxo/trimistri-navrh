// Run against the local, unbundled showroom. Export world-space triangles, excluding the lamp shade as a lamp occluder.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs=require('node:fs');
const origin='http://127.0.0.1:' + Number(process.argv[2] || 8847);
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--disable-background-networking','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']});
 try{
   const p=await browser.newPage({viewport:{width:520,height:510}});
   await p.route('**/*',r=>new URL(r.request().url()).origin===origin&&r.request().method()==='GET'?r.continue():r.abort());
   await p.goto(origin+'/?mode=lite',{waitUntil:'networkidle'});
   await p.waitForFunction(()=>window.__v3?.S);
   p.on('pageerror',err=>console.error(err.message));
   const selected = process.argv.slice(3);
   const rooms = await p.evaluate(async () => Object.keys((await import('./js/scena.js')).ROOMS));
   for(const room of (selected.length ? selected : rooms)){
     if(!rooms.includes(room)) throw Error('Neznámá místnost');
     const geo=await p.evaluate(async room=>{
       const T=await import('three');
       const {ROOMS}=await import('./js/scena.js');
       await window.__v3.set({room});
       const {props,scene,lamp}=window.__v3.S;
       if(Object.keys(props).length!==ROOMS[room].props.length+Number(!!ROOMS[room].make))throw Error('Missing model: '+room);
       const data=[...lamp.position.toArray(),...(ROOMS[room].rug||[0,0,0,0])];
       scene.updateMatrixWorld(true);
       const bounds={};
       for (const [k,obj] of Object.entries(props)){
         const bbox=new T.Box3().setFromObject(obj);
         bounds[k]=[...bbox.min.toArray(),...bbox.max.toArray()].map(v=>+v.toFixed(2));
         obj.traverse(o=>{
           if(!o.isMesh || o.userData.noBake)return;
           const pos=o.geometry.attributes.position, ix=o.geometry.index;
           const p=new T.Vector3(),m=new T.Matrix4();
           for(let inst=0;inst<(o.isInstancedMesh?o.count:1);inst++){
             if(o.isInstancedMesh){o.getMatrixAt(inst,m);m.premultiply(o.matrixWorld)}else m.copy(o.matrixWorld);
             for(let i=0;i<(ix?ix.count:pos.count);i+=3){
               data.push(k==='lampa'?1:0);
               for(let j=0;j<3;j++){
                 p.fromBufferAttribute(pos,ix?ix.getX(i+j):i+j).applyMatrix4(m);data.push(p.x,p.y,p.z);
               }
             }
           }
         });
       }
       const bytes=new Uint8Array(new Float32Array(data).buffer);
       let raw='';
       for(let i=0;i<bytes.length;i+=32000)raw+=String.fromCharCode(...bytes.subarray(i,i+32000));
       return {bounds,enc:btoa(raw)};
     },room);
     const data=Buffer.from(geo.enc,'base64');
     fs.writeFileSync(room+'.bin',data);
     console.log(room,(data.length-28)/40,geo.bounds);
   }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
