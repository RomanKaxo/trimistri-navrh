// Společné pomůcky pro zkoušky na skutečné grafice: spuštění Chromia, přístrojové obalení WebGL (jen čte, nic nemění), snímání pláten.
import { createRequire } from 'module';
const require = createRequire('/home/roman/Projects/trimistri-app/');
export const { chromium } = require('playwright');
export const sleep = ms => new Promise(r => setTimeout(r, ms));

export const GPU_ARGS = ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=vulkan', '--enable-features=Vulkan'];
export const SW_ARGS = ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
export const launch = (mode = 'gpu', extra = {}) => chromium.launch(Object.assign({ headless: true, args: mode === 'gpu' ? GPU_ARGS : SW_ARGS }, extra));

/* Obalení WebGL: eviduje kreslení podle druhu programu (beze změny chování), nahrání obrázků a čas. */
export const INIT = () => {
  const ev = window.__ev = []; const up = window.__up = []; const al = window.__al = [];
  const src = new WeakMap(), psrc = new WeakMap(), pcls = new WeakMap();
  const cls = fs => (/uOrg/.test(fs) ? 'bake' : /uPrev/.test(fs) ? 'blit' : /uSample/.test(fs) ? 'trav' : /uPh0/.test(fs) ? 'beton' : /uT0/.test(fs) ? 'light' : 'other');
  const kind = cv => (cv.hasAttribute('data-vzornik-canvas') ? 'room' : cv.hasAttribute('data-vzornik-detail') ? 'detail' : 'other');
  const P = WebGLRenderingContext.prototype;
  const w = (n, f) => { const o = P[n]; P[n] = function (...a) { return f.call(this, o, a); }; };
  w('shaderSource', function (o, a) { src.set(a[0], a[1]); return o.apply(this, a); });
  w('attachShader', function (o, a) { const s = src.get(a[1]); if (s && /gl_Frag/.test(s)) { psrc.set(a[0], s); pcls.set(a[0], cls(s)); } return o.apply(this, a); });
  w('useProgram', function (o, a) { this.__c = pcls.get(a[0]); return o.apply(this, a); });
  w('bindFramebuffer', function (o, a) { this.__fbo = a[1]; return o.apply(this, a); });
  w('drawArrays', function (o, a) { const t = performance.now(); const r = o.apply(this, a); ev.push({ t, t1: performance.now(), ctx: kind(this.canvas), cls: this.__c || '?', fbo: !!this.__fbo, w: this.canvas.width }); return r; });
  w('readPixels', function (o, a) { const t = performance.now(); const r = o.apply(this, a); window.__rp = (window.__rp || 0) + (performance.now() - t); window.__rpn = (window.__rpn || 0) + 1; return r; });
  w('texImage2D', function (o, a) { if (a.length === 6 && a[5] && a[5].src) up.push({ ctx: kind(this.canvas), name: String(a[5].src).split('?')[0].split('/').pop(), t: performance.now() }); else if (a.length >= 9 && a[3] > 16) al.push(kind(this.canvas) + ':' + a[3] + 'x' + a[4]); return o.apply(this, a); });
  /* počet načtení obrázků podle URL (přiřazení Image.src) */
  const il = window.__il = {}; const sd = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  Object.defineProperty(HTMLImageElement.prototype, 'src', { configurable: true, enumerable: true, get() { return sd.get.call(this); }, set(v) { il[v] = (il[v] || 0) + 1; sd.set.call(this, v); } });
  /* snímky intervalů mezi snímky (rAF) */
  const raf = window.requestAnimationFrame.bind(window);
  const m = window.__m = { frames: [], on: false };
  m.start = () => { m.frames = []; m.on = true; let p = 0; const f = t => { if (!m.on) return; if (p) m.frames.push(t - p); p = t; raf(f); }; raf(f); };
  m.stop = () => { m.on = false; return m.frames; };
  window.__lastEv = () => (ev.length ? ev[ev.length - 1].t1 : 0);
};

