// Regresní testy vzorníku stěrek s maketou vykreslovače (_test/maketa.js), Playwright Chromium.
// Použití: node regrese.mjs <základní URL> <štítek> [--jen t1,t2,...]
// Každý test vrací kontroly {n, ok, info}; pro živou verzi se čeká, že testy z rozboru selžou (to je důkaz, že hlídají chybu).
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire('/home/roman/Projects/trimistri-app/');
const { chromium } = require('playwright');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const base = process.argv[2], label = process.argv[3] || 'beh';
const only = (process.argv.includes('--jen') ? process.argv[process.argv.indexOf('--jen') + 1] : '').split(',').filter(Boolean);
const MAKETA = fs.readFileSync(path.join(HERE, 'maketa.js'), 'utf8');

const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

async function open(cfg = {}, vp = { width: 1440, height: 900 }) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.dpr || 1 });
  await ctx.route('**/*', r => { const u = new URL(r.request().url()); return u.hostname === '127.0.0.1' ? r.continue() : r.abort(); });
  const page = await ctx.newPage();
  const logs = []; page.on('console', c => { if (c.type() === 'error' && !/Failed to load resource/.test(c.text())) logs.push(c.text().slice(0, 160)); }); page.on('pageerror', e => logs.push('PAGEERR ' + e.message.slice(0, 160)));
  const miss = []; page.on('response', r => { if (r.status() >= 400 && new URL(r.url()).hostname === '127.0.0.1') miss.push(r.status() + ' ' + new URL(r.url()).pathname); });
  await page.addInitScript(c => { window.__MK = c; }, cfg);
  await page.addInitScript(() => { window.createImageBitmap = undefined; window.__VZ_MAIN_GL = true; });
  await page.addInitScript(MAKETA);
  const gates = {};
  /* zdržení načtení souboru: gate(vzor) vrátí { release, fail }; požadavek čeká, dokud ho test nepustí */
  const gate = async pattern => {
    let rel, bad; const p = new Promise((res, rej) => { rel = res; bad = rej; });
    await page.route(pattern, async r => { try { await p; await r.continue(); } catch (e) { await r.abort().catch(() => { }); } });
    return { release: () => rel(), fail: () => bad(new Error('x')) };
  };
  const goto = async () => { await page.goto(base + '/?t=' + Math.random().toString(36).slice(2), { waitUntil: 'load' }); };
  const toView = () => page.evaluate(() => document.getElementById('vzornik').scrollIntoView({ block: 'start' }));
  const st = () => page.evaluate(() => { const s = window.__vzornik && window.__vzornik.state; const q = document.querySelector('.tm-vz-stage'); return { tech: s && s.current && s.current.tech, room: s && s.current && s.current.room, light: s && s.current && s.current.light, view: s && s.current && s.current.view, mixCol: s && s.current && s.current.mixCol, reveal: s && s.reveal, live: q.classList.contains('is-live'), loading: q.classList.contains('is-loading'), zoom: q.classList.contains('is-zoom'), stat: document.querySelector('[data-vzornik]').classList.contains('vzornik--static'), cw: document.querySelector('[data-vzornik-canvas]').width, ch: document.querySelector('[data-vzornik-canvas]').height, dw: document.querySelector('[data-vzornik-detail]').width, summary: document.querySelector('[data-vzornik-summary]').textContent, hasCur: !!(s && s.current) }; });
  const waitFor = (expr, timeout = 15000) => page.waitForFunction(expr, null, { timeout, polling: 25 });
  /* klid: žádná nová volání kreslení po dobu ms a hotové přejezdy */
  const quiet = async (ms = 500, timeout = 20000) => {
    const t0 = Date.now(); let n = -1, since = Date.now();
    while (Date.now() - t0 < timeout) {
      const c = await page.evaluate(() => window.__mk.events.length + ':' + (window.__vzornik.state.reveal < 1 ? 'a' : ''));
      if (c !== n) { n = c; since = Date.now(); } else if (Date.now() - since >= ms && !String(c).endsWith('a')) return;
      await sleep(40);
    }
    throw new Error('klid nenastal');
  };
  const pick = (name, value) => page.evaluate(([n, v]) => { const e = document.querySelector(`input[name="${n}"][value="${v}"]`); if (!e) throw new Error('chybí ' + n + '=' + v); e.click(); }, [name, value]);
  const click = sel => page.evaluate(s => document.querySelector(s).click(), sel);
  const mk = fn => page.evaluate(fn);
  return { ctx, page, logs, miss, gate, goto, toView, st, waitFor, quiet, pick, click, mk, close: () => ctx.close() };
}

