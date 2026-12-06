import { createRequire } from 'module';
const require = createRequire('/home/roman/Projects/trimistri-app/'); const { chromium } = require('playwright');
const [,, base, query] = process.argv;
const b = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: +(process.argv[4]||390), height: +(process.argv[5]||844) }, deviceScaleFactor: +process.argv[4] > 700 ? 1 : 2, hasTouch: !(+process.argv[4] > 700), isMobile: !(+process.argv[4] > 700) });
await ctx.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
const p = await ctx.newPage();
await p.goto(base + '/' + (query || ''), { waitUntil: 'load' }); await p.evaluate(() => document.getElementById('vzornik').scrollIntoView());
await p.waitForFunction(() => window.__vzornik && window.__vzornik.state.current && window.__vzornik.state.reveal >= 1 && document.querySelector('.tm-vz-stage.is-live'), null, { timeout: 240000 });
const settle = async (c) => { await p.waitForTimeout(150); await p.waitForFunction(c => { const s = window.__vzornik.state; return s.current && s.reveal >= 1 && !s.lightBusy && !document.querySelector('.tm-vz-stage.is-loading') && (!c || eval(c)); }, c || '', { timeout: 200000, polling: 80 }); await p.waitForTimeout(800); };
const sig = () => p.evaluate(() => { const c = document.querySelector('[data-vzornik-canvas]'), t = document.createElement('canvas'); t.width = 48; t.height = 34; const x = t.getContext('2d'); x.drawImage(c, 0, 0, 48, 34); const d = x.getImageData(0, 0, 48, 34).data; let s = 0, h = 0; for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; s += l; h = (h * 31 + (l | 0)) >>> 0; } return { mean: Math.round(s / (d.length / 4)), h, w: c.width, hh: c.height, shade: window.__vzornik.state.current.shade, tech: window.__vzornik.state.current.tech }; });
console.log('start', JSON.stringify(await sig()));
await p.evaluate(() => document.querySelector('input[name="technika"][value="stuk"]').click()); await settle(`window.__vzornik.state.current.tech==='stuk'`);
console.log('stuk', JSON.stringify(await sig()));
for (const k of [1, 50, 99]) { await p.evaluate(k => { const l = [...document.querySelectorAll('.tm-vz-swatch[data-only="stuk"]')].filter(x => !x.hidden); window.__want = l[k].querySelector('input').value; l[k].querySelector('input').click(); }, k); await settle(`window.__vzornik.state.current.shade===window.__want`); console.log('shade', k, JSON.stringify(await sig())); }
await b.close();
