// Měření zátěže na skutečné grafice (nvidia-smi + GPU časovače + počty zdrojů). Jedna verze, jeden prohlížeč, hlídač přetížení.
// Použití: node zatez.mjs <URL> <štítek> <scénáře čárkou: klid,techniky,lupa,rychle,dlouhy> [--dpr 1] [--w 1440 --h 900] [--cpu 1] [--n 25 --gap 100 --rep 3] [--long 120]
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { settle, pick, toView, waitLive, waitTech, sleep, clickSel } from './lib.mjs';
import { sh, startMon, vramByPid, chromePids, rssMB, launchZ, openZ, BURST, makePlan } from './zatez-lib.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const A = process.argv.slice(2); const [base, label, scen = 'klid'] = A;
const opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : (A[i + 1] && !A[i + 1].startsWith('--') ? A[i + 1] : true); };
const DPR = +opt('dpr', 1), W = +opt('w', 1440), H = +opt('h', 900), CPU = +opt('cpu', 1), N = +opt('n', 25), GAP = +opt('gap', 100), REP = +opt('rep', 3), LONG = +opt('long', 120), STRES = +opt('stres', 300), TIMERS = opt('timers', '1') !== '0';
const COLD = !!opt('cold', false);
const b = await launchZ(COLD ? ['--disable-gpu-shader-disk-cache'] : [], COLD ? { __GL_SHADER_DISK_CACHE: '0', __GL_SHADER_DISK_CACHE_SKIP_CLEANUP: '1' } : {});
const root = +(sh('pgrep', ['-P', String(process.pid)]).split('\n')[0] || 0);
let abortWhy = null;
const mon = startMon({ onAbort: why => { abortWhy = why; console.log('!!! HLÍDAČ:', why, ', zabíjím prohlížeč'); try { process.kill(root, 'SIGKILL'); } catch (e) { /* už neběží */ } } });
const out = { label, base, scen, dpr: DPR, w: W, h: H, cpu: CPU, timers: TIMERS, time: new Date().toISOString(), r: {} };
const T = () => Date.now();
const gpuPids = () => chromePids(root);
const proc = () => { const ps = gpuPids(); const o = {}; for (const p of ps) { o[p.type] = (o[p.type] || 0) + rssMB(p.pid); } return o; };
const vram = () => { const ps = gpuPids().map(p => p.pid); return vramByPid(ps); };
const state = p => p.evaluate(() => window.__z.snap());
const rep = p => p.evaluate(() => window.__z.report());
const okRun = () => !abortWhy;
const base0 = async () => { await sleep(2500); return mon.sum(T() - 2400, T()); };

