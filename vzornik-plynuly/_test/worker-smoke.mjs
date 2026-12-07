import fs from 'node:fs';
import assert from 'node:assert/strict';
import {launch,open,toView,waitLive,settle,pick} from './lib.mjs';
const b=await launch(),out={checks:[],errors:[]};
try {
 const o=await open(b,process.argv[2]||'http://127.0.0.1:8851');const p=o.page;
 await toView(p);await waitLive(p);await settle(p,300);
 out.checks.push({name:'worker renderer active',ok:await p.evaluate(()=>!!__vzornik.perf.glInfo)});
 await p.evaluate(()=>['stuk','marmorino','travertino','seta','encanto','magictouch','seta'].forEach((t,i)=>setTimeout(()=>document.querySelector(`input[name="technika"][value="${t}"]`).click(),i*35)));
 await p.waitForFunction(()=>__vzornik.state.current.tech==='seta'&&!__vzornik.state.pending,null,{timeout:20000});
 out.checks.push({name:'burst kept last selection',ok:await p.evaluate(()=>!document.querySelector('[data-vzornik]').classList.contains('vzornik--static'))});
 await p.evaluate(()=>__vzornik.light(-.8,.4));await settle(p,200);
 await p.evaluate(()=>document.querySelector('[data-vzornik-zoom]').click());await settle(p,300);
 const download=p.waitForEvent('download',{timeout:20000});
 await p.evaluate(()=>document.querySelector('[data-vz-tex]').click());const file=await download;
 await settle(p,200);out.checks.push({name:'only two renderers after export',ok:await p.evaluate(()=>__vzornik.state.rendererCount===2)});
 out.checks.push({name:'texture exported',ok:!await file.failure(),filename:file.suggestedFilename()});
 await p.evaluate(()=>document.querySelector('[data-vzornik-poptat]').click());
 await p.waitForFunction(()=>!document.querySelector('[data-vz-card]').hidden,null,{timeout:10000});
 out.checks.push({name:'inquiry card rendered',ok:true});
 await pick(p,'technika','beton');await p.waitForFunction(()=>__vzornik.state.current.tech==='beton'&&!__vzornik.state.pending,null,{timeout:20000});
 out.checks.push({name:'renderer usable after export',ok:true});out.errors=o.errors;out.missing=o.miss;
 assert.equal(o.errors.length,0);assert.equal(o.miss.length,0);assert(out.checks.every(c=>c.ok));await o.close();
} finally {await b.close();fs.writeFileSync(new URL('./vysledky/worker-smoke.json',import.meta.url),JSON.stringify(out,null,2));}
console.log(JSON.stringify(out));