/* nová stránka se zablokovanými cizími požadavky; volitelně omezení CPU a rozměry */
export async function open(browser, base, o = {}) {
  const W = o.w || 1440, H = o.h || 900, mobile = W < 700;
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: o.dpr || (mobile ? 2 : 1), hasTouch: mobile && !!o.touch, isMobile: mobile && !!o.touch });
  await ctx.route('**/*', r => { const u = new URL(r.request().url()); return u.hostname === '127.0.0.1' ? r.continue() : r.abort(); });
  const page = await ctx.newPage();
  const errors = []; page.on('console', c => { if (c.type() === 'error' && !/Failed to load resource/.test(c.text())) errors.push(c.text().slice(0, 200)); }); page.on('pageerror', e => errors.push('PAGEERR ' + e.message.slice(0, 200)));
  const miss = []; page.on('response', r => { if (r.status() >= 400 && new URL(r.url()).hostname === '127.0.0.1') miss.push(r.status() + ' ' + new URL(r.url()).pathname); });
  if (o.cpu > 1) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: o.cpu }); }
  await page.addInitScript(INIT);
  await page.goto(base + '/' + (o.query || '') + (o.query ? '&' : '?') + 'r=' + Math.random().toString(36).slice(2), { waitUntil: 'load' });
  return { ctx, page, errors, miss, close: () => ctx.close() };
}

/* klid: žádné nové kreslení po dobu ms a hotový přejezd hladítka */
export async function settle(page, ms = 600, timeout = 60000) {
  const t0 = Date.now(); let n = -1, since = Date.now();
  while (Date.now() - t0 < timeout) {
    const c = await page.evaluate(() => { const s = window.__vzornik && window.__vzornik.state; return window.__ev.length + ':' + (s && s.reveal < 1 ? 'a' : '') + (s && s.lightBusy ? 'l' : '') + (s && s.pending ? 'p' : ''); });
    if (c !== n) { n = c; since = Date.now(); } else if (Date.now() - since >= ms && !/[alp]$/.test(String(c))) return Date.now() - t0;
    await sleep(30);
  }
  throw new Error('klid nenastal');
}
export const pick = (page, name, value) => page.evaluate(([n, v]) => { const e = document.querySelector(`input[name="${n}"][value="${v}"]`); if (!e) throw new Error('chybí ' + n + '=' + v); e.click(); }, [name, value]);
export const clickSel = (page, sel) => page.evaluate(s => document.querySelector(s).click(), sel);
export const toView = page => page.evaluate(() => document.getElementById('vzornik').scrollIntoView({ block: 'start' }));
export const waitLive = (page, timeout = 90000) => page.waitForFunction(() => document.querySelector('.tm-vz-stage.is-live') && window.__vzornik.state.current && window.__vzornik.state.reveal >= 1, null, { timeout, polling: 30 });
export const waitTech = (page, t, timeout = 90000) => page.waitForFunction(x => window.__vzornik.state.current && window.__vzornik.state.current.tech === x, t, { timeout, polling: 30 });

/* snímek plátna místnosti a lupy (preserveDrawingBuffer je zapnuté) */
export const grab = page => page.evaluate(() => ({ room: document.querySelector('[data-vzornik-canvas]').toDataURL('image/png'), loupe: document.querySelector('[data-vzornik-detail]').toDataURL('image/png'), rw: document.querySelector('[data-vzornik-canvas]').width, lw: document.querySelector('[data-vzornik-detail]').width }));

/* porovnání dvou PNG (data URL) přímo ve stránce: nejvyšší rozdíl kanálu, počet odlišných bodů, střední rozdíl */
export async function diffPng(page, a, b) {
  return page.evaluate(async ([a, b]) => {
    const ld = u => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = u; });
    const [ia, ib] = await Promise.all([ld(a), ld(b)]);
    if (ia.width !== ib.width || ia.height !== ib.height) return { size: [ia.width + 'x' + ia.height, ib.width + 'x' + ib.height] };
    const px = i => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data; };
    const da = px(ia), db = px(ib); let max = 0, n0 = 0, n2 = 0, n8 = 0, sum = 0; const N = da.length / 4;
    for (let i = 0; i < da.length; i += 4) { let m = 0; for (let k = 0; k < 3; k++) { const d = Math.abs(da[i + k] - db[i + k]); if (d > m) m = d; sum += d; } if (m > max) max = m; if (m > 0) n0++; if (m > 2) n2++; if (m > 8) n8++; }
    return { w: ia.width, h: ia.height, max, diffPct: +(100 * n0 / N).toFixed(3), over2Pct: +(100 * n2 / N).toFixed(3), over8Pct: +(100 * n8 / N).toFixed(3), mean: +(sum / (3 * N)).toFixed(4) };
  }, [a, b]);
}
export const pct = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
export const med = a => pct(a, 0.5);
export const r1 = v => Math.round(v * 10) / 10;
