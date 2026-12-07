import {createRequire} from 'node:module';
import fs from 'node:fs';
const {chromium}=createRequire('/home/roman/Projects/trimistri-app/')('playwright');
const here='/home/roman/Projects/trimistri-navrh-repo/vzornik-lehky/_test/';
const b=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']});
const results=[];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function open(cfg={}){
 const c=await b.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 await c.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
 const p=await c.newPage();
 await p.addInitScript(c=>window.__MK=c,{mrt:true,...cfg});
 await p.addInitScript(fs.readFileSync(here+'maketa.js','utf8'));
 await p.goto('http://127.0.0.1:8843/',{waitUntil:'load'});
 await p.evaluate(()=>document.getElementById('vzornik').scrollIntoView());
 await p.waitForFunction(()=>window.__vzornik?.state.current&&!window.__vzornik.state.pending);
 await sleep(400);
 return {p,c};
}
const pick=(p,t)=>p.evaluate(t=>document.querySelector(`input[name="technika"][value="${t}"]`).click(),t);
const tech=(p,t)=>p.waitForFunction(t=>window.__vzornik.state.current?.tech===t,null===t?null:t,{timeout:12000,polling:10});
try {
 {
 const {p,c}=await open(); await p.evaluate(()=>{window.__mk.cfg.compileMs=350;window.__mk.reset()});
 await pick(p,'stuk');await tech(p,'stuk');await pick(p,'seta');await tech(p,'seta');await sleep(1800);
 const r=await p.evaluate(()=>({current:window.__vzornik.state.current.tech,detailHidden:document.querySelector('[data-vzornik-detail]').hidden,detailDraws:window.__mk.count('detail','draw'),links:window.__mk.links}));
 results.push({test:'stale-detail',...r});console.log('stale-detail',JSON.stringify(r));await c.close();
 }
 {
 const {p,c}=await open({timer:true,gpuMs:0});await p.evaluate(()=>{window.__mk.cfg.gpuMs=4000;window.__mk.reset()});
 await pick(p,'stuk');await tech(p,'stuk');await pick(p,'seta');await tech(p,'seta');
 const r=await p.evaluate(()=>({draws:window.__mk.events.filter(e=>e.ctx==='room'&&e.fbo&&e.cls==='light').map(e=>e.t),gpuMs:window.__mk.cfg.gpuMs}));r.gap=r.draws[1]-r.draws[0];results.push({test:'gpu-timeout',...r});console.log('gpu-timeout',JSON.stringify(r));await c.close();
 }
 {
 const {p,c}=await open({timer:true,gpuMs:0});await p.evaluate(()=>{window.__mk.cfg.gpuMs=4000;window.__mk.reset()});
 await pick(p,'stuk');await tech(p,'stuk');await p.evaluate(()=>document.querySelector('[data-vzornik-zoom]').click());
 const r=await p.evaluate(()=>({draws:window.__mk.events.filter(e=>e.ctx==='room'&&e.fbo&&e.cls==='light').map(e=>e.t),gpuMs:window.__mk.cfg.gpuMs}));r.gap=r.draws[1]-r.draws[0];results.push({test:'zoom-bypass',...r});console.log('zoom-bypass',JSON.stringify(r));await c.close();
 }
 {
 const {p,c}=await open();await p.evaluate(()=>{window.__mk.cfg.compileMs=21000;window.__mk.reset()});
 await pick(p,'stuk');await sleep(20700);
 const r=await p.evaluate(()=>({links:window.__mk.links.map(l=>({ctx:l.ctx,cls:l.cls,t:l.t})),spans:window.__mk.spans,compileMs:window.__mk.cfg.compileMs}));
 r.overlap=r.links.length>1&&r.links[1].t-r.links[0].t<r.compileMs;
 results.push({test:'compile-gate-timeout',...r});console.log('compile-gate-timeout',JSON.stringify(r));await c.close();
 }
} finally {await b.close();fs.writeFileSync(here+'vysledky/codex/repro.json',JSON.stringify(results,null,2));}
