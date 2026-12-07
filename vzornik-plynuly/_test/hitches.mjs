import fs from 'node:fs';
import {launch,open,toView,waitLive,settle} from './lib.mjs';
const base=process.argv[2]||'http://127.0.0.1:8850', label=process.argv[3]||'before', cpu=+(process.argv[4]||4);
const cold=process.argv.includes('--cold');
const b=await launch('gpu',cold?{args:['--enable-gpu','--ignore-gpu-blocklist','--use-angle=vulkan','--enable-features=Vulkan','--disable-gpu-shader-disk-cache'],env:{...process.env,__GL_SHADER_DISK_CACHE:'0'}}:{}); const out={base,label,cpu,time:new Date().toISOString(),actions:[]};
try {
const dpr=process.argv.includes('--dpr2')?2:1;out.dpr=dpr;out.cold=cold;
const o=await open(b,base,{cpu,dpr});const p=o.page;
await p.evaluate(()=>{window.__startup={on:true,frames:[],tasks:[]};let last=performance.now();const tick=()=>{const t=performance.now();__startup.frames.push(t-last);last=t;if(__startup.on)requestAnimationFrame(tick);};requestAnimationFrame(tick);new PerformanceObserver(l=>{if(__startup.on)__startup.tasks.push(...l.getEntries().map(e=>({t:e.startTime,ms:e.duration})));}).observe({type:'longtask'});});
await toView(p);await waitLive(p);await settle(p,500);
out.startup=await p.evaluate(()=>{__startup.on=false;return {max:Math.max(...__startup.frames),over33:__startup.frames.filter(x=>x>33).length,longTasks:__startup.tasks,first:__vzornik.perf.first,warmMs:__vzornik.perf.warmMs};});
const cdp=await o.ctx.newCDPSession(p);
out.gpu=await p.evaluate(()=>{const g=document.querySelector('[data-vzornik-canvas]').getContext('webgl'),e=g&&g.getExtension('WEBGL_debug_renderer_info');if(!g)return {...window.__vzornik.perf.glInfo,w:document.querySelector('[data-vzornik-canvas]').width,h:document.querySelector('[data-vzornik-canvas]').height};return {renderer:e&&g.getParameter(e.UNMASKED_RENDERER_WEBGL),ext:g.getSupportedExtensions(),w:g.canvas.width,h:g.canvas.height};});
await p.evaluate(()=>{
 window.__lt=[];new PerformanceObserver(l=>__lt.push(...l.getEntries().map(e=>({t:e.startTime,ms:e.duration})))).observe({type:'longtask',buffered:false});
 window.__calls=[];const P2=CanvasRenderingContext2D.prototype, draw=P2.drawImage;P2.drawImage=function(...a){const t=performance.now(),r=draw.apply(this,a);__calls.push({n:'drawImage',t,ms:performance.now()-t});return r;};for(const n of ['getUniformLocation','getProgramParameter','texImage2D','drawArrays','generateMipmap','compileShader','linkProgram','readPixels']){const P=WebGLRenderingContext.prototype,orig=P[n];P[n]=function(...a){const t=performance.now(),r=orig.apply(this,a),ms=performance.now()-t;__calls.push({n,t,ms});return r;};}
});
await cdp.send('Profiler.enable');await cdp.send('Profiler.setSamplingInterval',{interval:1000});await cdp.send('Profiler.start');
const actions=[...['stuk','marmorino','travertino','seta','encanto','magictouch','stuk'].map(v=>['tech:'+v,`input[name="technika"][value="${v}"]`]),['shade', '.tm-vz-swatch[data-only="stuk"]:not([hidden]) input:not(:checked)'],['room','input[name="mistnost"][value="loznice"]'],['light','[data-vz-light]'],['view','[data-vz-view="1"]']];
for(const [name,sel] of (cold?actions.slice(0,1):actions)){
 const r=await p.evaluate(sel=>new Promise(resolve=>{
  const frames=[];let last=performance.now();window.__calls=[];window.__lt=[];
  requestAnimationFrame(()=>{last=performance.now();const t=last;document.querySelector(sel).click();
   const tick=()=>{const now=performance.now();frames.push(now-last);last=now;if(now-t<1000)requestAnimationFrame(tick);else setTimeout(()=>resolve({frames,max:Math.max(...frames),over33:frames.filter(x=>x>33).length,over50:frames.filter(x=>x>50).length,longTasks:__lt.filter(x=>x.t>=t&&x.t<t+1000),calls:__calls.filter(x=>x.ms>2),bakes:__ev.filter(x=>x.t>=t&&x.cls==='bake').length}),60);};requestAnimationFrame(tick);
  });
 }),sel);
 out.actions.push({name,...r});console.log(name, r.max.toFixed(1),r.over33,r.longTasks.length,JSON.stringify(r.calls.filter(x=>x.ms>20)));
 await settle(p,400);await p.waitForFunction(()=>!window.__vzornik.state.pending); 
}
const profile=await cdp.send('Profiler.stop');fs.writeFileSync(new URL(`./vysledky/profile-${label}.json`,import.meta.url),JSON.stringify(profile.profile));
out.perf=await p.evaluate(()=>window.__vzornik.perf);out.errors=o.errors;out.miss=o.miss;await o.close();
} finally {await b.close();fs.writeFileSync(new URL(`./vysledky/hitches-${label}.json`,import.meta.url),JSON.stringify(out,null,2));}
