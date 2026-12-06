// Měření výkonu vzorníku stěrek (headless Chromium + SwiftShader, volitelně omezení CPU).
// Použití: node bench.mjs <základní URL> <štítek> [--w 1440] [--h 900] [--cpu 4] [--vzperf] [--only load,idle,tech,shade,room,light,zoom,move,scroll] [--query "?x=1"]
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire('/home/roman/Projects/trimistri-app/');
const { chromium } = require('playwright');

const argv = process.argv.slice(2);
const base = argv[0], label = argv[1];
const opt = k => { const i = argv.indexOf('--' + k); return i < 0 ? null : (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true); };
const W = +(opt('w') || 1440), H = +(opt('h') || 900), CPU = +(opt('cpu') || 1);
const only = (opt('only') || 'load,idle,tech,shade,room,light,zoom,move,scroll').split(',');
const query = (opt('query') || '') + (opt('vzperf') ? ((opt('query') || '').includes('?') ? '&' : '?') + 'vzperf=1' : '');
const mobile = W < 700;

const INIT = () => {
  const m = window.__m = { long: [], loaf: [], gl: {}, clickT: 0, last: 0, firstDraw: 0, raf: 0, frames: [], sampling: false };
  const bump = (k, d, c) => { const g = m.gl[k] || (m.gl[k] = { n: 0, ms: 0, max: 0 }); g.n++; g.ms += d; if (d > g.max) g.max = d; m.last = performance.now(); };
  const wrap = (P, names) => names.forEach(n => { const o = P[n]; if (!o) return; P[n] = function (...a) { const t = performance.now(); const r = o.apply(this, a); const d = performance.now() - t; bump(n, d); if (n === 'readPixels') { (m.rpLog = m.rpLog || []).push([this.canvas.width + 'x' + this.canvas.height, Math.round(d)]); }
    if (n === 'drawArrays') { bump('draw@' + this.canvas.width + 'x' + this.canvas.height, 0); if (!m.firstDraw) m.firstDraw = t; } return r; }; });
  wrap(WebGLRenderingContext.prototype, Object.keys(WebGLRenderingContext.prototype).filter(k => { try { return typeof WebGLRenderingContext.prototype[k] === 'function'; } catch (e) { return false; } }));
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = cb => { m.raf++; return raf(cb); };
  m.reset = () => { m.rpLog = []; m.long = []; m.loaf = []; m.gl = {}; m.raf = 0; m.firstDraw = 0; m.clickT = performance.now(); m.frames = []; m.last = m.clickT; };
  m.startSampler = () => { m.sampling = true; m.frames = []; let p = 0; const f = t => { if (!m.sampling) return; if (p) m.frames.push(t - p); p = t; raf(f); }; raf(f); };
  m.stopSampler = () => { m.sampling = false; return m.frames; };
  try { new PerformanceObserver(l => l.getEntries().forEach(e => m.long.push({ s: e.startTime, d: e.duration }))).observe({ type: 'longtask', buffered: false }); } catch (e) { }
  try { new PerformanceObserver(l => l.getEntries().forEach(e => m.loaf.push({ s: e.startTime, d: e.duration, b: e.blockingDuration }))).observe({ type: 'long-animation-frame', buffered: false }); } catch (e) { }
  window.__quiet = ms => performance.now() - m.last > ms;
};

