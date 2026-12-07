/* Měření vzorníku na cizím zařízení (notebook s integrovanou grafikou, Android, iPhone Safari).
   Načítá se jen přes server _test/serve.py na adrese /?kuba=1[&rev=zive|opravena][&vzperf=1]; do produkčního webu se nenasazuje.
   Po stisknutí tlačítka projde stejný scénář jako _test/merit.mjs: čas od kliknutí po present(), intervaly snímků při pohybu ukazatele. */
(() => {
  const ev = [], q = new URLSearchParams(location.search);
  const cls = fs => (/uOrg/.test(fs) ? 'bake' : /uPrev/.test(fs) ? 'blit' : /uSample/.test(fs) ? 'trav' : /uPh0/.test(fs) ? 'beton' : /uT0/.test(fs) ? 'light' : 'other');
  const kind = cv => (cv.hasAttribute('data-vzornik-canvas') ? 'room' : cv.hasAttribute('data-vzornik-detail') ? 'detail' : 'other');
  const src = new WeakMap(), pcls = new WeakMap(), P = WebGLRenderingContext.prototype;
  const w = (n, f) => { const o = P[n]; P[n] = function (...a) { return f.call(this, o, a); }; };
  w('shaderSource', function (o, a) { src.set(a[0], a[1]); return o.apply(this, a); });
  w('attachShader', function (o, a) { const s = src.get(a[1]); if (s && /gl_Frag/.test(s)) pcls.set(a[0], cls(s)); return o.apply(this, a); });
  w('useProgram', function (o, a) { this.__c = pcls.get(a[0]); return o.apply(this, a); });
  w('bindFramebuffer', function (o, a) { this.__fbo = a[1]; return o.apply(this, a); });
  w('drawArrays', function (o, a) { const t = performance.now(); const r = o.apply(this, a); ev.push({ t, ctx: kind(this.canvas), cls: this.__c || '?', fbo: !!this.__fbo }); return r; });
  const sleep = ms => new Promise(r => setTimeout(r, ms)), raf = () => new Promise(r => requestAnimationFrame(r));
  const pct = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
  const med = a => pct(a, .5), f1 = v => (Math.round(v * 10) / 10);
  let box, log, btn;
  const say = t => { log.textContent += t + '\n'; log.scrollTop = log.scrollHeight; };
  addEventListener('DOMContentLoaded', () => {
    box = document.createElement('div'); box.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99999;background:#000d;color:#fff;font:13px/1.35 monospace;padding:8px;max-height:45vh;display:flex;flex-direction:column;gap:6px';
    btn = document.createElement('button'); btn.textContent = 'Spustit měření (asi minuta, nehýbejte stránkou)'; btn.style.cssText = 'font:inherit;padding:10px;background:#b98b38;color:#000;border:0;border-radius:4px';
    log = document.createElement('pre'); log.style.cssText = 'margin:0;overflow:auto;white-space:pre-wrap;flex:1';
    box.append(btn, log); document.body.append(box);
    let g = null; try { g = document.createElement('canvas').getContext('webgl'); } catch (e) { }
    const x = g && g.getExtension('WEBGL_debug_renderer_info');
    say('verze: ' + (q.get('rev') === 'zive' ? 'ŽIVÁ' : 'OPRAVENÁ') + (q.get('vzperf') ? ' + vzperf (synchronní čekání na grafiku)' : ''));
    say('GL: ' + (g ? (x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'ano, bez názvu') : 'NEJDE') + ' | jednotek textur ' + (g ? g.getParameter(g.MAX_TEXTURE_IMAGE_UNITS) : '-') + ' | draw_buffers ' + !!(g && g.getExtension('WEBGL_draw_buffers')));
    say('jader ' + navigator.hardwareConcurrency + ' | RAM ' + (navigator.deviceMemory || '?') + ' | dpr ' + devicePixelRatio + ' | okno ' + innerWidth + 'x' + innerHeight);
    say(navigator.userAgent);
    btn.addEventListener('click', () => run().catch(e => say('CHYBA ' + (e && e.message || e))));
  });
  const settle = async (ms = 600, max = 120000) => { const t0 = performance.now(); let n = -1, since = performance.now(); while (performance.now() - t0 < max) { const s = window.__vzornik && window.__vzornik.state; const c = ev.length + (s && s.reveal < 1 ? 'a' : '') + (s && s.lightBusy ? 'l' : ''); if (c !== n) { n = c; since = performance.now(); } else if (performance.now() - since >= ms && !/[al]$/.test(c)) return; await sleep(40); } throw new Error('klid nenastal'); };
  async function act(name, fn) {
    ev.length = 0; const t0 = performance.now(); fn();
    const t1 = performance.now(); while (!ev.length && performance.now() - t1 < 120000) await sleep(5);
    await settle();
    const d = ev.find(e => e.ctx === 'room' && e.fbo && (e.cls === 'light' || e.cls === 'beton' || e.cls === 'trav')), di = ev.indexOf(d), pr = ev.slice(di + 1).find(e => e.ctx === 'room' && e.cls === 'blit');
    const r = { name, ms: pr ? f1(pr.t - t0) : null }; say(name.padEnd(26) + (r.ms == null ? 'bez present()' : r.ms + ' ms')); return r;
  }
  const click = sel => () => document.querySelector(sel).click();
  const tech = t => click(`input[name="technika"][value="${t}"]`);
  async function run() {
    btn.disabled = true; const R = { start: 0, a: [], g: [] };
    document.getElementById('vzornik').scrollIntoView({ block: 'start' });
    const t0 = performance.now(); while (!ev.some(e => e.ctx === 'room' && e.cls === 'blit') && performance.now() - t0 < 120000) await sleep(5);
    const first = ev.find(e => e.ctx === 'room' && e.cls === 'blit'); R.start = first ? f1(first.t - t0) : null; say('start -> present(): ' + R.start + ' ms');
    await settle(900);
    for (const t of ['stuk', 'marmorino', 'travertino', 'seta', 'encanto', 'magictouch']) R.a.push(Object.assign(await act('technika první: ' + t, tech(t)), { g: 'prvni' }));
    for (const t of ['beton', 'stuk', 'marmorino', 'travertino']) R.a.push(Object.assign(await act('technika znovu: ' + t, tech(t)), { g: 'znovu' }));
    for (const r of ['loznice', 'krb']) R.a.push(Object.assign(await act('místnost: ' + r, click(`input[name="mistnost"][value="${r}"]`)), { g: 'mistnost' }));
    for (const k of ['vecer', 'noc', 'den']) R.a.push(Object.assign(await act('světlo: ' + k, click('[data-vz-light]')), { g: 'svetlo' }));
    for (const v of ['1', '-1']) R.a.push(Object.assign(await act('pohled: ' + v, click(`[data-vz-view="${v}"]`)), { g: 'pohled' }));
    const stage = document.querySelector('[data-vzornik-stage]');
    for (const t of ['beton', 'marmorino', 'travertino']) {
      await act('přepnutí: ' + t, tech(t)); stage.scrollIntoView({ block: 'center' }); await sleep(400);
      const r = stage.getBoundingClientRect(), fr = []; ev.length = 0; let p = 0, on = true;
      const tick = ts => { if (!on) return; if (p) fr.push(ts - p); p = ts; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
      for (let i = 0; i < 60; i++) { stage.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: r.left + r.width * (0.15 + 0.7 * i / 60), clientY: r.top + r.height * (0.3 + 0.3 * Math.sin(i / 8)), pointerType: 'mouse' })); await sleep(16); }
      await sleep(300); on = false;
      const gr = { tech: t, frames: fr.length, p50: f1(med(fr)), p95: f1(pct(fr, .95)), max: f1(Math.max(0, ...fr)), over33: fr.filter(x => x > 33.4).length, drawsDetail: ev.filter(e => e.ctx === 'detail' && e.cls !== 'bake').length };
      R.g.push(gr); say(`gesto ${t}: p95 ${gr.p95} ms, nad 33 ms ${gr.over33}x z ${gr.frames}, vykreslení lupy ${gr.drawsDetail}`);
    }
    const grp = k => R.a.filter(a => a.g === k && a.ms != null).map(a => a.ms);
    R.sum = { start: R.start }; for (const k of ['prvni', 'znovu', 'mistnost', 'svetlo', 'pohled']) R.sum[k] = { med: f1(med(grp(k))), max: f1(Math.max(0, ...grp(k))) };
    R.env = { rev: q.get('rev') || 'opravena', vzperf: !!q.get('vzperf'), ua: navigator.userAgent, cores: navigator.hardwareConcurrency, dpr: devicePixelRatio, win: innerWidth + 'x' + innerHeight };
    say('\n=== SOUHRN (pošlete screenshot nebo zkopírovaný text) ===\n' + JSON.stringify(R.sum) + '\n' + JSON.stringify(R.g));
    const cp = document.createElement('button'); cp.textContent = 'Zkopírovat výsledek'; cp.style.cssText = btn.style.cssText; box.prepend(cp);
    cp.addEventListener('click', () => { const t = JSON.stringify(R); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => { cp.textContent = 'Zkopírováno'; }, () => { say('Kopírování nejde, použijte screenshot.'); }); });
    btn.disabled = false; btn.textContent = 'Znovu';
  }
})();
