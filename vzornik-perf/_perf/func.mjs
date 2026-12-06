// Funkční kontrola vzorníku: techniky, odstíny, místnosti, světla, pohledy, detail, přiblížení, karty, porovnání, poptávka, textura, ztráta kontextu.
// node func.mjs <URL> <štítek> [--query ?vztier=2] [--w 1440] [--h 900] [--cpu N]
import { createRequire } from 'module'; import fs from 'fs';
const require = createRequire('/home/roman/Projects/trimistri-app/'); const { chromium } = require('playwright');
const argv = process.argv.slice(2); const base = argv[0], label = argv[1];
const opt = k => { const i = argv.indexOf('--' + k); return i < 0 ? null : argv[i + 1]; };
const W = +(opt('w') || 1440), H = +(opt('h') || 900), query = opt('query') || '', CPU = +(opt('cpu') || 1); const mobile = W < 700;
const b = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: mobile ? 2 : 1, hasTouch: mobile, isMobile: mobile, acceptDownloads: true });
await ctx.route('**/*', r => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
const p = await ctx.newPage(); const errs = [], fails = []; const cdp = await ctx.newCDPSession(p); if (CPU > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); p.on('console', c => { if (c.type() === 'error' && !/Failed to load resource/.test(c.text())) errs.push(c.text().slice(0, 200)); });
p.on('response', r => { if (r.status() >= 400 && new URL(r.url()).hostname === '127.0.0.1') fails.push(r.status() + ' ' + r.url().replace(/^.*127.0.0.1:\d+/, '')); });
const ok = (name, cond, extra) => { console.log((cond ? 'OK   ' : 'CHYBA') + ' ' + name + (extra ? ' ' + extra : '')); if (!cond) bad.push(name); }; const bad = [];
await p.goto(base + '/' + query, { waitUntil: 'load' });
await p.evaluate(() => document.getElementById('vzornik').scrollIntoView());
await p.waitForFunction(() => window.__vzornik && window.__vzornik.state.current && window.__vzornik.state.reveal >= 1 && document.querySelector('.tm-vz-stage.is-live'), null, { timeout: 240000 });
const settle = async (check, ms = 700) => { await p.waitForTimeout(120); await p.waitForFunction(c => { const s = window.__vzornik.state; return s.current && s.reveal >= 1 && !s.lightBusy && !document.querySelector('.tm-vz-stage.is-loading') && (!c || eval(c)); }, check || '', { timeout: 300000, polling: 80 }); await p.waitForTimeout(ms); };
// obsah plátna: průměr a rozptyl jasu na 48x34 náhledu + otisk
const sig = () => p.evaluate(() => { const c = document.querySelector('[data-vzornik-canvas]'), t = document.createElement('canvas'); t.width = 48; t.height = 34; const x = t.getContext('2d'); x.drawImage(c, 0, 0, 48, 34); const d = x.getImageData(0, 0, 48, 34).data; let s = 0, q = 0, h = 0; for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; s += l; q += l * l; h = (h * 31 + (l | 0)) >>> 0; } const n = d.length / 4, m = s / n; return { mean: Math.round(m), sd: Math.round(Math.sqrt(q / n - m * m)), h, w: c.width }; });
const click = sel => p.evaluate(s => { const e = document.querySelector(s); if (!e) throw new Error('chybí ' + s); e.click(); }, sel);
const tech = t => `window.__vzornik.state.current.tech==='${t}'`;
let prev = await sig(); ok('start vykreslen', prev.sd > 8, JSON.stringify(prev) + ' úroveň ' + await p.evaluate(() => window.__vzornik.gov ? window.__vzornik.gov.tier : 'n/a'));
const techs = ['stuk', 'marmorino', 'travertino', 'seta', 'encanto', 'magictouch', 'beton'];
for (const t of techs) {
  await click(`input[name="technika"][value="${t}"]`); await settle(tech(t)); const g = await sig(); ok('technika ' + t, g.sd > 8 && g.h !== prev.h, JSON.stringify(g)); prev = g;
  const n = await p.evaluate(t => [...document.querySelectorAll(`.tm-vz-swatch[data-only="${t}"]`)].filter(x => !x.hidden).length, t);
  for (const k of [1, Math.floor(n / 2), n - 1]) { await p.evaluate(([t, k]) => { const l = [...document.querySelectorAll(`.tm-vz-swatch[data-only="${t}"]`)].filter(x => !x.hidden); window.__want = l[k].querySelector('input').value; l[k].querySelector('input').click(); }, [t, k]); await settle(`window.__vzornik.state.current.shade===window.__want`); const s2 = await sig(); ok(`  odstín ${t} #${k}/${n}`, s2.sd > 8 && s2.h !== prev.h, ''); prev = s2; }
}
for (const r of ['loznice', 'kuchyn', 'koupelna', 'krb', 'obyvak']) { await click(`input[name="mistnost"][value="${r}"]`); await settle(`window.__vzornik.state.current.room==='${r}'`); const g = await sig(); ok('místnost ' + r, g.sd > 8 && g.h !== prev.h, ''); prev = g; }
for (const [n, sel, k, v] of [['světlo večer', '[data-vz-light]', 'light', 'vecer'], ['světlo noc', '[data-vz-light]', 'light', 'noc'], ['světlo den', '[data-vz-light]', 'light', ''], ['pohled zprava', '[data-vz-view="1"]', 'view', 'zprava'], ['pohled střed', '[data-vz-view="-1"]', 'view', ''], ['pohled zleva', '[data-vz-view="-1"]', 'view', 'zleva']]) { await click(sel); await settle(`window.__vzornik.state.current.${k}==='${v}'`); const g = await sig(); ok(n, g.sd > 5 && g.h !== prev.h, JSON.stringify(g)); prev = g; }
// detail: pohyb myši a stav smyčky
const box = await (await p.$('[data-vzornik-stage]')).boundingBox(); await p.evaluate(() => document.querySelector('[data-vzornik-stage]').scrollIntoView({ block: 'center' }));
const bb = await (await p.$('[data-vzornik-stage]')).boundingBox();
for (let i = 0; i < 20; i++) { await p.mouse.move(bb.x + bb.width * (0.2 + 0.03 * i), bb.y + bb.height * 0.4); await p.waitForTimeout(16); } await settle(null, 300);
const det = await p.evaluate(() => { const d = document.querySelector('[data-vzornik-detail]'); return { hidden: d.hidden, w: d.width, loupeHidden: d.closest('.tm-vz-loupe').hidden, raf: window.__vzornik.state.lightBusy }; }); ok('detail po pohybu myši', !det.raf, JSON.stringify(det));
// přiblížení
await click('[data-vzornik-zoom]'); await settle(`document.querySelector('.tm-vz-stage').classList.contains('is-zoom')`); const z = await sig(); ok('přiblížení zapnuto', z.sd > 5, JSON.stringify(z));
await click('[data-vzornik-zoom]'); await settle(`!document.querySelector('.tm-vz-stage').classList.contains('is-zoom')`); ok('přiblížení vypnuto', (await sig()).sd > 5);
// inspirační karty
const cards = await p.evaluate(() => [...document.querySelectorAll('[data-insp]')].map((b, i) => ({ i, d: JSON.parse(b.dataset.insp).set })));
for (const c of cards) { await p.evaluate(i => document.querySelectorAll('[data-insp]')[i].click(), c.i); await settle(`window.__vzornik.state.current.tech==='${c.d.technika}'&&window.__vzornik.state.current.room==='${c.d.mistnost}'&&window.__vzornik.state.current.light==='${c.d.svetlo || ''}'&&window.__vzornik.state.current.view==='${c.d.pohled || ''}'`, 300); const g = await sig(); ok(`karta ${c.i} ${c.d.technika}/${c.d.mistnost}`, g.sd > 5, ''); }
// porovnání a poptávka
await click('[data-vzornik-porovnat]'); await p.waitForTimeout(500); ok('porovnání vloží snímek', (await p.evaluate(() => document.querySelectorAll('[data-vzornik-cmp-list] img').length)) === 1);
await click('[data-vzornik-poptat]'); await p.waitForFunction(() => { const i = document.querySelector('[data-vz-card]'); return i && !i.hidden && i.src; }, null, { timeout: 120000 }).then(() => ok('poptávka připraví obrázek', true), () => ok('poptávka připraví obrázek', false));
// stažení textury
const dl = p.waitForEvent('download', { timeout: 180000 }).catch(() => null); await click('[data-vz-tex]'); const dd = await dl; ok('stažení textury', !!dd, dd ? dd.suggestedFilename() : '');
// ztráta a obnova kontextu
await click('input[name="technika"][value="marmorino"]'); await settle(tech('marmorino'));
await p.evaluate(() => { const g = document.querySelector('[data-vzornik-canvas]').getContext('webgl'); window.__ext = g.getExtension('WEBGL_lose_context'); window.__ext.loseContext(); }); await p.waitForTimeout(400);
ok('po ztrátě kontextu statický režim', await p.evaluate(() => document.querySelector('[data-vzornik]').classList.contains('vzornik--static')));
await p.evaluate(() => window.__ext.restoreContext()); await p.waitForTimeout(500);
await p.waitForFunction(() => window.__vzornik.state.current && window.__vzornik.state.reveal >= 1 && !document.querySelector('[data-vzornik]').classList.contains('vzornik--static'), null, { timeout: 120000 }).then(() => ok('po obnově kontextu zase živý', true), () => ok('po obnově kontextu zase živý', false)); await p.waitForTimeout(800);
const r1 = await sig(); ok('po obnově plátno obsahuje obraz', r1.sd > 8, JSON.stringify(r1));
await click('input[name="technika"][value="stuk"]'); await settle(tech('stuk')); ok('po obnově jde přepnout techniku', (await sig()).h !== r1.h);
const gv = await p.evaluate(() => window.__vzornik.gov ? { tier: window.__vzornik.gov.tier, calib: window.__vzornik.gov.calib, why: window.__vzornik.gov.why } : null);
console.log('REGULÁTOR', JSON.stringify(gv)); console.log('CHYBY V KONZOLI', JSON.stringify(errs.slice(0, 8))); console.log('HTTP 4xx', JSON.stringify(fails.slice(0, 8)));
console.log(bad.length ? 'SELHÁNÍ: ' + bad.join(' | ') : 'VŠE V POŘÁDKU'); await b.close(); process.exit(bad.length ? 1 : 0);