try {
  /* pozadí: zátěž grafiky bez prohlížeče (ostatní programy na tomto počítači) */
  out.baseline = await base0();
  const o = await openZ(b, base, { w: W, h: H, dpr: DPR, cpu: CPU, timers: TIMERS });
  const p = o.page; const R = out.r;
  const sample = async (ms, name, extra) => { const t0 = T(); const s0 = await state(p); await p.evaluate(() => window.__z.reset()); await sleep(ms); const s1 = await state(p); const t1 = T(); const gp = await rep(p); R[name] = Object.assign({ ms, gpuMon: mon.sum(t0, t1), rafReq: s1.rafReq, rafRun: s1.rafRun, draws: s1.draws, drawsTotal: Object.values(s1.draws).reduce((a, c) => a + c, 0), long: s1.long, rssMB: proc(), vram: vram(), res: s1.res, del: s1.del, gpu: gp.gpu }, extra || {}); return R[name]; };

  if (scen.includes('klid')) {
    await sleep(1500);
    await sample(6000, 'klid-nacteno-mimo-okno');
    await toView(p); await waitLive(p); await settle(p, 700, 90000);
    out.afterStart = await state(p); out.afterStartRep = await rep(p);
    await sample(10000, 'klid-v-okne');
    await p.evaluate(() => window.scrollTo(0, 0)); await sleep(500);
    await sample(8000, 'klid-mimo-okno-po-pouziti');
  } else { await toView(p); await waitLive(p); await settle(p, 700, 90000); out.afterStart = await state(p); }

  if (scen.includes('techniky') && okRun()) {
    const techs = ['stuk', 'marmorino', 'travertino', 'seta', 'encanto', 'magictouch', 'beton'];
    R.techniky = {};
    for (const t of techs) {
      await p.evaluate(() => window.__z.reset()); const s0 = await state(p); const t0 = T();
      await pick(p, 'technika', t); await waitTech(p, t, 90000); await settle(p, 800, 90000); await sleep(400);
      const s1 = await state(p); const g = await rep(p);
      R.techniky[t] = { gpu: g.gpu, latP95: g.latP95, latMax: g.latMax, gpuMon: mon.sum(t0, T()), cpu: mon.cpuSum(t0, T()), compiles: s1.compiles - s0.compiles, compileMs: s1.compileMs - s0.compileMs, compileList: s1.compileList.slice(s0.compileList.length), draws: s1.draws };
    }
    R.techniky.vram = vram(); R.techniky.res = (await state(p)).res;
  }

  if (scen.includes('lupa') && okRun()) {
    R.lupa = {};
    for (const t of ['marmorino', 'travertino', 'beton']) {
      await pick(p, 'technika', t); await waitTech(p, t, 90000); await settle(p, 800, 90000);
      const box = await (await p.$('[data-vzornik-stage]')).boundingBox();
      await p.evaluate(() => window.__z.reset()); const t0 = T(); const s0 = await state(p);
      for (let i = 0; i < 180; i++) { await p.mouse.move(box.x + box.width * (0.1 + 0.8 * ((i % 60) / 60)), box.y + box.height * (0.25 + 0.45 * Math.abs(Math.sin(i / 14)))); await sleep(16); }
      await sleep(300); const s1 = await state(p); const g = await rep(p);
      R.lupa[t] = { ms: T() - t0, gpuMon: mon.sum(t0, T()), drawsLoupe: Object.entries(s1.draws).filter(([k]) => k.startsWith('detail')).reduce((a, [, c]) => a + c, 0) - Object.entries(s0.draws).filter(([k]) => k.startsWith('detail')).reduce((a, [, c]) => a + c, 0), gpu: g.gpu, latP95: g.latP95 };
      await p.mouse.move(2, 2);
    }
  }

  if (scen.includes('rychle') && okRun()) {
    R.rychle = [];
    for (let k = 0; k < REP && okRun(); k++) {
      await settle(p, 700, 90000);
      const plan = makePlan(N, 11 + k);
      const g0 = await p.evaluate(() => (window.__vzornik.perf.gpuLog || []).length);
      await p.evaluate(() => window.__z.reset()); const s0 = await state(p); const pre = mon.sum(T() - 1500, T()); const v0 = vram();
      const t0 = T(); const burst = await p.evaluate(BURST, [plan, GAP]);
      const tb = T(); let drainMs = 0;
      /* konec dávky; čekání na vyprázdnění fronty = čas, dokud nepřijdou dokončené časovací dotazy */
      for (let i = 0; i < 400; i++) { const pend = await p.evaluate(() => window.__z.pend); if (!pend) break; await sleep(25); drainMs += 25; }
      const tdrain = T(); await settle(p, 900, 120000); const t2 = T();
      const s1 = await state(p); const g = await rep(p); const maxLat = await p.evaluate(() => window.__z.lat.reduce((m, x) => Math.max(m, x[1]), 0));
      const draws = {}; for (const [kk, v] of Object.entries(s1.draws)) draws[kk] = v;
      R.rychle.push({ rep: k, clicks: burst.n, skipped: burst.skipped, burstMs: Math.round(burst.t1 - burst.t0), handlerMsMax: Math.max(...burst.handlerMs), handlerMsAvg: +(burst.handlerMs.reduce((a, c) => a + c, 0) / burst.handlerMs.length).toFixed(1),
        gpuMonBurst: mon.sum(t0, tb), cpuBurst: mon.cpuSum(t0, t2), gpuMonDrain: mon.sum(tb, t2), gpuMonPre: pre, vramBefore: v0, vramAfter: vram(), draws, gpu: g.gpu, latP95: g.latP95, latMax: g.latMax, maxPend: s1.maxPend,
        drainMs, settleMs: t2 - tb, appGpu: await p.evaluate(g => { const l = (window.__vzornik.perf.gpuLog || []).slice(g); return { n: l.length, sum: +l.reduce((a, c) => a + c, 0).toFixed(1), max: Math.max(0, ...l), list: l.slice(0, 80) }; }, g0), compiles: s1.compiles - s0.compiles, compileMs: s1.compileMs - s0.compileMs, long: s1.long, res: s1.res, del: s1.del, rssMB: proc(), errors: o.errors.slice(), ctx: s1.ctx });
      await sleep(3500);
    }
  }

  if (scen.includes('dlouhy') && okRun()) {
    R.dlouhy = []; const t00 = T();
    for (let i = 0; i <= LONG / 10 && okRun(); i++) {
      const s = await state(p); R.dlouhy.push({ t: Math.round((T() - t00) / 1000), gpuMon: mon.sum(T() - 5000, T()), rafRun: s.rafRun, ctx: s.ctx, res: s.res, del: s.del, rssMB: proc(), vram: vram(), heap: await p.evaluate(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null) });
      await sleep(10000);
    }
  }

  if (scen.includes('stres') && okRun()) {
    /* zátěžový běh: série rychlých přepínání (12 kliknutí po 70 ms) každé 3 až 4 s po dobu --stres sekund, vzorek každých 10 s */
    R.stres = { series: [], bursts: 0, maxHandler: 0 }; const t00 = T(); let last = t00, k = 0;
    while (T() - t00 < STRES * 1000 && okRun()) {
      const burst = await p.evaluate(BURST, [makePlan(12, 500 + k++), 70]); R.stres.bursts++; R.stres.maxHandler = Math.max(R.stres.maxHandler, ...burst.handlerMs);
      await sleep(2500 + (k % 3) * 500);
      if (T() - last >= 10000) {
        last = T(); const s = await state(p);
        R.stres.series.push({ t: Math.round((T() - t00) / 1000), gpuMon: mon.sum(T() - 10000, T()), cpu: mon.cpuSum(T() - 10000, T()), res: s.res, del: s.del, rssMB: proc(), vram: vram(), ctx: s.ctx, long: s.long, heap: await p.evaluate(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null), errors: o.errors.length });
      }
    }
    await settle(p, 900, 120000).catch(() => { });
    R.stres.gpuLog = await p.evaluate(() => { const l = window.__vzornik.perf.gpuLog || []; return { n: l.length, avg: l.length ? +(l.reduce((a, c) => a + c, 0) / l.length).toFixed(1) : 0, max: Math.max(0, ...l) }; });
  }
  out.errors = o.errors; out.finalState = await state(p).catch(() => null);
  out.lite = await p.evaluate(() => ({ lite: window.__vzornik && window.__vzornik.state.lite, gpuLog: (window.__vzornik.perf.gpuLog || []).slice(0, 120) })).catch(() => null);
  await o.close();
} catch (e) { out.exception = String(e && e.message || e).slice(0, 400); console.log('CHYBA', out.exception); }
out.aborted = abortWhy; out.guard = mon.aborted;
mon.stop(); await b.close().catch(() => { });
const file = path.join(HERE, 'vysledky', 'zatez', `zatez-${label}.json`); fs.writeFileSync(file, JSON.stringify(out, null, 1));
console.log('OK', file, abortWhy ? 'PŘERUŠENO: ' + abortWhy : '');
process.exit(0);
