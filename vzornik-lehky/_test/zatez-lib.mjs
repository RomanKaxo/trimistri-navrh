// Měření zátěže vzorníku na skutečné grafice: sledování nvidia-smi, přístrojové obalení WebGL (počty zdrojů, odhad paměti textur,
// GPU čas jednotlivých průchodů přes EXT_disjoint_timer_query, zpoždění fronty), hlídač, který při přetížení prohlížeč zabije.
// Obalení jen čte a měří, chování stránky nemění (časovací dotazy mírně přidávají práci, proto je lze vypnout: ?gt=0).
import { spawn, execFileSync } from 'child_process';
import fs from 'fs';
import { chromium, GPU_ARGS, sleep, INIT } from './lib.mjs';
export { sleep };

export const sh = (cmd, args) => { try { return execFileSync(cmd, args, { encoding: 'utf8', timeout: 8000 }); } catch (e) { return ''; } };

/* ---------- nvidia-smi: celková zátěž a paměť, po 200 ms; hlídač ---------- */
export function startMon({ vramLimit = 7200, ramLimitMB = 3500, satMs = 12000, cpuSatMs = 45000, onAbort } = {}) {
  const samples = []; let aborted = null, satSince = 0;
  const p = spawn('nvidia-smi', ['--query-gpu=utilization.gpu,utilization.memory,memory.used', '--format=csv,noheader,nounits', '-lms', '200']);
  let buf = '';
  p.stdout.on('data', d => {
    buf += d; let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!l) continue;
      const [u, um, m] = l.split(',').map(x => +x.trim()); const t = Date.now(); samples.push({ t, util: u, memUtil: um, mem: m });
      if (u >= 99) { if (!satSince) satSince = t; } else satSince = 0;
      if (!aborted && (m > vramLimit || (satSince && t - satSince > satMs))) { aborted = m > vramLimit ? 'VRAM ' + m + ' MiB' : 'GPU 99 % déle než ' + satMs + ' ms'; onAbort && onAbort(aborted); }
    }
  });
  const cpu = []; let prev = null, cpuSince = 0;
  const cpuT = setInterval(() => {
    const l = fs.readFileSync('/proc/stat', 'utf8').split('\n')[0].split(/\s+/).slice(1).map(Number); const tot = l.reduce((a, b) => a + b, 0), idle = l[3] + l[4];
    if (prev) { const dt = tot - prev.tot, di = idle - prev.idle; const busy = dt ? +(100 * (dt - di) / dt).toFixed(1) : 0; const t = Date.now(); cpu.push({ t, busy }); if (busy >= 90) { if (!cpuSince) cpuSince = t; } else cpuSince = 0; if (!aborted && cpuSince && t - cpuSince > cpuSatMs) { aborted = 'CPU nad 90 % déle než ' + cpuSatMs + ' ms'; onAbort && onAbort(aborted); } } prev = { tot, idle };
  }, 250);
  const ram = setInterval(() => {
    const mi = fs.readFileSync('/proc/meminfo', 'utf8'); const a = +/MemAvailable:\s+(\d+)/.exec(mi)[1] / 1024;
    if (!aborted && a < ramLimitMB) { aborted = 'RAM zbývá ' + Math.round(a) + ' MB'; onAbort && onAbort(aborted); }
  }, 500);
  return {
    samples, get aborted() { return aborted; },
    stop() { clearInterval(ram); clearInterval(cpuT); p.kill(); },
    cpuSum(t0, t1) { const c = cpu.filter(x => x.t >= t0 && x.t <= t1).map(x => x.busy); if (!c.length) return null; return { avg: +(c.reduce((a, b) => a + b, 0) / c.length).toFixed(1), max: Math.max(...c) }; },
    /* shrnutí intervalu [t0, t1] */
    sum(t0, t1) {
      const s = samples.filter(x => x.t >= t0 && x.t <= t1); if (!s.length) return null;
      const u = s.map(x => x.util).sort((a, b) => a - b), m = s.map(x => x.mem);
      return { n: s.length, utilAvg: +(u.reduce((a, b) => a + b, 0) / u.length).toFixed(1), utilMed: u[Math.floor(u.length / 2)], utilMax: u[u.length - 1], memMin: Math.min(...m), memMax: Math.max(...m), memLast: m[m.length - 1] };
    }
  };
}
/* paměť grafiky podle procesu (nvidia-smi -q -x), jen procesy z množiny pidů */
export function vramByPid(pids) {
  const x = sh('nvidia-smi', ['-q', '-x']); const out = {};
  for (const m of x.matchAll(/<process_info>[\s\S]*?<pid>(\d+)<\/pid>[\s\S]*?<used_memory>(\d+) MiB<\/used_memory>[\s\S]*?<\/process_info>/g)) if (pids.includes(+m[1])) out[m[1]] = +m[2];
  return out;
}
export function chromePids(rootPid) {
  const ps = sh('ps', ['-eo', 'pid,ppid,args']).split('\n').map(l => l.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/)).filter(Boolean).map(m => ({ pid: +m[1], ppid: +m[2], args: m[3] }));
  const kids = new Set([rootPid]); let ch = true;
  while (ch) { ch = false; for (const p of ps) if (!kids.has(p.pid) && kids.has(p.ppid)) { kids.add(p.pid); ch = true; } }
  return ps.filter(p => kids.has(p.pid)).map(p => ({ pid: p.pid, type: (/--type=([a-z-]+)/.exec(p.args) || [, 'browser'])[1] }));
}
export function rssMB(pid) { try { return Math.round(+/VmRSS:\s+(\d+)/.exec(fs.readFileSync(`/proc/${pid}/status`, 'utf8'))[1] / 1024); } catch (e) { return 0; } }

