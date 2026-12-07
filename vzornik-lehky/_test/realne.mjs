// Ověření bodů 1 až 3, ztráty kontextu a návratu tlačítkem Zpět na skutečné grafice (stejné scénáře jako maketa, navíc pixely).
// Použití: node realne.mjs <živá URL> <opravená URL> [gpu|sw] [--cache-port <URL pro bfcache s hlavičkou no-cache>]
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { chromium, launch, open, settle, pick, clickSel, toView, waitLive, waitTech, grab, diffPng, sleep } from './lib.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const [liveBase, fixBase, mode = 'gpu'] = process.argv.slice(2);
const b = await launch(mode);
const out = { mode, time: new Date().toISOString(), live: liveBase, fixed: fixBase, r: {} };
const dp = await (await b.newContext()).newPage(); await dp.setContent('<html></html>');
const loads = (p, n) => p.evaluate(x => Object.entries(window.__il).filter(([u]) => u.split('?')[0].endsWith(x)).reduce((s, [, c]) => s + c, 0), n);
const ups = (p, n, c) => p.evaluate(([x, k]) => window.__up.filter(u => u.name === x && (!k || u.ctx === k)).length, [n, c || null]);

for (const [rev, base] of [['zive', liveBase], ['opravena', fixBase]]) {
  const R = out.r[rev] = {};
  /* 1: rychlá volba během načítání betonu, požadavky v opačném pořadí */
  {
    const o = await open(b, base, {}); let release;
    const gate = new Promise(r => { release = r; });
    await o.page.route('**/assets/img/vzornik/beton-foto.webp*', async r => { await gate; await r.continue(); });
    await o.page.evaluate(() => { });
    await toView(o.page);
    await o.page.waitForFunction(() => window.__il && Object.keys(window.__il).some(u => /beton-foto/.test(u)), null, { timeout: 30000 });
    await sleep(600); await pick(o.page, 'technika', 'stuk');
    await o.page.waitForFunction(() => window.__vzornik.state.current && window.__vzornik.state.current.tech === 'stuk', null, { timeout: 60000 });
    await sleep(500); release(); await sleep(1500); await settle(o.page, 700);
    R.b1 = await o.page.evaluate(() => { const q = document.querySelector('.tm-vz-stage'); return { tech: window.__vzornik.state.current.tech, isLive: q.classList.contains('is-live'), opacity: getComputedStyle(document.querySelector('[data-vzornik-canvas]')).opacity, summary: document.querySelector('[data-vzornik-summary]').textContent.slice(0, 40), presents: window.__ev.filter(e => e.ctx === 'room' && e.cls === 'blit').length, draws: window.__ev.filter(e => e.ctx === 'room' && e.fbo && e.cls !== 'bake').length }; });
    R.b1.shot = await grab(o.page);
    await o.page.locator('[data-vzornik-stage]').screenshot({ path: path.join(HERE, 'vysledky', 'snimky', `b1-${rev}.png`) }).catch(() => { });
    await o.close();
  }
  /* 1 (kontrola obrazu): normální pořadí, štuk po načtení */
  {
    const o = await open(b, base, {}); await toView(o.page); await waitLive(o.page); await settle(o.page, 700);
    await pick(o.page, 'technika', 'stuk'); await waitTech(o.page, 'stuk'); await settle(o.page, 900);
    R.normalStuk = await grab(o.page); await o.close();
  }
  /* 2: obrázky podle URL, nahrání do kontextů, maska */
  {
    const o = await open(b, base, {}); await toView(o.page); await waitLive(o.page); await settle(o.page, 700);
    await o.page.evaluate(() => { window.__up.length = 0; for (const k of Object.keys(window.__il)) delete window.__il[k]; });
    await pick(o.page, 'technika', 'travertino'); await waitTech(o.page, 'travertino'); await settle(o.page, 700);
    await pick(o.page, 'provedeni', 'hladke'); await settle(o.page, 700); await pick(o.page, 'provedeni', 'jemne'); await settle(o.page, 700);
    R.b2 = { travLoads: await loads(o.page, 'travertino-foto.webp'), travUp: await ups(o.page, 'travertino-foto.webp'), travUpRoom: await ups(o.page, 'travertino-foto.webp', 'room'), travUpDet: await ups(o.page, 'travertino-foto.webp', 'detail') };
    await pick(o.page, 'technika', 'stuk'); await waitTech(o.page, 'stuk'); await settle(o.page, 700);
    await o.page.evaluate(() => { window.__up.length = 0; for (const k of Object.keys(window.__il)) delete window.__il[k]; });
    for (const k of ['vecer', 'noc', '']) { await clickSel(o.page, '[data-vz-light]'); await sleep(200); await settle(o.page, 600); }
    R.b2.maskLoads = await loads(o.page, 'obyvak-maska.webp'); R.b2.maskUp = await ups(o.page, 'obyvak-maska.webp');
    await pick(o.page, 'technika', 'beton'); await waitTech(o.page, 'beton'); await settle(o.page, 900);
    R.b2.betonZpet = await grab(o.page);
    R.b2.errors = o.errors; await o.close();
  }
  /* 3: pohyb nad travertinem */
  {
    const o = await open(b, base, {}); await toView(o.page); await waitLive(o.page); await settle(o.page, 700);
    await pick(o.page, 'technika', 'travertino'); await waitTech(o.page, 'travertino'); await settle(o.page, 900);
    const box = await (await o.page.$('[data-vzornik-stage]')).boundingBox();
    await o.page.mouse.move(box.x + 3, box.y + 3); await sleep(300); await settle(o.page, 500);
    const before = await grab(o.page);
    await o.page.evaluate(() => { window.__ev.length = 0; window.__m.start(); });
    for (let i = 0; i < 60; i++) { await o.page.mouse.move(box.x + box.width * (0.15 + 0.7 * i / 60), box.y + box.height * (0.3 + 0.3 * Math.sin(i / 8))); await sleep(16); }
    await sleep(500);
    R.b3 = await o.page.evaluate(() => ({ drawsDet: window.__ev.filter(e => e.ctx === 'detail' && e.cls !== 'bake').length, p95: (() => { const f = window.__m.stop().sort((a, b) => a - b); return f[Math.floor(f.length * .95)]; })() }));
    const after = await grab(o.page);
    R.b3.loupeVsBefore = await diffPng(dp, before.loupe, after.loupe); R.b3.roomVsBefore = await diffPng(dp, before.room, after.room);
    R.b3.after = after;
    // po přepnutí na marmorino pohyblivé světlo
    await pick(o.page, 'technika', 'marmorino'); await waitTech(o.page, 'marmorino'); await o.page.mouse.move(box.x + 3, box.y + 3); await sleep(300); await settle(o.page, 700);
    const m0 = await grab(o.page); await o.page.mouse.move(box.x + box.width * 0.85, box.y + box.height * 0.2, { steps: 12 }); await sleep(500); await settle(o.page, 500);
    const m1 = await grab(o.page); R.b3.marmorinoLightMoves = await diffPng(dp, m0.loupe, m1.loupe);
    await o.close();
  }
  /* 5: ztráta a obnova kontextu (skutečné WEBGL_lose_context) */
  {
    const o = await open(b, base, {}); await toView(o.page); await waitLive(o.page); await settle(o.page, 700);
    await pick(o.page, 'technika', 'marmorino'); await waitTech(o.page, 'marmorino'); await settle(o.page, 900);
    const before = await grab(o.page);
    await o.page.evaluate(() => { window.__lc = ['[data-vzornik-canvas]', '[data-vzornik-detail]'].map(sel => document.querySelector(sel).getContext('webgl').getExtension('WEBGL_lose_context')); window.__lc.forEach(x => x.loseContext()); });
    await sleep(500);
    R.b5 = { staticAfterLoss: await o.page.evaluate(() => document.querySelector('[data-vzornik]').classList.contains('vzornik--static')) };
    await o.page.evaluate(() => { window.__lc.forEach(x => x.restoreContext()); });
    try { await o.page.waitForFunction(() => !document.querySelector('[data-vzornik]').classList.contains('vzornik--static') && window.__vzornik.state.current && window.__vzornik.state.reveal >= 1, null, { timeout: 20000 }); R.b5.restored = true; } catch (e) { R.b5.restored = false; }
    await sleep(500); await settle(o.page, 900).catch(() => { });
    const after = await grab(o.page);
    R.b5.roomVsBefore = await diffPng(dp, before.room, after.room); R.b5.loupeVsBefore = await diffPng(dp, before.loupe, after.loupe);
    await pick(o.page, 'technika', 'seta'); try { await waitTech(o.page, 'seta', 20000); R.b5.nextOk = true; } catch (e) { R.b5.nextOk = false; }
    R.b5.errors = o.errors.slice(0, 3); await o.close();
  }
}
// porovnání obrazů
const dd = out.dd = {};
dd.b1_vs_normalni = {
  zive: await diffPng(dp, out.r.zive.b1.shot.room, out.r.zive.normalStuk.room),
  opravena: await diffPng(dp, out.r.opravena.b1.shot.room, out.r.opravena.normalStuk.room)
};
dd.stukNormal_zive_vs_opravena = await diffPng(dp, out.r.zive.normalStuk.room, out.r.opravena.normalStuk.room);
dd.betonZpet_zive_vs_opravena = await diffPng(dp, out.r.zive.b2.betonZpet.room, out.r.opravena.b2.betonZpet.room);
dd.trav_po_gestu_zive_vs_opravena = { room: await diffPng(dp, out.r.zive.b3.after.room, out.r.opravena.b3.after.room), loupe: await diffPng(dp, out.r.zive.b3.after.loupe, out.r.opravena.b3.after.loupe) };
for (const rev of ['zive', 'opravena']) { delete out.r[rev].b1.shot; delete out.r[rev].normalStuk; delete out.r[rev].b2.betonZpet; delete out.r[rev].b3.after; }
fs.mkdirSync(path.join(HERE, 'vysledky', 'snimky'), { recursive: true });
fs.writeFileSync(path.join(HERE, 'vysledky', `realne-${mode}.json`), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await b.close();
