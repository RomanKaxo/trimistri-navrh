// Rozbor prvního výběru travertina (cold): kde se tráví čas od kliknutí po present(). Použití: node trav-cold.mjs <živá> <opravená> [runs] [cpu]
import { launch, open, settle, pick, toView, waitLive, waitTech, med, r1 } from './lib.mjs';
const [liveBase, fixBase, runs = '6', cpu = '1', TECH = 'travertino'] = process.argv.slice(2);
const b = await launch('gpu');
const T = () => {
  const L = window.__tl = []; const now = () => performance.now(); const P = WebGLRenderingContext.prototype;
  const w = (n, f) => { const o = P[n]; P[n] = function (...a) { const t = now(); const r = o.apply(this, a); L.push([n, this.canvas.hasAttribute('data-vzornik-detail') ? 'det' : 'room', t, now() - t]); return r; }; };
  ['texImage2D', 'linkProgram', 'compileShader', 'getProgramParameter', 'generateMipmap', 'drawArrays', 'useProgram'].forEach(w);
  const sd = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  Object.defineProperty(HTMLImageElement.prototype, 'src', { configurable: true, enumerable: true, get() { return sd.get.call(this); }, set(v) { const t = now(); L.push(['img-src', String(v).split('/').pop().split('?')[0], t, 0]); this.addEventListener('load', () => L.push(['img-load', String(v).split('/').pop().split('?')[0], now(), 0])); sd.set.call(this, v); } });
};
const res = { zive: [], opravena: [] };
for (let i = 0; i < +runs; i++) for (const [rev, base] of (i % 2 ? [['opravena', fixBase], ['zive', liveBase]] : [['zive', liveBase], ['opravena', fixBase]])) {
  const o = await open(b, base, { cpu: +cpu }); await o.page.addInitScript(T); await o.page.reload({ waitUntil: 'load' });
  await toView(o.page); await waitLive(o.page); await settle(o.page, 900);
  await o.page.evaluate(t => { window.__tl.length = 0; window.__ev.length = 0; window.__t0 = performance.now(); document.querySelector(`input[name="technika"][value="${t}"]`).click(); }, TECH);
  await waitTech(o.page, TECH); await settle(o.page, 900);
  const r = await o.page.evaluate(() => { const t0 = window.__t0, L = window.__tl; const first = (n, c) => L.find(x => x[0] === n && (!c || x[1] === c)); const pr = window.__ev.find(e => e.ctx === 'room' && e.cls === 'blit'), dr = window.__ev.find(e => e.ctx === 'room' && e.fbo && e.cls !== 'bake' && e.cls !== 'blit');
    const sum = (n, c, tmax) => L.filter(x => x[0] === n && (!c || x[1] === c) && x[2] < tmax).reduce((s, x) => s + x[3], 0);
    return { present: pr.t - t0, draw: dr.t - t0, imgSrc: (first('img-src', 'travertino-foto.webp') || [0, 0, t0])[2] - t0, imgLoad: (first('img-load', 'travertino-foto.webp') || [0, 0, t0])[2] - t0, upRoomDur: (L.find(x => x[0] === 'texImage2D' && x[1] === 'room' && x[3] > 1) || [0, 0, 0, 0])[3], upRoomAt: (L.find(x => x[0] === 'texImage2D' && x[1] === 'room' && x[3] > 1) || [0, 0, t0, 0])[2] - t0, compileBeforePresent: sum('linkProgram', null, pr.t) + sum('compileShader', null, pr.t) + sum('getProgramParameter', null, pr.t), upAll: L.filter(x => x[0] === 'texImage2D' && x[3] > 1).map(x => x[1] + '@' + Math.round(x[2] - t0) + ':' + x[3].toFixed(1)).join(' ') }; });
  res[rev].push(r); await o.close();
}
const f = a => r1(med(a));
for (const rev of ['zive', 'opravena']) { const a = res[rev]; console.log(rev.padEnd(9), 'present', f(a.map(x => x.present)), 'draw', f(a.map(x => x.draw)), 'imgSrc', f(a.map(x => x.imgSrc)), 'imgLoad', f(a.map(x => x.imgLoad)), 'upRoom@', f(a.map(x => x.upRoomAt)), 'dur', f(a.map(x => x.upRoomDur)), 'compile', f(a.map(x => x.compileBeforePresent))); }
console.log(JSON.stringify(res.zive[0]), '\n' + JSON.stringify(res.opravena[0]));
await b.close();