const results = [];
async function T(id, title, fn) {
  if (only.length && !only.includes(id)) return;
  const checks = []; const chk = (n, ok, info) => checks.push({ n, ok: !!ok, info: info === undefined ? '' : info });
  const t0 = Date.now(); let crash = null;
  try { await fn(chk); } catch (e) { crash = String(e.message || e).slice(0, 300); chk('test doběhl', false, crash); }
  const ok = checks.every(c => c.ok);
  results.push({ id, title, ok, ms: Date.now() - t0, checks });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${id} ${title}`);
  checks.forEach(c => console.log(`   ${c.ok ? '+' : '-'} ${c.n}${c.info !== '' ? '  [' + (typeof c.info === 'string' ? c.info : JSON.stringify(c.info)) + ']' : ''}`));
}

/* ---------- 1a: start bez souběhu, stálé rozměry: přesně jedno vykreslení a jedno složení ---------- */
await T('b1a', 'Start bez souběhu: 1x draw a 1x present při stálých rozměrech', async chk => {
  const o = await open(); await o.goto(); await o.toView();
  await o.waitFor(`document.querySelector('.tm-vz-stage.is-live')`); await sleep(1200); await o.quiet(600);
  const s = await o.st(), c = await o.mk(() => ({ d: window.__mk.count('room', 'draw'), p: window.__mk.count('room', 'present'), b: window.__mk.count('room', 'bake') }));
  chk('plátno je odkryté (is-live)', s.live); chk('vybraný beton', s.tech === 'beton', s.tech);
  chk('room.draw přesně 1x', c.d === 1, c); chk('room.present přesně 1x', c.p === 1, c);
  const dims = await o.mk(() => [...new Set(window.__mk.events.filter(e => e.ctx === 'room').map(e => e.w + 'x' + e.h))]);
  chk('rozměry plátna při všech voláních stejné (stálé rozměry)', dims.length === 1, dims);
  chk('žádný požadovaný soubor nechybí (404)', o.miss.length === 0, o.miss);
  await o.close();
});

/* ---------- 1b: rychlá volba během načítání výchozího betonu, požadavky doběhnou v opačném pořadí ---------- */
await T('b1b', 'Štuk vybraný během načítání betonu: plátno odkryté, popis souhlasí, 1x draw a 1x present', async chk => {
  const o = await open();
  const g = await o.gate('**/assets/img/vzornik/beton-foto.webp*');
  await o.goto(); await o.toView();
  await o.waitFor(`window.__mk.loadsOf('obyvak.webp') > 0 && window.__mk.loadsOf('beton-foto.webp') > 0`);
  await sleep(500);
  await o.pick('technika', 'stuk');
  await o.waitFor(`window.__vzornik.state.current && window.__vzornik.state.current.tech === 'stuk'`);
  await sleep(300);
  g.release(); await sleep(900); await o.quiet(500);
  const s = await o.st(), c = await o.mk(() => ({ d: window.__mk.count('room', 'draw'), p: window.__mk.count('room', 'present') }));
  chk('aktuální volba je štuk', s.tech === 'stuk', s.tech);
  chk('plátno odkryté (is-live)', s.live);
  chk('popis souhlasí s výběrem (Benátský štuk)', /štuk/i.test(s.summary), s.summary);
  chk('nezůstalo načítání', !s.loading); chk('není statická náhrada', !s.stat);
  chk('room.draw přesně 1x (stálé rozměry)', c.d === 1, c); chk('room.present přesně 1x', c.p === 1, c);
  chk('v konzoli žádná chyba, žádný soubor nechybí', o.logs.length === 0 && o.miss.length === 0, [o.logs, o.miss]);
  await o.close();
});

/* ---------- 1c: vlastní barvy Marmorina nepřepíše starší rozpracovaná volba ---------- */
await T('b1c', 'Vlastní barvy Marmorina: zastaralý výsledek starší volby je zahozen', async chk => {
  const o = await open(); await o.goto(); await o.toView();
  await o.waitFor(`document.querySelector('.tm-vz-stage.is-live')`); await o.quiet(500);
  await o.pick('technika', 'marmorino'); await o.waitFor(`window.__vzornik.state.current && window.__vzornik.state.current.tech === 'marmorino'`); await o.quiet(400);
  await o.pick('kombinace', 'tyrkys'); await o.quiet(400);
  const g = await o.gate('**/assets/img/vzornik/loznice.webp*');
  await o.pick('mistnost', 'loznice'); await sleep(250); /* změna místnosti čeká na obrázek */
  await o.mk(() => { const p = document.querySelector('input[name="barva1"]'); p.value = '#112233'; p.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(400); g.release(); await sleep(800); await o.quiet(500);
  const s = await o.st();
  chk('poslední vybraná barva je vykreslená (#112233)', s.mixCol && s.mixCol[0] === '#112233', s.mixCol);
  chk('místnost je ložnice', s.room === 'loznice', s.room); chk('nezůstalo načítání', !s.loading); chk('není statická náhrada', !s.stat);
  await o.close();
});

/* ---------- 1d: opožděná chyba zastaralé volby nesmí shodit vzorník ---------- */
await T('b1d', 'Opožděná chyba starší volby neshodí vzorník do statické náhrady', async chk => {
  const o = await open(); await o.goto(); await o.toView();
  await o.waitFor(`document.querySelector('.tm-vz-stage.is-live')`); await o.quiet(500);
  const g = await o.gate('**/assets/img/vzornik/loznice.webp*');
  await o.pick('mistnost', 'loznice'); await sleep(300);
  await o.pick('mistnost', 'krb'); await o.waitFor(`window.__vzornik.state.current && window.__vzornik.state.current.room === 'krb'`); await o.quiet(400);
  g.fail(); await sleep(900);
  const s = await o.st();
  chk('zůstává krb a živé plátno', s.room === 'krb' && s.live, s.room); chk('není statická náhrada (vzornik--static)', !s.stat); chk('nezůstalo načítání', !s.loading);
  await o.close();
});

/* ---------- 2a: obrázky podle URL a limit 8 jednotek ---------- */
await T('b2a', 'Texturová jednotka 8 a sdílení načtených obrázků (limit 8 jednotek)', async chk => {
  const o = await open({ units: 8 }); await o.goto(); await o.toView();
  await o.waitFor(`document.querySelector('.tm-vz-stage.is-live')`); await o.quiet(500);
  await o.mk(() => window.__mk.reset());
  await o.pick('technika', 'travertino'); await o.waitFor(`window.__vzornik.state.current && window.__vzornik.state.current.tech === 'travertino'`); await o.quiet(500);
  await o.pick('provedeni', 'hladke'); await o.quiet(500);
  await o.pick('provedeni', 'jemne'); await o.quiet(500);
  const r = await o.mk(() => ({ loads: window.__mk.loadsOf('travertino-foto.webp'), up: window.__mk.uploadsOf('travertino-foto.webp'), upRoom: window.__mk.uploadsOf('travertino-foto.webp', 'room'), upDet: window.__mk.uploadsOf('travertino-foto.webp', 'detail'), errors: window.__mk.errors.slice(0, 4) }));
  chk('tři přípravy travertina: 1 načtení obrázku (dnes 6)', r.loads === 1, r.loads);
  chk('nahrání: 1x do místnosti a 1x do detailu (dnes 6)', r.upRoom === 1 && r.upDet === 1 && r.up === 2, [r.upRoom, r.upDet]);
  chk('limit 8 jednotek: žádná chyba jednotek textur', r.errors.length === 0, r.errors);
  await o.close();
});
await T('b2b', 'Beton, travertino, beton: správná fotografie na jednotce (limit 8)', async chk => {
  const o = await open({ units: 8 }); await o.goto(); await o.toView();
  await o.waitFor(`document.querySelector('.tm-vz-stage.is-live')`); await o.quiet(500);
  await o.pick('technika', 'travertino'); await o.waitFor(`window.__vzornik.state.current && window.__vzornik.state.current.tech === 'travertino'`); await o.quiet(500);
  await o.mk(() => { window.__mk.events.length = 0; });
  await o.pick('technika', 'beton'); await o.waitFor(`window.__vzornik.state.current && window.__vzornik.state.current.tech === 'beton'`); await o.quiet(700);
  const ev = await o.mk(() => window.__mk.events.filter(e => e.cls === 'beton' || e.cls === 'trav').map(e => ({ ctx: e.ctx, cls: e.cls, ph: e.samp.uPh0, sm: e.samp.uSample })));
  const err = await o.mk(() => window.__mk.errors.slice(0, 4));
  chk('po návratu na beton kreslí beton s fotografií betonu (místnost i detail)', ev.filter(e => e.cls === 'beton').length >= 2 && ev.filter(e => e.cls === 'beton').every(e => e.ph === 'beton-foto.webp'), ev);
  chk('limit 8 jednotek: žádná chyba jednotek textur', err.length === 0, err);
  await o.pick('technika', 'travertino'); await o.waitFor(`window.__vzornik.state.current && window.__vzornik.state.current.tech === 'travertino'`); await o.quiet(700);
  const ev2 = await o.mk(() => window.__mk.events.filter(e => e.cls === 'trav').slice(-4).map(e => ({ ctx: e.ctx, sm: e.samp.uSample, ph: e.samp.uPh0 })));
  chk('travertino kreslí s fotografií travertina', ev2.length > 0 && ev2.every(e => e.sm === 'travertino-foto.webp' && e.ph === 'travertino-foto.webp'), ev2);
  await o.close();
});
await T('b2c', 'Změna světla ponechá masku stejného pohledu; maska se při změně pohledu vymění', async chk => {
  const o = await open({ units: 32 }); await o.goto(); await o.toView();
  await o.waitFor(`document.querySelector('.tm-vz-stage.is-live')`); await o.quiet(500);
  await o.pick('technika', 'stuk'); await o.waitFor(`window.__vzornik.state.current && window.__vzornik.state.current.tech === 'stuk'`); await o.quiet(500);
  await o.mk(() => window.__mk.reset());
  await o.click('[data-vz-light]'); await o.waitFor(`window.__vzornik.state.current.light === 'vecer'`); await o.quiet(500);
  await o.click('[data-vz-light]'); await o.waitFor(`window.__vzornik.state.current.light === 'noc'`); await o.quiet(500);
  await o.click('[data-vz-light]'); await o.waitFor(`window.__vzornik.state.current.light === ''`); await o.quiet(500);
  const r = await o.mk(() => ({ maskLoads: window.__mk.loadsOf('obyvak-maska.webp'), maskUp: window.__mk.uploadsOf('obyvak-maska.webp', 'room'), plateUp: ['obyvak-vecer.webp', 'obyvak-noc.webp', 'obyvak.webp'].map(n => window.__mk.uploadsOf(n, 'room')) }));
  chk('maska stejného pohledu se při změně světla nenačítá znovu (dnes 2x)', r.maskLoads === 0, r);
  chk('maska se nenahrává znovu', r.maskUp === 0, r);
  chk('snímek světla se nahrál pro každé světlo', r.plateUp.every(n => n >= 1), r.plateUp);
  await o.click('[data-vz-view="1"]'); await o.waitFor(`window.__vzornik.state.current.view === 'zprava'`); await o.quiet(500);
  const m = await o.mk(() => window.__mk.events.filter(e => e.ctx === 'room' && (e.cls === 'light')).slice(-1).map(e => e.samp.uMask + '|' + e.samp.uPlate));
  chk('po změně pohledu je na jednotce nová maska a nový snímek', m[0] === 'obyvak-zprava-maska.webp|obyvak-zprava.webp', m);
  await o.close();
});

/* ---------- 3: pohyb ukazatele nad travertinem ---------- */
await T('b3', 'Pohyb nad travertinem nekreslí lupu; zoom posouvá; jiná technika má pohyblivé světlo', async chk => {
  const o = await open({ units: 32 }); await o.goto(); await o.toView();
  await o.waitFor(`document.querySelector('.tm-vz-stage.is-live')`); await o.quiet(500);
  await o.pick('technika', 'travertino'); await o.waitFor(`window.__vzornik.state.current && window.__vzornik.state.current.tech === 'travertino'`); await o.quiet(700);
  const box = await o.page.evaluate(() => { const r = document.querySelector('[data-vzornik-stage]').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  await o.mk(() => { window.__mk.events.length = 0; window.__mk.n.detail = {}; });
  for (let i = 0; i < 60; i++) { await o.page.mouse.move(box.x + box.w * (0.15 + 0.7 * i / 60), box.y + box.h * (0.3 + 0.3 * Math.sin(i / 8))); await sleep(16); }
  await sleep(400);
  const drawsTrav = await o.mk(() => window.__mk.count('detail', 'trav'));
  chk('počet vykreslení lupy při pohybu nad travertinem = 0 (dnes desítky)', drawsTrav === 0, drawsTrav);
  /* zoom: výřez se dál posouvá */
  await o.click('[data-vzornik-zoom]'); await sleep(200);
  await o.page.mouse.move(box.x + box.w * 0.2, box.y + box.h * 0.25); await sleep(60);
  const a = await o.page.evaluate(() => document.querySelector('[data-vzornik-canvas]').style.transformOrigin);
  await o.page.mouse.move(box.x + box.w * 0.8, box.y + box.h * 0.7); await sleep(60);
  const b = await o.page.evaluate(() => document.querySelector('[data-vzornik-canvas]').style.transformOrigin);
  chk('při zoomu se výřez posouvá s ukazatelem (transform-origin)', a !== b && /^2\d(\.\d+)?%/.test(a) && /^8\d(\.\d+)?%/.test(b), [a, b]);
  await o.click('[data-vzornik-zoom]'); await sleep(300); await o.quiet(500);
  /* jiná technika: světlo se hýbe */
  await o.pick('technika', 'marmorino'); await o.waitFor(`window.__vzornik.state.current && window.__vzornik.state.current.tech === 'marmorino'`); await o.quiet(700);
  await o.mk(() => { window.__mk.n.detail = {}; });
  for (let i = 0; i < 40; i++) { await o.page.mouse.move(box.x + box.w * (0.15 + 0.7 * i / 40), box.y + box.h * (0.3 + 0.3 * Math.sin(i / 6))); await sleep(16); }
  await sleep(400);
  const lightDraws = await o.mk(() => window.__mk.count('detail', 'draw'));
  chk('po přepnutí na marmorino se lupa při pohybu překresluje (pohyblivé světlo)', lightDraws >= 5, lightDraws);
  /* návrat na travertino a zpět na jinou techniku bez zbytečného kreslení */
  await o.pick('technika', 'travertino'); await o.waitFor(`window.__vzornik.state.current.tech === 'travertino'`); await o.quiet(700);
  await o.mk(() => { window.__mk.n.detail = {}; });
  for (let i = 0; i < 30; i++) { await o.page.mouse.move(box.x + box.w * (0.2 + 0.6 * i / 30), box.y + box.h * 0.5); await sleep(16); }
  await sleep(300);
  chk('opětovné travertino: pohyb opět nekreslí', (await o.mk(() => window.__mk.count('detail', 'trav'))) === 0);
  await o.close();
});

/* ---------- 4: pečení map jedním průchodem ---------- */
await T('b4a', 'Pečení map: s WEBGL_draw_buffers 1 průchod, rozměry map beze změny', async chk => {
  const o = await open({ units: 32, mrt: true }); await o.goto(); await o.toView();
  await o.waitFor(`document.querySelector('.tm-vz-stage.is-live')`); await o.quiet(500);
  await o.mk(() => window.__mk.reset());
  await o.pick('technika', 'marmorino'); await o.waitFor(`window.__vzornik.state.current && window.__vzornik.state.current.tech === 'marmorino'`); await o.quiet(700);
  const r = await o.mk(() => ({ roomBake: window.__mk.count('room', 'bake'), roomTargets: window.__mk.count('room', 'bakeTargets'), detBake: window.__mk.count('detail', 'bake'), detTargets: window.__mk.count('detail', 'bakeTargets'), allocs: window.__mk.allocs.filter(a => a.unit >= 3 && a.unit <= 5 && a.w > 1).map(a => a.ctx + ':' + a.w + 'x' + a.h), errors: window.__mk.errors.slice(0, 3) }));
  chk('místnost: 32 pruhů zapisuje 3 mapy', r.roomBake === 32 && r.roomTargets === 96, r);
  chk('detail: 32 pruhů zapisuje 3 mapy', r.detBake === 32 && r.detTargets === 96, r);
  chk('mapy mají stejné rozměry jako dřív (1024x512 místnost při tomto plátně, 512x512 detail)', r.allocs.join() === 'room:1024x512,room:1024x512,room:1024x512,detail:512x512,detail:512x512,detail:512x512', r.allocs);
  chk('bez chyb jednotek a zdrojů', r.errors.length === 0, r.errors);
  await o.close();
});
await T('b4b', 'Pečení map: bez rozšíření původní tři průchody', async chk => {
  const o = await open({ units: 32, mrt: false }); await o.goto(); await o.toView();
  await o.waitFor(`document.querySelector('.tm-vz-stage.is-live')`); await o.quiet(500);
  await o.mk(() => window.__mk.reset());
  await o.pick('technika', 'marmorino'); await o.waitFor(`window.__vzornik.state.current && window.__vzornik.state.current.tech === 'marmorino'`); await o.quiet(700);
  const r = await o.mk(() => ({ roomBake: window.__mk.count('room', 'bake'), detBake: window.__mk.count('detail', 'bake'), allocs: window.__mk.allocs.filter(a => a.unit >= 3 && a.unit <= 5 && a.w > 1).map(a => a.ctx + ':' + a.w + 'x' + a.h) }));
  chk('místnost 3 × 32 pruhů, detail 3 × 32 pruhů', r.roomBake === 96 && r.detBake === 96, r);
  chk('mapy mají stejné rozměry', r.allocs.join() === 'room:1024x512,room:1024x512,room:1024x512,detail:512x512,detail:512x512,detail:512x512', r.allocs);
  await o.close();
});
await T('b4c', 'Pečení map: když se program s více cíli nepřeloží, použijí se tři průchody', async chk => {
  const o = await open({ units: 32, mrt: true, mrtFail: true }); await o.goto(); await o.toView();
  await o.waitFor(`document.querySelector('.tm-vz-stage.is-live')`); await o.quiet(500);
  await o.mk(() => window.__mk.reset());
  await o.pick('technika', 'marmorino'); await o.waitFor(`window.__vzornik.state.current && window.__vzornik.state.current.tech === 'marmorino'`); await o.quiet(900);
  const r = await o.mk(() => ({ roomBake: window.__mk.count('room', 'bake'), detBake: window.__mk.count('detail', 'bake') })); const s = await o.st();
  chk('náhradní cesta: 3 × 32 pruhů v místnosti i v detailu', r.roomBake === 96 && r.detBake === 96, r);
  chk('marmorino je vykreslené, není statická náhrada', s.tech === 'marmorino' && !s.stat, s.stat);
  await o.close();
});

/* ---------- ztráta a obnova kontextu ---------- */
await T('b5', 'Ztráta a obnova WebGL kontextu: vzorník se vrátí s poslední volbou', async chk => {
  const o = await open({ units: 32 }); await o.goto(); await o.toView();
  await o.waitFor(`document.querySelector('.tm-vz-stage.is-live')`); await o.quiet(500);
  await o.pick('technika', 'stuk'); await o.waitFor(`window.__vzornik.state.current && window.__vzornik.state.current.tech === 'stuk'`); await o.quiet(600);
  await o.mk(() => { window.__mk.ctxs.forEach(c => c.getExtension('WEBGL_lose_context').loseContext()); });
  await sleep(300);
  const lostS = await o.st();
  chk('po ztrátě se ukáže statická náhrada', lostS.stat, lostS.stat);
  await o.mk(() => { window.__mk.reset(); window.__mk.ctxs.forEach(c => c.getExtension('WEBGL_lose_context').restoreContext()); });
  let back = true; try { await o.waitFor(`!document.querySelector('[data-vzornik]').classList.contains('vzornik--static') && window.__vzornik.state.current && window.__vzornik.state.reveal >= 1`, 8000); } catch (e) { back = false; }
  await sleep(600); await o.quiet(500);
  const s = await o.st(), r = await o.mk(() => ({ p: window.__mk.count('room', 'present'), err: window.__mk.errors.slice(0, 3) }));
  chk('po obnově zmizí statická náhrada a vzorník je živý', back && !s.stat && s.live, s);
  chk('vykreslená je poslední volba (štuk)', s.tech === 'stuk', s.tech);
  chk('po obnově se kreslí do nových zdrojů (žádné zdroje ze staré epochy)', r.p >= 1 && r.err.length === 0, r);
  await o.pick('technika', 'seta'); let sw = true; try { await o.waitFor(`window.__vzornik.state.current && window.__vzornik.state.current.tech === 'seta'`, 8000); } catch (e) { sw = false; }
  chk('další volba po obnově funguje', sw);
  await o.close();
});


/* ===== Lehká verze: plán vykreslování, předběžný překlad, konstanty v shaderu travertina, lehký režim ===== */
const burst = (o, techs, gap) => o.page.evaluate(([techs, gap]) => new Promise(res => { let i = 0; const f = () => { if (i >= techs.length) return res(); document.querySelector(`input[name="technika"][value="${techs[i++]}"]`).click(); setTimeout(f, gap); }; f(); }), [techs, gap]);
const idleState = o => o.waitFor(`window.__vzornik.state.current && !window.__vzornik.state.pending && window.__vzornik.state.reveal >= 1`, 20000);

await T('c1', 'Rychlé přepínání: vykreslí se jen poslední volba, mezistavy se nepečou ani nepřekládají', async chk => {
  const o = await open({ mrt: true }); await o.goto(); await o.toView();
  await o.waitFor(`document.querySelector('.tm-vz-stage.is-live')`); await o.quiet(600); await idleState(o);
  await o.mk(() => window.__mk.reset());
  await burst(o, ['stuk', 'marmorino', 'travertino', 'seta', 'encanto', 'magictouch', 'stuk', 'marmorino', 'seta'], 25);
  await o.waitFor(`window.__vzornik.state.current && window.__vzornik.state.current.tech === 'seta'`, 15000); await idleState(o); await o.quiet(600);
  const c = await o.mk(() => ({ bakes: window.__mk.count('room', 'bake'), draws: window.__mk.count('room', 'draw'), links: window.__mk.links.filter(l => l.ctx === 'room' && l.cls === 'bake').length, linksAll: window.__mk.links.length, trav: window.__mk.links.filter(l => l.cls === 'trav').length, err: window.__mk.errors.slice(0, 3) }));
  const s = await o.st();
  chk('vykreslená je poslední volba (seta)', s.tech === 'seta', s.tech);
  chk('9 kliknutí do 250 ms vyrobí nejvýš 3 pečení místnosti (dřív 9; nejvýš jedno za 110 ms)', c.bakes <= 3 * 32, c);
  chk('nepřeložily se programy všech mezistavů (nejvýš 3 programy pečení z 5 různých technik, travertino nic)', c.links <= 3 && c.trav === 0, c);
  chk('bez chyb zdrojů', c.err.length === 0, c.err);
  await o.close();
});

await T('c2', 'Jedna práce naráz: další pečení čeká na dokončení předchozího na grafice (časovací dotaz)', async chk => {
  const o = await open({ mrt: true, timer: true, gpuMs: 400 }); await o.goto(); await o.toView();
  await o.waitFor(`document.querySelector('.tm-vz-stage.is-live')`); await o.quiet(600); await idleState(o);
  await o.mk(() => window.__mk.reset());
  const techs = []; for (let i = 0; i < 24; i++) techs.push(['stuk', 'seta', 'encanto', 'magictouch', 'marmorino', 'beton'][i % 6]);
  const t0 = Date.now(); await burst(o, techs, 60); const dt = Date.now() - t0;
  await idleState(o); await o.quiet(700);
  await o.pick('technika','travertino'); await o.waitFor(`window.__vzornik.state.current.tech==='travertino'`);
  await o.pick('technika','beton'); await o.waitFor(`window.__vzornik.state.current.tech==='beton'`); await idleState(o);
  const d = await o.mk(() => window.__mk.events.filter(e => e.ctx === 'room' && e.fbo && (e.cls === 'light' || e.cls === 'beton')).map(e => Math.round(e.t)));
  const gaps = d.slice(1).map((t, i) => t - d[i]).filter(g => g > 20);
  chk('24 kliknutí za ' + dt + ' ms se vykreslí jen několikrát', d.length > 0 && d.length <= 4 * 3 + 3, { n: d.length });
  chk('mezi dvěma vykresleními je aspoň 350 ms (grafika dělala předchozí)', gaps.length >= 1 && Math.min(...gaps) >= 340, gaps);
  const s = await o.st(); chk('nakonec je vykreslená poslední volba (beton)', s.tech === 'beton', s.tech);
  await o.close();
});

await T('c3', 'Předběžný překlad: přejetí myší přes seznam technik nic nepřekládá, zastavení překládá jen tu jednu a jen v místnosti', async chk => {
  const o = await open({ mrt: true }); await o.goto(); await o.toView();
  await o.waitFor(`document.querySelector('.tm-vz-stage.is-live')`); await o.quiet(600); await idleState(o);
  await o.mk(() => window.__mk.reset());
  await o.mk(() => new Promise(res => { const l = [...document.querySelectorAll('input[name="technika"]')].map(i => i.closest('label')); let k = 0; const f = () => { if (k >= l.length) return res(); l[k].dispatchEvent(new PointerEvent('pointerenter', { bubbles: false })); setTimeout(() => { l[k].dispatchEvent(new PointerEvent('pointerleave')); k++; f(); }, 80); }; f(); }));
  await sleep(1800);
  const sweep = await o.mk(() => window.__mk.links.length);
  chk('přejetí přes všechny techniky (80 ms na každé) nic nepřeložilo', sweep === 0, sweep);
  await o.mk(() => { document.querySelector('input[name="technika"][value="encanto"]').closest('label').dispatchEvent(new PointerEvent('pointerenter')); });
  await sleep(2200);
  const stop = await o.mk(() => window.__mk.links.map(l => l.ctx + ':' + l.cls));
  chk('po zastavení se přeložilo jen pečení a světlo v místnosti (lupa až při výběru)', stop.length === 2 && stop.every(x => x.startsWith('room:')) && stop.includes('room:bake'), stop);
  await sleep(300); const again = await o.mk(() => window.__mk.links.length);
  chk('žádné další překlady', again === 2, again);
  await o.close();
});

await T('c4', 'Shader travertina: technika, přejezd a režim jsou konstanty (místnost 0, lupa 1)', async chk => {
  const o = await open({ mrt: true }); await o.goto(); await o.toView();
  await o.waitFor(`document.querySelector('.tm-vz-stage.is-live')`); await o.quiet(600);
  await o.mk(() => window.__mk.reset());
  await o.pick('technika', 'travertino'); await o.waitFor(`window.__vzornik.state.current && window.__vzornik.state.current.tech === 'travertino'`, 15000); await idleState(o); await o.quiet(600);
  const l = await o.mk(() => window.__mk.links.filter(x => x.cls === 'trav'));
  chk('travertino se přeložilo v místnosti i v lupě', l.length === 2, l);
  chk('technika, přejezd jsou konstanty', l.every(x => x.travConst), l);
  chk('místnost má režim 0, lupa režim 1', l.find(x => x.ctx === 'room') && l.find(x => x.ctx === 'room').modeConst === '0' && l.find(x => x.ctx === 'detail').modeConst === '1', l.map(x => x.ctx + x.modeConst));
  await o.close();
});

await T('c5', 'Lehký režim: vynucený i samočinný při pomalé grafice, menší plátno a pečení', async chk => {
  const base0 = base; /* vynucený */
  const o0 = await open({ mrt: true }, { width: 1440, height: 900, dpr: 2 }); await o0.goto(); await o0.toView(); await o0.waitFor(`document.querySelector('.tm-vz-stage.is-live')`); await o0.quiet(600);
  await o0.pick('technika', 'stuk'); await o0.waitFor(`window.__vzornik.state.current && window.__vzornik.state.current.tech === 'stuk'`); await o0.quiet(600);
  const n0 = await o0.mk(() => ({ cw: document.querySelector('[data-vzornik-canvas]').width, bake: (window.__mk.allocs.filter(a => a.ctx === 'room' && a.unit >= 3 && a.unit <= 5).slice(-1).map(a => a.ctx + ':' + a.w + 'x' + a.h)[0]) }));
  chk('bez lehkého režimu na DPR 2: plátno 1280 a pečení místnosti 2048x1024', n0.cw === 1280 && n0.bake === 'room:2048x1024', n0);
  await o0.close();
  const o = await open({ mrt: true }, { width: 1440, height: 900, dpr: 2 }); await o.page.goto(base0 + '/?vzlite=1&t=' + Math.random().toString(36).slice(2), { waitUntil: 'load' }); await o.toView();
  await o.waitFor(`document.querySelector('.tm-vz-stage.is-live')`); await o.quiet(600);
  await o.pick('technika', 'stuk'); await o.waitFor(`window.__vzornik.state.current && window.__vzornik.state.current.tech === 'stuk'`); await o.quiet(600);
  const a = await o.mk(() => ({ cw: document.querySelector('[data-vzornik-canvas]').width, lite: window.__vzornik.state.lite, bake: (window.__mk.allocs.filter(a => a.ctx === 'room' && a.unit >= 3 && a.unit <= 5).slice(-1).map(a => a.ctx + ':' + a.w + 'x' + a.h)[0]) }));
  chk('?vzlite=1: plátno 1024 px, pečení 1024x512, lehký režim zapnutý', a.cw === 1024 && a.lite && a.bake === 'room:1024x512', a);
  await o.close();
  /* samočinný: časovací dotaz hlásí 400 ms (nad 150 ms) */
  const o2 = await open({ mrt: true, timer: true, gpuMs: 400 }, { width: 1440, height: 900, dpr: 2 });
  await o2.goto(); await o2.toView(); await o2.waitFor(`document.querySelector('.tm-vz-stage.is-live')`); await o2.quiet(600); await idleState(o2);
  for (const t of ['stuk', 'seta', 'encanto', 'magictouch', 'marmorino', 'stuk', 'seta']) { await o2.pick('technika', t); await sleep(120); try { await idleState(o2); } catch (e) { } await sleep(500); }
  await sleep(800); await o2.quiet(600);
  const b2 = await o2.mk(() => ({ lite: window.__vzornik.state.lite, cls: document.querySelector('.tm-vz-stage').classList.contains('is-lite'), cw: document.querySelector('[data-vzornik-canvas]').width, gpu: window.__vzornik.perf.gpuLog.slice(0, 8), errs: window.__mk.errors.slice(0, 3) }));
  chk('po opakovaně pomalém vykreslení se zapne lehký režim', b2.lite && b2.cls, b2);
  chk('plátno se zmenšilo na 1024 px', b2.cw === 1024, b2.cw);
  chk('bez chyb zdrojů', b2.errs.length === 0, b2.errs);
  /* rychlá grafika: nezapne se */
  const o3 = await open({ mrt: true, timer: true, gpuMs: 8 }); await o3.goto(); await o3.toView(); await o3.waitFor(`document.querySelector('.tm-vz-stage.is-live')`); await o3.quiet(600); await idleState(o3);
  for (const t of ['stuk', 'seta', 'encanto', 'magictouch', 'marmorino', 'stuk', 'seta']) { await o3.pick('technika', t); await sleep(120); try { await idleState(o3); } catch (e) { } await sleep(300); }
  const c3 = await o3.mk(() => window.__vzornik.state.lite); chk('rychlá grafika lehký režim nezapne', c3 === false, c3);
  await o2.close(); await o3.close();
});


await T('c6', 'Překlady po jednom: dva shadery se nepřekládají zároveň a překlad zastaralé volby se vynechá', async chk => {
  const o = await open({ mrt: true, compileMs: 350 }); await o.goto(); await o.toView();
  await o.waitFor(`document.querySelector('.tm-vz-stage.is-live')`, 20000); await o.quiet(900); await idleState(o);
  await o.mk(() => window.__mk.reset());
  await burst(o, ['stuk', 'marmorino', 'seta', 'encanto', 'magictouch', 'stuk'], 450);
  await o.waitFor(`window.__vzornik.state.current && window.__vzornik.state.current.tech === 'stuk' && !window.__vzornik.state.pending`, 30000); await o.quiet(900);
  const sp = await o.mk(() => window.__mk.spans.slice().sort((a, b) => a.a - b.a).map(x => [Math.round(x.a), Math.round(x.b), x.ctx + ':' + x.cls]));
  let over = 0; for (let i = 1; i < sp.length; i++) if (sp[i][0] < sp[i - 1][1] - 15) over++;
  chk('překlady proběhly (aspoň 3)', sp.length >= 3, sp.length);
  chk('žádné dva překlady se nepřekrývají', over === 0, { over, sp });
  const s = await o.st(); chk('nakonec je vykreslená poslední volba (štuk)', s.tech === 'stuk' && s.live && !s.stat, s);
  await o.close();
});


await T('c7', 'Zastaralá příprava lupy (štuk, hned seta při překladu) lupu nevypne', async chk => {
  const o = await open({ mrt: true, compileMs: 350 }); await o.goto(); await o.toView();
  await o.waitFor(`document.querySelector('.tm-vz-stage.is-live')`, 20000); await o.quiet(900); await idleState(o);
  await o.mk(() => window.__mk.reset());
  await burst(o, ['stuk'], 0);
  await o.waitFor(`window.__vzornik.state.current && window.__vzornik.state.current.tech === 'stuk'`, 20000);
  await burst(o, ['seta'], 0);
  await o.waitFor(`window.__vzornik.state.current && window.__vzornik.state.current.tech === 'seta' && !window.__vzornik.state.pending`, 30000); await o.quiet(1200);
  const r = await o.mk(() => ({ hidden: document.querySelector('[data-vzornik-detail]').hidden, draws: window.__mk.count('detail', 'draw'), err: window.__mk.errors }));
  chk('lupa zůstala zapnutá', r.hidden === false, r);
  chk('lupa se vykreslila', r.draws >= 1, r);
  await o.close();
});

await T('c8', 'Nedokončená GPU práce: po 3 s zastaví další kreslení', async chk => {
  const o = await open({mrt:true,timer:true,gpuMs:0}); await o.goto(); await o.toView();
  await o.waitFor(`document.querySelector('.tm-vz-stage.is-live')`); await o.quiet(900); await idleState(o);
  await o.mk(() => { window.__mk.cfg.gpuMs=6000; window.__mk.reset(); });
  await o.pick('technika','stuk'); await o.waitFor(`window.__vzornik.state.current.tech==='stuk'`);
  await o.pick('technika','seta');
  await o.waitFor(`document.querySelector('[data-vzornik]').classList.contains('vzornik--static')`,10000);
  const r=await o.mk(()=>({draws:window.__mk.events.filter(e=>e.ctx==='room'&&e.fbo&&e.cls==='light').length,del:window.__mk.qDel}));
  chk('jen první světelný průchod, žádná práce navíc na zaneprázdněné GPU',r.draws===1,r);
  chk('dotaz uvolněn',r.del>=1,r);
  await o.close();
});

await T('c9', 'Zoom a změna velikosti nejdou mimo plán: když grafika pracuje, překreslení počká', async chk => {
  const o = await open({ mrt: true, timer: true, gpuMs: 0 }); await o.goto(); await o.toView();
  await o.waitFor(`document.querySelector('.tm-vz-stage.is-live')`, 20000); await o.quiet(900); await idleState(o);
  await o.mk(() => { window.__mk.cfg.gpuMs = 1500; window.__mk.reset(); });
  await burst(o, ['stuk'], 0); await o.waitFor(`window.__vzornik.state.current && window.__vzornik.state.current.tech === 'stuk'`, 20000);
  await o.mk(() => document.querySelector('[data-vzornik-zoom]').click());
  await sleep(400);
  const early = await o.mk(() => window.__mk.events.filter(e => e.ctx === 'room' && e.fbo && e.cls === 'light').length);
  chk('zoom hned po pečení nespustil druhý průchod, dokud grafika nedokončila první', early === 1, early);
  await o.waitFor(`window.__mk.events.filter(e => e.ctx === 'room' && e.fbo && e.cls === 'light').length >= 2`, 20000);
  const late = await o.mk(() => ({ n: window.__mk.events.filter(e => e.ctx === 'room' && e.fbo && e.cls === 'light').length, zoom: document.querySelector('.tm-vz-stage').classList.contains('is-zoom') }));
  chk('překreslení po zoomu nakonec proběhlo', late.n >= 2 && late.zoom, late);
  await o.mk(() => { window.__mk.cfg.gpuMs = 0; });
  await o.close();
});

await T('c10', 'Předběžný překlad opuštěné položky se vynechá (čeká za překladem lupy)', async chk => {
  const o = await open({ mrt: true, compileMs: 900 }); await o.goto(); await o.toView();
  await o.waitFor(`document.querySelector('.tm-vz-stage.is-live')`, 20000); await o.quiet(900); await idleState(o);
  await o.mk(() => window.__mk.reset());
  /* po vykreslení štuku se ještě 1,8 s překládá jeho lupa (brána obsazená); zastavení nad encantem (350 ms) předpřeklad zařadí, odchod ho má zrušit */
  await o.mk(() => { document.querySelector('input[name="technika"][value="stuk"]').click(); });
  await o.waitFor(`window.__vzornik.state.current && window.__vzornik.state.current.tech === 'stuk' && !window.__vzornik.state.pending`, 30000);
  await o.mk(() => new Promise(res => { const l = document.querySelector('input[name="technika"][value="encanto"]').closest('label'); l.dispatchEvent(new PointerEvent('pointerenter')); setTimeout(() => { l.dispatchEvent(new PointerEvent('pointerleave')); res(); }, 700); }));
  await sleep(5000);
  const l = await o.mk(() => window.__mk.links.map(x => x.ctx + ':' + x.cls));
  chk('encanto se nepřeložilo (jediné pečení v místnosti je štuk)', l.filter(x => x.startsWith('room:bake')).length === 1, l);
  await o.close();
});

await T('d1','Návrat k technice a odstínu použije cache bez pečení',async chk=>{
 const o=await open({mrt:true});await o.goto();await o.toView();await o.waitFor(`document.querySelector('.tm-vz-stage.is-live')`);await o.quiet(300);
 for(const t of ['stuk','marmorino','stuk']){await o.pick('technika',t);await o.waitFor(`window.__vzornik.state.current.tech==='${t}'`);await idleState(o);await o.quiet(150);}
 await o.mk(()=>window.__mk.reset());
 await o.pick('technika','marmorino');await o.waitFor(`window.__vzornik.state.current.tech==='marmorino'`);await idleState(o);await o.quiet(200);
 const r=await o.mk(()=>({room:__mk.count('room','bake'),detail:__mk.count('detail','bake'),cache:__vzornik.perf.cache,err:__mk.errors}));
 chk('0 nových pruhů v místnosti i detailu',r.room===0&&r.detail===0,r);chk('alespoň 4 cache hity',r.cache.hits>=4,r.cache);chk('bez chyby zdrojů',!r.err.length,r.err);await o.close();
});
await T('d2','Změna světla a pohledu nepeče mapy',async chk=>{
 const o=await open({mrt:true});await o.goto();await o.toView();await o.waitFor(`document.querySelector('.tm-vz-stage.is-live')`);await o.quiet(300);
 await o.pick('technika','stuk');await o.waitFor(`window.__vzornik.state.current.tech==='stuk'`);await idleState(o);await o.quiet(150);await o.mk(()=>__mk.reset());
 await o.click('[data-vz-light]');await o.waitFor(`window.__vzornik.state.current.light==='vecer'`);await idleState(o);await o.quiet(150);
 await o.click('[data-vz-view="1"]');await o.waitFor(`window.__vzornik.state.current.view==='zprava'`);await idleState(o);await o.quiet(150);
 const r=await o.mk(()=>({bake:__mk.count('room','bake')+__mk.count('detail','bake'),rp:__mk.readPixels||0}));
 chk('žádné pečení ani readPixels',r.bake===0&&r.rp===0,r);await o.close();
});
await T('d3','Nedokončené mapy se při nové volbě zahodí',async chk=>{
 const o=await open({mrt:true});await o.goto();await o.toView();await o.waitFor(`document.querySelector('.tm-vz-stage.is-live')`);await o.quiet(300);await o.mk(()=>__mk.reset());
 await o.pick('technika','marmorino');await o.waitFor(`window.__mk.count('room','bake')>=4`);
 await o.pick('technika','travertino');await o.waitFor(`window.__vzornik.state.current.tech==='travertino'`);await idleState(o);await o.quiet(150);
 const r=await o.mk(()=>({bake:__mk.count('room','bake'),err:__mk.errors,stat:document.querySelector('[data-vzornik]').classList.contains('vzornik--static')}));
 chk('pečení skončilo před 32. pruhem',r.bake>=4&&r.bake<32,r);chk('bez chyby a statické náhrady',!r.stat&&!r.err.length,r);await o.close();
});
await T('d4','Cache průběžně uvolňuje staré mapy',async chk=>{
 const o=await open({mrt:true});await o.goto();await o.toView();await o.waitFor(`document.querySelector('.tm-vz-stage.is-live')`);await o.quiet(300);
 for(const t of ['stuk','marmorino','seta','encanto','magictouch','stuk']){await o.pick('technika',t);await o.waitFor(`window.__vzornik.state.current.tech==='${t}'`);await idleState(o);await o.quiet(150);}
 const r=await o.mk(()=>({cache:__vzornik.perf.cache,err:__mk.errors}));chk('proběhlo uvolnění nejméně jedné staré sady',r.cache.evictions>=1,r.cache);chk('bez chyby zdrojů',!r.err.length,r.err);await o.close();
});

await T('d5','Každý pruh čeká na skutečné dokončení předchozího',async chk=>{
 const o=await open({mrt:true,timer:true,gpuMs:0,tileGpuMs:120});await o.goto();await o.toView();await o.waitFor(`document.querySelector('.tm-vz-stage.is-live')`);await o.quiet(300);await o.mk(()=>__mk.reset());
 await o.pick('technika','marmorino');await o.waitFor(`window.__mk.count('room','bake')>=4`);await o.pick('technika','beton');await idleState(o);await o.quiet(200);
 const t=await o.mk(()=>__mk.events.filter(e=>e.ctx==='room'&&e.cls==='bake').map(e=>e.t));
 const gaps=t.slice(1).map((v,i)=>v-t[i]);chk('aspoň 4 pruhy a mezi každými >= 110 ms',t.length>=4&&gaps.every(x=>x>=110),gaps);chk('zbytek starého pečení se zrušil',t.length<32,t.length);await o.close();
});
await T('d6','Pruh visící na GPU zastaví další pečení po limitu',async chk=>{
 const o=await open({mrt:true,timer:true,gpuMs:0,tileGpuMs:6000});await o.goto();await o.toView();await o.waitFor(`document.querySelector('.tm-vz-stage.is-live')`);await o.quiet(300);await o.mk(()=>__mk.reset());
 await o.pick('technika','marmorino');await o.waitFor(`document.querySelector('[data-vzornik]').classList.contains('vzornik--static')`,10000);
 const r=await o.mk(()=>({room:__mk.count('room','bake'),detail:__mk.count('detail','bake')}));chk('odeslán pouze jeden pruh, lupa nezačala',r.room===1&&r.detail===0,r);await o.close();
});

await browser.close();
const outDir = path.join(HERE, 'vysledky'); fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, `regrese-${label}.json`), JSON.stringify({ label, base, time: new Date().toISOString(), results }, null, 1));
const bad = results.filter(r => !r.ok);
console.log(`\n${results.length - bad.length}/${results.length} testů prošlo (${label})`);
process.exit(bad.length ? 1 : 0);