const pct = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const r1 = v => Math.round(v * 10) / 10;
const sumLong = l => l.reduce((s, e) => s + e.d, 0);

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=CalculateNativeWinOcclusion'] });
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: mobile ? 2 : 1, hasTouch: mobile, isMobile: mobile });
  await ctx.route('**/*', r => { const u = new URL(r.request().url()); if (u.hostname === '127.0.0.1') return r.continue(); return r.abort(); });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');
  if (CPU > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
  await page.addInitScript(INIT);
  const net = { n: 0, bytes: 0, byType: {} };
  page.on('requestfinished', async rq => { try { const s = await rq.sizes(); const b = s.responseBodySize + s.responseHeadersSize; net.n++; net.bytes += b; const t = rq.url().split('?')[0].split('.').pop(); net.byType[t] = (net.byType[t] || 0) + b; } catch (e) { } });
  const errors = []; page.on('console', c => { if (c.type() === 'error') errors.push(c.text().slice(0, 200)); }); page.on('pageerror', e => errors.push('PAGEERR ' + e.message.slice(0, 200)));
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
  const out = { label, base, W, H, CPU, query, only, time: new Date().toISOString(), errors };
  const url = base + '/' + query;

  const quiesce = async (pred, timeout = 120000) => {
    const t0 = Date.now();
    await page.waitForFunction(p => (!p || eval(p)) && window.__quiet(350), pred || '', { polling: 40, timeout });
    return Date.now() - t0;
  };
  const stateOk = tech => `(()=>{const s=window.__vzornik&&window.__vzornik.state;return s&&s.current&&s.reveal>=1&&!s.lightBusy&&!document.querySelector('.tm-vz-stage.is-loading')&&${tech}})()`;
  // jedna měřená akce: reset počitadel, akce, čekání na klid; vrací souhrn
  const act = async (name, fn, pred) => {
    await page.evaluate(() => { window.__m.reset(); window.__m.startSampler(); });
    const m0 = await metrics();
    await page.evaluate(fn);
    const wall = await quiesce(pred);
    const r = await page.evaluate(() => { const m = window.__m; const fr = m.stopSampler(); return { fr, long: m.long, loaf: m.loaf, gl: m.gl, rpLog: m.rpLog, raf: m.raf, firstDraw: m.firstDraw ? m.firstDraw - m.clickT : null, busy: m.last - m.clickT - 350 > 0 ? m.last - m.clickT : m.last - m.clickT, perf: window.__vzornik && JSON.parse(JSON.stringify(window.__vzornik.perf)) }; });
    const m1 = await metrics();
    const frs = r.fr.filter(x => x > 0);
    const glMs = Object.values(r.gl).reduce((s, g) => s + g.ms, 0);
    const res = {
      name, busyMs: r1(r.busy), firstDrawMs: r.firstDraw == null ? null : r1(r.firstDraw),
      long: r.long.length, longSumMs: r1(sumLong(r.long)), longMaxMs: r1(Math.max(0, ...r.long.map(e => e.d))),
      loafBlockMs: r1(r.loaf.reduce((s, e) => s + (e.b || 0), 0)),
      frames: frs.length, frameP50: r1(pct(frs, .5)), frameP95: r1(pct(frs, .95)), frameMax: r1(Math.max(0, ...frs)), over50: frs.filter(x => x > 50).length,
      draws: (r.gl.drawArrays || {}).n || 0, glCpuMs: r1(glMs), link: r.gl.linkProgram ? r1(r.gl.linkProgram.ms) : 0, linkStatus: r.gl.getProgramParameter ? r1(r.gl.getProgramParameter.ms) : 0,
      tex: r.gl.texImage2D ? r1(r.gl.texImage2D.ms) : 0, mip: r.gl.generateMipmap ? r1(r.gl.generateMipmap.ms) : 0, rp: r.gl.readPixels ? r1(r.gl.readPixels.ms) : 0,
      drawMsSum: r.gl.drawArrays ? r1(r.gl.drawArrays.ms) : 0, drawMsMax: r.gl.drawArrays ? r1(r.gl.drawArrays.max) : 0,
      raf: r.raf, taskMs: r1((m1.TaskDuration - m0.TaskDuration) * 1000), scriptMs: r1((m1.ScriptDuration - m0.ScriptDuration) * 1000), layoutMs: r1((m1.LayoutDuration - m0.LayoutDuration) * 1000), styleMs: r1((m1.RecalcStyleDuration - m0.RecalcStyleDuration) * 1000), layouts: m1.LayoutCount - m0.LayoutCount, styles: m1.RecalcStyleCount - m0.RecalcStyleCount,
      perf: r.perf ? { bake: r.perf.bake, light: r.perf.light, compile: r.perf.compile } : null,
      rpLog: r.rpLog,
      topGl: Object.entries(r.gl).filter(([k]) => !k.startsWith('draw@')).sort((a, b) => b[1].ms - a[1].ms).slice(0, 5).map(([k, v]) => k + ':' + v.n + 'x/' + r1(v.ms) + 'ms(max ' + r1(v.max) + ')')
    };
    out.actions = out.actions || []; out.actions.push(res);
    return res;
  };

  // ---------- načtení ----------
  const t0 = Date.now();
  await page.goto(url, { waitUntil: 'load' });
  out.loadMs = Date.now() - t0;
  await page.waitForTimeout(600);
  const pre = await metrics();
  out.preInit = { heapMB: r1(pre.JSHeapUsedSize / 1048576), nodes: pre.Nodes, net: JSON.parse(JSON.stringify(net)) };
  out.page = await page.evaluate(() => ({ cores: navigator.hardwareConcurrency, dpr: devicePixelRatio, stage: (() => { const r = document.querySelector('[data-vzornik-stage]').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })() }));

  if (only.includes('load') || true) {
    await page.evaluate(() => { window.__m.reset(); window.__m.startSampler(); });
    const m0 = await metrics(); const tn = Date.now();
    await page.evaluate(() => document.getElementById('vzornik').scrollIntoView({ block: 'start' }));
    const wall = await quiesce('window.__vzornik&&window.__vzornik.state.current&&window.__vzornik.state.reveal>=1&&document.querySelector(".tm-vz-stage.is-live")', 180000);
    const r = await page.evaluate(() => { const m = window.__m; const fr = m.stopSampler(); return { fr, long: m.long, loaf: m.loaf, gl: m.gl, perf: JSON.parse(JSON.stringify(window.__vzornik.perf)) }; });
    const m1 = await metrics(); const frs = r.fr;
    out.firstView = {
      wallMs: Date.now() - tn - 350, perf: r.perf, long: r.long.length, longSumMs: r1(sumLong(r.long)), longMaxMs: r1(Math.max(0, ...r.long.map(e => e.d))), loafBlockMs: r1(r.loaf.reduce((s, e) => s + (e.b || 0), 0)),
      frameP95: r1(pct(frs, .95)), frameMax: r1(Math.max(0, ...frs)), over50: frs.filter(x => x > 50).length, gl: Object.fromEntries(Object.entries(r.gl).map(([k, v]) => [k, { n: v.n, ms: r1(v.ms), max: r1(v.max) }])),
      taskMs: r1((m1.TaskDuration - m0.TaskDuration) * 1000), scriptMs: r1((m1.ScriptDuration - m0.ScriptDuration) * 1000), stageCanvas: await page.evaluate(() => [document.querySelector('[data-vzornik-canvas]').width, document.querySelector('[data-vzornik-canvas]').height, document.querySelector('[data-vzornik-detail]').width])
    };
    const m2 = await metrics();
    out.afterInit = { heapMB: r1(m2.JSHeapUsedSize / 1048576), nodes: m2.Nodes, net: JSON.parse(JSON.stringify(net)) };
  }

  // ---------- nečinnost ----------
  if (only.includes('idle')) {
    await page.evaluate(() => { window.__m.reset(); });
    const m0 = await metrics(); await page.waitForTimeout(5000); const m1 = await metrics();
    const r = await page.evaluate(() => ({ gl: window.__m.gl, raf: window.__m.raf, long: window.__m.long.length }));
    out.idle = { seconds: 5, draws: (r.gl.drawArrays || {}).n || 0, raf: r.raf, long: r.long, taskMs: r1((m1.TaskDuration - m0.TaskDuration) * 1000), scriptMs: r1((m1.ScriptDuration - m0.ScriptDuration) * 1000) };
  }

  const click = (sel) => `(()=>{const e=document.querySelector('${sel}'); if(!e) throw new Error('chybí ${sel}'); e.click();})()`;
  const techs = ['stuk', 'marmorino', 'travertino', 'seta', 'encanto', 'magictouch', 'beton'];
  // ---------- techniky ----------
  if (only.includes('tech')) for (const t of techs) await act('tech:' + t, click(`input[name="technika"][value="${t}"]`), stateOk(`window.__vzornik.state.current.tech==='${t}'`));
  // ---------- odstíny ----------
  if (only.includes('shade')) {
    for (const [t, idx] of [['marmorino', [2, 5, 9]], ['beton', [2, 5]], ['travertino', [1, 3]]]) {
      await act('toTech:' + t, click(`input[name="technika"][value="${t}"]`), stateOk(`window.__vzornik.state.current.tech==='${t}'`));
      for (const i of idx) await act(`shade:${t}#${i}`, `(()=>{const l=[...document.querySelectorAll('.tm-vz-swatch[data-only="${t}"]')].filter(x=>!x.hidden);const e=l[${i}].querySelector('input');window.__want=e.value;e.click();})()`, stateOk(`window.__vzornik.state.current.shade===window.__want`));
    }
  }
  // ---------- místnosti ----------
  if (only.includes('room')) {
    await act('toTech:marmorino', click('input[name="technika"][value="marmorino"]'), stateOk(`window.__vzornik.state.current.tech==='marmorino'`));
    for (const r of ['loznice', 'koupelna', 'krb', 'kuchyn', 'obyvak']) {
      await act('room:' + r, `(()=>{const e=document.querySelector('input[name="mistnost"][value="${r}"]');window.__wantRoom='${r}';e.click();})()`, stateOk(`window.__vzornik.state.current.room===window.__wantRoom`));
    }
  }
  // ---------- světlo a pohled ----------
  if (only.includes('light')) {
    for (const [n, sel, k, v] of [['light:vecer', '[data-vz-light]', 'light', 'vecer'], ['light:noc', '[data-vz-light]', 'light', 'noc'], ['light:den', '[data-vz-light]', 'light', ''], ['view:next', '[data-vz-view="1"]', 'view', 'zprava'], ['view:prev2', '[data-vz-view="-1"]', 'view', '']]) {
      await act(n, click(sel), stateOk(`window.__vzornik.state.current.${k}==='${v}'`));
    }
  }
  // ---------- přiblížení ----------
  if (only.includes('zoom')) {
    await act('zoom:on', click('[data-vzornik-zoom]'), stateOk(`document.querySelector('.tm-vz-stage').classList.contains('is-zoom')`));
    await act('zoom:off', click('[data-vzornik-zoom]'), stateOk(`!document.querySelector('.tm-vz-stage').classList.contains('is-zoom')`));
  }
  // ---------- pohyb myší nad náhledem (světlo v detailu) ----------
  if (only.includes('move')) {
    for (const t of ['beton', 'marmorino', 'travertino', 'encanto']) {
      await act('toTech:' + t, click(`input[name="technika"][value="${t}"]`), stateOk(`window.__vzornik.state.current.tech==='${t}'`));
      await page.evaluate(() => document.querySelector('[data-vzornik-stage]').scrollIntoView({ block: 'center' }));
      await page.waitForTimeout(400);
      const box = await (await page.$('[data-vzornik-stage]')).boundingBox();
      await page.evaluate(() => { window.__m.reset(); window.__m.startSampler(); window.__vzornik.perf.frames = 0; window.__vzornik.perf.frameMs = 0; });
      const m0 = await metrics(); const tm = Date.now();
      for (let i = 0; i < 60; i++) { await page.mouse.move(box.x + box.width * (0.15 + 0.7 * (i / 60)), box.y + box.height * (0.3 + 0.3 * Math.sin(i / 8))); await page.waitForTimeout(16); }
      await page.waitForTimeout(100);
      await quiesce('true');
      const r = await page.evaluate(() => { const m = window.__m; return { fr: m.stopSampler(), long: m.long, gl: m.gl, raf: m.raf, perf: JSON.parse(JSON.stringify(window.__vzornik.perf)) }; });
      const m1 = await metrics(); const frs = r.fr;
      (out.moves = out.moves || []).push({ tech: t, wallMs: Date.now() - tm - 350, draws: (r.gl.drawArrays || {}).n || 0, drawMsSum: r.gl.drawArrays ? r1(r.gl.drawArrays.ms) : 0, raf: r.raf, frameP50: r1(pct(frs, .5)), frameP95: r1(pct(frs, .95)), frameMax: r1(Math.max(0, ...frs)), over50: frs.filter(x => x > 50).length, long: r.long.length, longSumMs: r1(sumLong(r.long)), taskMs: r1((m1.TaskDuration - m0.TaskDuration) * 1000), detailFrames: r.perf.frames, detailMsPerFrame: r.perf.frames ? r1(r.perf.frameMs / r.perf.frames) : null });
    }
  }
  // ---------- nečinnost s kovovou úpravou travertina (dřív se prý překreslovalo pořád) ----------
  if (only.includes('idlemetal')) {
    await act('toTech:travertino', click('input[name="technika"][value="travertino"]'), stateOk(`window.__vzornik.state.current.tech==='travertino'`));
    await act('uprava:kov', click('input[name="uprava"][value="1"]'), stateOk(`window.__vzornik.state.current.fin&&window.__vzornik.state.current.fin[0]===1`));
    await page.evaluate(() => { window.__m.reset(); });
    const m0 = await metrics(); await page.waitForTimeout(4000); const m1 = await metrics();
    const r = await page.evaluate(() => ({ gl: window.__m.gl, raf: window.__m.raf, long: window.__m.long.length }));
    out.idleMetal = { seconds: 4, draws: (r.gl.drawArrays || {}).n || 0, raf: r.raf, long: r.long, taskMs: r1((m1.TaskDuration - m0.TaskDuration) * 1000) };
  }
  // ---------- scroll ----------
  if (only.includes('scroll')) {
    const run = async (name, y0, total, step) => {
      await page.evaluate(y => window.scrollTo(0, y), y0); await page.waitForTimeout(500);
      await page.mouse.move(W / 2, 60); // myš mimo náhled
      await page.evaluate(() => { window.__m.reset(); window.__m.startSampler(); });
      const m0 = await metrics(); const ts = Date.now();
      for (let y = 0; y < total; y += step) { await page.mouse.wheel(0, step); await page.waitForTimeout(16); }
      await page.waitForTimeout(300);
      const r = await page.evaluate(() => { const m = window.__m; return { fr: m.stopSampler(), long: m.long, gl: m.gl }; });
      const m1 = await metrics(); const frs = r.fr;
      (out.scroll = out.scroll || []).push({ name, wallMs: Date.now() - ts, frames: frs.length, frameP50: r1(pct(frs, .5)), frameP95: r1(pct(frs, .95)), frameMax: r1(Math.max(0, ...frs)), over50: frs.filter(x => x > 50).length, over100: frs.filter(x => x > 100).length, long: r.long.length, longSumMs: r1(sumLong(r.long)), draws: (r.gl.drawArrays || {}).n || 0, taskMs: r1((m1.TaskDuration - m0.TaskDuration) * 1000), layoutMs: r1((m1.LayoutDuration - m0.LayoutDuration) * 1000), styleMs: r1((m1.RecalcStyleDuration - m0.RecalcStyleDuration) * 1000), paintN: m1.LayoutCount - m0.LayoutCount });
    };
    const vz = await page.evaluate(() => Math.round(document.getElementById('vzornik').getBoundingClientRect().top + scrollY));
    await run('okolo vzorníku', Math.max(0, vz - 300), 2400, 80);
    await run('celá stránka nahoru', 0, 3000, 100);
  }
  const mf = await metrics();
  out.final = { heapMB: r1(mf.JSHeapUsedSize / 1048576), heapTotalMB: r1(mf.JSHeapTotalSize / 1048576), nodes: mf.Nodes, docs: mf.Documents, net: net, glContexts: await page.evaluate(() => document.querySelectorAll('canvas').length) };
  const file = process.env.OUT || `/tmp/claude-1000/s/229748347649/scratchpad/perf-results/${label}.json`;
  fs.mkdirSync(file.replace(/\/[^/]+$/, ''), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(out, null, 1));
  console.log('OK', file);
  await browser.close();
})().catch(e => { console.error('CHYBA', e); process.exit(1); });