/* ---------- obalení WebGL ve stránce ---------- */
export const INIT_Z = (timers) => {
  const Z = window.__z = { rafReq: 0, rafRun: 0, ctx: 0, ctxList: [], res: { tex: 0, fbo: 0, prog: 0, shader: 0, buf: 0 }, del: { tex: 0, fbo: 0, prog: 0, shader: 0 }, draws: {}, compileMs: 0, compiles: 0, linkWait: 0, mip: 0, rp: 0, allocBytes: 0, q: [], pend: 0, long: [], gpuMs: {}, lat: [], timerOk: false, disjoint: 0, maxPend: 0 };
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = cb => { Z.rafReq++; return raf(t => { Z.rafRun++; cb(t); }); };
  try { new PerformanceObserver(l => l.getEntries().forEach(e => Z.long.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ entryTypes: ['longtask'] }); } catch (e) { /* bez longtask */ }
  const gc = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, ...r) { const c = gc.call(this, t, ...r); if (c && /webgl/.test(t) && !c.__z) { c.__z = 1; Z.ctx++; Z.ctxList.push(this.hasAttribute('data-vzornik-canvas') ? 'room' : this.hasAttribute('data-vzornik-detail') ? 'detail' : 'other'); } return c; };
  const kind = cv => (cv.hasAttribute('data-vzornik-canvas') ? 'room' : cv.hasAttribute('data-vzornik-detail') ? 'detail' : 'other');
  const P = WebGLRenderingContext.prototype;
  const w = (n, f) => { const o = P[n]; P[n] = function (...a) { return f.call(this, o, a); }; };
  const texInfo = new WeakMap(), bound = new WeakMap(), srcOf = new WeakMap(), cls = new WeakMap(), cur = new WeakMap(), fboOf = new WeakMap();
  const unit = c => (bound.get(c) || (bound.set(c, { u: 0, t: {} }), bound.get(c)));
  w('createTexture', function (o, a) { Z.res.tex++; const t = o.apply(this, a); texInfo.set(t, { w: 0, h: 0, mip: false, ctx: this }); return t; });
  w('deleteTexture', function (o, a) { Z.del.tex++; if (a[0]) texInfo.delete(a[0]); return o.apply(this, a); });
  w('createFramebuffer', function (o, a) { Z.res.fbo++; return o.apply(this, a); });
  w('deleteFramebuffer', function (o, a) { Z.del.fbo++; return o.apply(this, a); });
  w('createProgram', function (o, a) { Z.res.prog++; return o.apply(this, a); });
  w('deleteProgram', function (o, a) { Z.del.prog++; return o.apply(this, a); });
  w('createShader', function (o, a) { Z.res.shader++; return o.apply(this, a); });
  w('deleteShader', function (o, a) { Z.del.shader++; return o.apply(this, a); });
  w('createBuffer', function (o, a) { Z.res.buf++; return o.apply(this, a); });
  w('activeTexture', function (o, a) { unit(this).u = a[0] - 0x84C0; return o.apply(this, a); });
  w('bindTexture', function (o, a) { unit(this).t[unit(this).u] = a[1]; return o.apply(this, a); });
  w('texImage2D', function (o, a) {
    const t = unit(this).t[unit(this).u]; const i = t && texInfo.get(t);
    if (i) { let ww, hh; if (a.length >= 9) { ww = a[3]; hh = a[4]; } else { ww = a[5].naturalWidth || a[5].width; hh = a[5].naturalHeight || a[5].height; } if (a.length >= 9 && a[8] === null && ww * hh > 4096) Z.allocBytes += ww * hh * 4; i.w = ww; i.h = hh; }
    return o.apply(this, a);
  });
  w('generateMipmap', function (o, a) { Z.mip++; const t = unit(this).t[unit(this).u]; const i = t && texInfo.get(t); if (i) i.mip = true; return o.apply(this, a); });
  w('readPixels', function (o, a) { Z.rp++; return o.apply(this, a); });
  w('shaderSource', function (o, a) { srcOf.set(a[0], a[1]); return o.apply(this, a); });
  const cl = fs => (/uOrg/.test(fs) ? (/gl_FragData/.test(fs) ? 'bake-mrt' : 'bake') : /uPrev/.test(fs) ? 'blit' : /uSample/.test(fs) ? 'trav' : /uPh0/.test(fs) ? 'beton' : /uT0/.test(fs) ? 'light' : 'other');
  w('attachShader', function (o, a) { const s = srcOf.get(a[1]); if (s && /gl_Frag/.test(s)) cls.set(a[0], cl(s)); return o.apply(this, a); });
  w('useProgram', function (o, a) { cur.set(this, cls.get(a[0]) || '?'); return o.apply(this, a); });
  w('bindFramebuffer', function (o, a) { fboOf.set(this, a[1]); return o.apply(this, a); });
  w('linkProgram', function (o, a) { Z.compiles++; a[0].__t = performance.now(); return o.apply(this, a); });
  w('getProgramParameter', function (o, a) { const t = performance.now(); const r = o.apply(this, a); if (a[1] === this.LINK_STATUS && a[0].__t) { const d = performance.now() - a[0].__t; Z.compileMs += d; Z.linkWait += performance.now() - t; a[0].__t = 0; (Z.compileList = Z.compileList || []).push([Math.round(d), cls.get(a[0]) || '?', kind(this.canvas)]); } return r; });
  /* Stránka (lehká verze) měří vlastním časovacím dotazem celé pečení místnosti; dva aktivní dotazy naráz nejsou dovolené, proto se
     průchody stránkou již měřené přeskočí (jejich čas je ve vzornik.perf.gpuLog). */
  w('getExtension', function (o, a) {
    const e = o.apply(this, a);
    if (e && a[0] === 'EXT_disjoint_timer_query' && !e.__zp) {
      e.__zp = 1; const gl = this, b = e.beginQueryEXT.bind(e), en = e.endQueryEXT.bind(e); e.__b = b; e.__e = en;
      e.beginQueryEXT = (t, q) => { gl.__appQ = (gl.__appQ || 0) + 1; return b(t, q); };
      e.endQueryEXT = t => { gl.__appQ = Math.max(0, (gl.__appQ || 0) - 1); return en(t); };
    }
    return e;
  });
  /* GPU čas průchodů */
  w('drawArrays', function (o, a) {
    const k = kind(this.canvas) + ':' + (cur.get(this) || '?') + (fboOf.get(this) ? '>t' : '>c'); Z.draws[k] = (Z.draws[k] || 0) + 1;
    if (!timers) return o.apply(this, a);
    let ext = this.__tq; if (ext === undefined) ext = this.__tq = this.getExtension('EXT_disjoint_timer_query') || null;
    if (!ext || Z.pend > 400 || this.__appQ) return o.apply(this, a);
    Z.timerOk = true; const q = ext.createQueryEXT(); ext.__b(ext.TIME_ELAPSED_EXT, q); const r = o.apply(this, a); ext.__e(ext.TIME_ELAPSED_EXT);
    Z.q.push({ q, ext, gl: this, k, ts: performance.now() }); Z.pend++; if (Z.pend > Z.maxPend) Z.maxPend = Z.pend; return r;
  });
  const poll = () => {
    const now = performance.now();
    while (Z.q.length) {
      const e = Z.q[0]; const ok = e.ext.getQueryObjectEXT(e.q, e.ext.QUERY_RESULT_AVAILABLE_EXT); if (!ok) break;
      Z.q.shift(); Z.pend--; const dis = e.gl.getParameter(e.ext.GPU_DISJOINT_EXT); const ns = e.ext.getQueryObjectEXT(e.q, e.ext.QUERY_RESULT_EXT); e.ext.deleteQueryEXT(e.q);
      if (dis) { Z.disjoint++; continue; }
      const g = Z.gpuMs[e.k] = Z.gpuMs[e.k] || { n: 0, sum: 0, max: 0, list: [] }; const ms = ns / 1e6; g.n++; g.sum += ms; if (ms > g.max) g.max = ms; if (g.list.length < 200) g.list.push(+ms.toFixed(2));
      Z.lat.push([Math.round(e.ts), +(now - e.ts).toFixed(1), +ms.toFixed(2), e.k]);
    }
  };
  setInterval(poll, 8);
  /* odhad paměti textur živých v tomto okamžiku */
  Z.texBytes = () => 0;
  Z.snap = () => ({ rafReq: Z.rafReq, rafRun: Z.rafRun, ctx: Z.ctx, ctxList: Z.ctxList.slice(), res: { ...Z.res }, del: { ...Z.del }, draws: { ...Z.draws }, compiles: Z.compiles, compileMs: Math.round(Z.compileMs), compileList: (Z.compileList || []).slice(), mip: Z.mip, rp: Z.rp, allocMB: Math.round(Z.allocBytes / 1048576), pend: Z.pend, maxPend: Z.maxPend, disjoint: Z.disjoint, long: Z.long.length, t: performance.timeOrigin + performance.now() });
  Z.reset = () => { Z.draws = {}; Z.gpuMs = {}; Z.lat = []; Z.long = []; Z.maxPend = 0; Z.rafReq = 0; Z.rafRun = 0; };
  Z.report = () => {
    const g = {}; for (const [k, v] of Object.entries(Z.gpuMs)) g[k] = { n: v.n, avg: +(v.sum / v.n).toFixed(2), max: +v.max.toFixed(2), sum: +v.sum.toFixed(1) };
    const lat = Z.lat.map(x => x[1]).sort((a, b) => a - b);
    return { gpu: g, latP50: lat[Math.floor(lat.length * .5)] || 0, latP95: lat[Math.floor(lat.length * .95)] || 0, latMax: lat[lat.length - 1] || 0, nq: lat.length };
  };
};

