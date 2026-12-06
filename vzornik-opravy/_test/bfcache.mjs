// Návrat tlačítkem Zpět (bfcache): stránka se vzorníkem -> jiná adresa -> Zpět. Vyžaduje server s hlavičkou no-cache (ne no-store).
// Použití: node bfcache.mjs <URL s no-cache> <štítek> [gpu|sw]
import { chromium, GPU_ARGS, SW_ARGS, INIT, settle, pick, toView, waitLive, waitTech, grab, diffPng, sleep } from './lib.mjs';
const [base, label, mode = 'gpu'] = process.argv.slice(2);
const b = await chromium.launch({ headless: true, channel: process.env.BF_CHANNEL || undefined, args: (mode === 'gpu' ? GPU_ARGS : SW_ARGS).concat(['--enable-features=BackForwardCache']), ignoreDefaultArgs: ['--disable-back-forward-cache'] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.route('**/*', r => { const u = new URL(r.request().url()); return u.hostname === '127.0.0.1' ? r.continue() : r.abort(); });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page); await cdp.send('Page.enable');
let reasons = null; cdp.on('Page.backForwardCacheNotRestored', e => { reasons = e.notRestoredReasons.map(x => x.reason).concat((e.notRestoredReasonsTree && e.notRestoredReasonsTree.reasons ? e.notRestoredReasonsTree.reasons.map(x => x.reason) : [])); });
const errors = []; page.on('console', c => { if (c.type() === 'error' && !/Failed to load resource/.test(c.text())) errors.push(c.text().slice(0, 160)); }); page.on('pageerror', e => errors.push('PAGEERR ' + e.message.slice(0, 160)));
await page.addInitScript(INIT);
await page.addInitScript(() => { window.__ps = []; window.addEventListener('pageshow', e => window.__ps.push(e.persisted)); window.addEventListener('pagehide', e => (window.__ph = (window.__ph || []).concat(e.persisted))); });
await page.goto(base + '/?bf=1', { waitUntil: 'load' });
await toView(page); await waitLive(page); await pick(page, 'technika', 'stuk'); await waitTech(page, 'stuk'); await settle(page, 800);
const before = await grab(page);
const res = { label, mode, base };
await page.goto(base + '/assets/css/vzornik-sterky.css', { waitUntil: 'load' }); await sleep(800);
await page.goBack({ waitUntil: 'commit' }).catch(() => { }); await sleep(2500);
res.persisted = await page.evaluate(() => (window.__ps ? window.__ps.slice() : 'stránka se načetla znovu'));
res.notRestoredReasons = reasons;
res.afterBack = await page.evaluate(() => { const q = document.querySelector('.tm-vz-stage'); const s = window.__vzornik && window.__vzornik.state; return { live: q.classList.contains('is-live'), static: document.querySelector('[data-vzornik]').classList.contains('vzornik--static'), tech: s && s.current && s.current.tech, ctxLost: [...document.querySelectorAll('canvas[data-vzornik-canvas],canvas[data-vzornik-detail]')].map(c => { try { return c.getContext('webgl').isContextLost(); } catch (e) { return 'chyba'; } }) }; });
await toView(page); await sleep(300);
try { await waitLive(page, 20000); await settle(page, 800, 30000); } catch (e) { res.waitLive = 'nezačal'; }
const after = await grab(page).catch(() => null);
const dp = await (await b.newContext()).newPage(); await dp.setContent('<html></html>');
res.sameImage = after ? { room: await diffPng(dp, before.room, after.room), loupe: await diffPng(dp, before.loupe, after.loupe) } : null;
await pick(page, 'technika', 'seta'); try { await waitTech(page, 'seta', 25000); await settle(page, 800, 30000); res.nextSelectionWorks = true; } catch (e) { res.nextSelectionWorks = false; }
res.errors = errors;
console.log(JSON.stringify(res, null, 1));
await b.close();
