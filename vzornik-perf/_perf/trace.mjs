// Zachytí trace jedné akce a vypíše nejdražší události hlavního vlákna: node trace.mjs <url> <technika> [--cpu N]
import { createRequire } from 'module'; import fs from 'fs';
const require = createRequire('/home/roman/Projects/trimistri-app/'); const { chromium } = require('playwright');
const [,, base, tech, cpuArg] = process.argv; const cpu = +(cpuArg||1);
const b = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p);
if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
await p.goto(base + '/', { waitUntil: 'load' });
await p.evaluate(() => document.getElementById('vzornik').scrollIntoView());
await p.waitForFunction(() => window.__vzornik && window.__vzornik.state.current && window.__vzornik.state.reveal >= 1, null, { timeout: 120000 }); await p.waitForTimeout(1500);
const events = []; cdp.on('Tracing.dataCollected', d => events.push(...d.value));
await cdp.send('Tracing.start', { traceConfig: { includedCategories: ['devtools.timeline','v8','gpu','cc','viz','disabled-by-default-devtools.timeline'], recordMode: 'recordContinuously' }, transferMode: 'ReportEvents' });
await p.evaluate(t => document.querySelector(`input[name="technika"][value="${t}"]`).click(), tech);
await p.waitForTimeout(500);
await p.waitForFunction(t => window.__vzornik.state.current.tech === t && window.__vzornik.state.reveal >= 1, tech, { timeout: 120000 }); await p.waitForTimeout(1000);
const done = new Promise(r => cdp.once('Tracing.tracingComplete', r)); await cdp.send('Tracing.end'); await done;
fs.writeFileSync(`/tmp/claude-1000/s/229748347649/scratchpad/perf-results/trace-${tech}.json`, JSON.stringify(events));
// vlákna
const names = {}; events.filter(e => e.ph === 'M' && e.name === 'thread_name').forEach(e => names[e.pid + ':' + e.tid] = e.args.name);
const agg = {};
events.filter(e => e.ph === 'X' && e.dur > 0).forEach(e => { const th = names[e.pid + ':' + e.tid] || '?'; const k = th + ' | ' + e.name; (agg[k] = agg[k] || { n: 0, dur: 0, max: 0 }); agg[k].n++; agg[k].dur += e.dur; agg[k].max = Math.max(agg[k].max, e.dur); });
const top = Object.entries(agg).sort((a, b) => b[1].max - a[1].max).slice(0, 30);
for (const [k, v] of top) console.log((v.max / 1000).toFixed(0).padStart(6) + 'ms max ' + (v.dur / 1000).toFixed(0).padStart(6) + 'ms sum x' + v.n + '  ' + k);
await b.close();