export const launchZ = (extraArgs = [], env = {}) => chromium.launch({ headless: true, args: [...GPU_ARGS, ...extraArgs], env: { ...process.env, ...env } });

export async function openZ(browser, base, o = {}) {
  const W = o.w || 1440, H = o.h || 900;
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: o.dpr || 1 });
  await ctx.route('**/*', r => { const u = new URL(r.request().url()); return u.hostname === '127.0.0.1' ? r.continue() : r.abort(); });
  const page = await ctx.newPage();
  const errors = []; page.on('console', c => { if (c.type() === 'error' && !/Failed to load resource/.test(c.text())) errors.push(c.text().slice(0, 200)); }); page.on('pageerror', e => errors.push('PAGEERR ' + e.message.slice(0, 200)));
  if (o.cpu > 1) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: o.cpu }); }
  await page.addInitScript(INIT);
  await page.addInitScript(INIT_Z, o.timers !== false);
  await page.goto(base + '/?r=' + Math.random().toString(36).slice(2) + (o.query || ''), { waitUntil: 'load' });
  return { ctx, page, errors, close: () => ctx.close() };
}

/* série kliknutí ve stránce (skutečné click události, stejná cesta jako myš); vrací plán a časy */
export const BURST = ([plan, gap]) => new Promise(res => {
  const out = { n: 0, handlerMs: [], t0: performance.now(), skipped: 0 };
  const q = s => document.querySelector(s);
  const act = a => {
    let e = null;
    if (a.k === 'tech') e = q(`input[name="technika"][value="${a.v}"]`);
    else if (a.k === 'room') e = q(`input[name="mistnost"][value="${a.v}"]`);
    else if (a.k === 'shade') { const l = [...document.querySelectorAll(`.tm-vz-swatch[data-only="${a.t}"]`)].filter(x => !x.hidden); e = l.length ? l[a.i % l.length].querySelector('input') : null; }
    else if (a.k === 'light') e = q('[data-vz-light]');
    else if (a.k === 'view') e = q(`[data-vz-view="${a.d}"]`);
    else if (a.k === 'prov') e = q(`input[name="provedeni"][value="${a.v}"]`);
    if (!e || e.disabled || (e.closest && e.closest('label') && e.closest('label').hidden)) { out.skipped++; return; }
    const t = performance.now(); e.click(); out.handlerMs.push(+(performance.now() - t).toFixed(1)); out.n++;
  };
  let i = 0;
  const step = () => { if (i >= plan.length) { out.t1 = performance.now(); out.epoch = performance.timeOrigin + out.t0; out.epochEnd = performance.timeOrigin + out.t1; res(out); return; } act(plan[i++]); setTimeout(step, gap); };
  step();
});

/* deterministický plán rychlého přepínání */
export function makePlan(n, seed = 7) {
  let s = seed; const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  const techs = ['beton', 'stuk', 'marmorino', 'travertino', 'seta', 'encanto', 'magictouch'], rooms = ['obyvak', 'loznice', 'krb', 'kuchyn', 'koupelna'];
  const plan = []; let tech = 'beton';
  for (let i = 0; i < n; i++) {
    const x = r();
    if (x < 0.42) { tech = techs[Math.floor(r() * techs.length)]; plan.push({ k: 'tech', v: tech }); }
    else if (x < 0.66) plan.push({ k: 'shade', t: tech, i: Math.floor(r() * 12) });
    else if (x < 0.78) plan.push({ k: 'room', v: rooms[Math.floor(r() * 3)] }); /* jen místnosti, kde jsou všechny techniky */
    else if (x < 0.9) plan.push({ k: 'light' });
    else plan.push({ k: 'view', d: r() < 0.5 ? 1 : -1 });
  }
  return plan;
}
