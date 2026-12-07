// Měření: doba od kliknutí po present() a intervaly snímků při gestu, živá vs opravená verze, střídavě po jednom běhu.
// Použití: node merit.mjs <živá URL> <opravená URL> <štítek> [--mode gpu|sw] [--runs 5] [--cpu 4] [--vzperf] [--w 1440 --h 900 --dpr 1] [--rychle]
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { launch, open, settle, pick, clickSel, toView, waitLive, waitTech, pct, med, r1, sleep } from './lib.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const A = process.argv.slice(2);
const [liveBase, fixBase, label] = A;
const opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : (A[i + 1] && !A[i + 1].startsWith('--') ? A[i + 1] : true); };
const mode = opt('mode', 'gpu'), runs = +opt('runs', 5), cpu = +opt('cpu', 1), vzperf = !!opt('vzperf', false), W = +opt('w', 1440), H = +opt('h', 900), DPR = +opt('dpr', 1), quick = !!opt('rychle', false);
const query = vzperf ? '?vzperf=1' : '';
const b = await launch(mode);

/* jedna měřená akce: od kliknutí po první present() po vykreslení nového stavu */
async function act(p, name, group, fn, res) {
  await p.evaluate(() => { window.__ev.length = 0; window.__up.length = 0; window.__rp = 0; window.__rpn = 0; });
  await p.evaluate(fn);
  await p.waitForFunction(() => window.__ev.length > 0, null, { timeout: 120000, polling: 10 });
  await settle(p, quick ? 500 : 700, 180000);
  const r = await p.evaluate(() => {
    const t0 = window.__t0, ev = window.__ev, isDraw = e => e.ctx === 'room' && e.fbo && (e.cls === 'light' || e.cls === 'beton' || e.cls === 'trav');
    const d = ev.find(isDraw), di = ev.indexOf(d), pr = ev.slice(di + 1).find(e => e.ctx === 'room' && e.cls === 'blit');
    const count = (c, k) => ev.filter(e => e.ctx === c && (k === 'bake' ? e.cls === 'bake' : k === 'present' ? e.cls === 'blit' : e.cls !== 'bake' && e.cls !== 'blit')).length;
    return { toDraw: d ? d.t - t0 : null, toPresent: pr ? pr.t - t0 : null, drawsRoom: count('room', 'draw'), presents: count('room', 'present'), bakesRoom: count('room', 'bake'), drawsDet: count('detail', 'draw'), bakesDet: count('detail', 'bake'), rp: Math.round(window.__rp || 0), uploads: window.__up.length };
  });
  r.name = name; r.group = group; res.actions.push(r); return r;
}
const T0 = 'window.__t0 = performance.now();';
const clickT = sel => `(()=>{const e=document.querySelector('${sel}'); if(!e) throw new Error('chybí ${sel}'); ${T0} e.click();})()`;
const techFn = t => clickT(`input[name="technika"][value="${t}"]`);
const radioFn = (n, v) => clickT(`input[name="${n}"][value="${v}"]`);
const shadeFn = (t, i) => `(()=>{const l=[...document.querySelectorAll('.tm-vz-swatch[data-only="${t}"]')].filter(x=>!x.hidden);const e=l[${i}].querySelector('input');${T0} e.click();})()`;

async function oneRun(base, rev, run) {
  const o = await open(b, base, { w: W, h: H, dpr: DPR, query, cpu });
  const p = o.page, res = { rev, run, actions: [], gestures: [], errors: o.errors, miss: o.miss };
  try {
    /* start: od přiblížení sekce po první present() */
    await p.evaluate(() => { window.__t0 = performance.now(); document.getElementById('vzornik').scrollIntoView({ block: 'start' }); });
    await p.waitForFunction(() => window.__ev.some(e => e.ctx === 'room' && e.cls === 'blit'), null, { timeout: 180000, polling: 10 });
    res.start = await p.evaluate(() => { const e = window.__ev.find(e => e.ctx === 'room' && e.cls === 'blit'); return { toPresent: e.t - window.__t0, draws: window.__ev.filter(x => x.ctx === 'room' && x.cls !== 'blit' && x.cls !== 'bake').length }; });
    await waitLive(p); await settle(p, 900, 180000);
    res.start.presentsTotal = await p.evaluate(() => window.__ev.filter(x => x.ctx === 'room' && x.cls === 'blit').length);
    res.start.drawsTotal = await p.evaluate(() => window.__ev.filter(x => x.ctx === 'room' && x.fbo && x.cls !== 'bake').length);
    res.start.visible = await p.evaluate(() => getComputedStyle(document.querySelector('[data-vzornik-canvas]')).opacity);
    res.dims = await p.evaluate(() => ({ room: document.querySelector('[data-vzornik-canvas]').width, det: document.querySelector('[data-vzornik-detail]').width, allocs: [...new Set(window.__al)].join(','), loupe: getComputedStyle(document.querySelector('.tm-vz-loupe')).display }));
    const techs = ['stuk', 'marmorino', 'travertino', 'seta', 'encanto', 'magictouch'];
    for (const t of techs) { await act(p, 'tech-prvni:' + t, 'technika, první výběr', techFn(t), res); await waitTech(p, t); }
    for (const t of ['beton', 'stuk', 'marmorino', 'travertino']) { await act(p, 'tech-znovu:' + t, 'technika, už použitá', techFn(t), res); }
    if (!quick) {
      for (const [t, i] of [['travertino', 1], ['travertino', 3]]) await act(p, `odstin:${t}#${i}`, 'odstín', shadeFn(t, i), res);
      await act(p, 'toTech:marmorino', 'technika, už použitá', techFn('marmorino'), res);
      for (const i of [2, 5, 9]) await act(p, `odstin:marmorino#${i}`, 'odstín', shadeFn('marmorino', i), res);
      await act(p, 'toTech:beton', 'technika, už použitá', techFn('beton'), res);
      for (const i of [2, 5]) await act(p, `odstin:beton#${i}`, 'odstín', shadeFn('beton', i), res);
      await act(p, 'toTech:marmorino2', 'technika, už použitá', techFn('marmorino'), res);
    } else await act(p, 'toTech:marmorino', 'technika, už použitá', techFn('marmorino'), res);
    for (const r of ['loznice', 'krb']) await act(p, 'room:' + r, 'místnost', radioFn('mistnost', r), res);
    for (const k of ['vecer', 'noc', 'den']) await act(p, 'light:' + k, 'světlo', clickT('[data-vz-light]'), res);
    for (const v of ['1', '-1']) await act(p, 'view:' + v, 'pohled', clickT(`[data-vz-view="${v}"]`), res);
    /* gesta: 60 pohybů ukazatele nad náhledem, intervaly snímků a počet vykreslení lupy */
    for (const t of ['beton', 'marmorino', 'travertino']) {
      await act(p, 'toTech:' + t + '-gesto', 'technika, už použitá', techFn(t), res);
      await p.evaluate(() => document.querySelector('[data-vzornik-stage]').scrollIntoView({ block: 'center' })); await sleep(300);
      const box = await (await p.$('[data-vzornik-stage]')).boundingBox();
      await p.mouse.move(box.x + 4, box.y + 4); await sleep(400); await settle(p, 400, 60000);
      await p.evaluate(() => { window.__ev.length = 0; window.__m.start(); });
      for (let i = 0; i < 60; i++) { await p.mouse.move(box.x + box.width * (0.15 + 0.7 * i / 60), box.y + box.height * (0.3 + 0.3 * Math.sin(i / 8))); await sleep(16); }
      await sleep(250);
      const g = await p.evaluate(() => { const f = window.__m.stop(); return { f, drawsDet: window.__ev.filter(e => e.ctx === 'detail' && e.cls !== 'bake').length, bakesDet: window.__ev.filter(e => e.ctx === 'detail' && e.cls === 'bake').length, drawsRoom: window.__ev.filter(e => e.ctx === 'room' && e.cls !== 'blit' && e.cls !== 'bake').length, loupe: getComputedStyle(document.querySelector('.tm-vz-loupe')).display }; });
      res.gestures.push({ tech: t, n: g.f.length, p50: r1(med(g.f)), p95: r1(pct(g.f, .95)), max: r1(Math.max(0, ...g.f)), over33: g.f.filter(x => x > 33.4).length, over50: g.f.filter(x => x > 50).length, drawsDet: g.drawsDet, bakesDet: g.bakesDet, drawsRoom: g.drawsRoom, loupe: g.loupe });
      await p.mouse.move(2, 2); await sleep(300); await settle(p, 500, 60000);
    }
  } finally { await o.close(); }
  return res;
}
const out = { label, mode, cpu, vzperf, W, H, DPR, runs, live: liveBase, fixed: fixBase, time: new Date().toISOString(), data: [] };
for (let i = 0; i < runs; i++) {
  for (const [rev, base] of (i % 2 ? [['opravena', fixBase], ['zive', liveBase]] : [['zive', liveBase], ['opravena', fixBase]])) {
    try { const r = await oneRun(base, rev, i); out.data.push(r); console.log(`beh ${i + 1}/${runs} ${rev}: start ${r.start.toPresent.toFixed(0)} ms, akcí ${r.actions.length}`); }
    catch (e) { console.log(`beh ${i + 1} ${rev} CHYBA`, String(e.message).slice(0, 200)); out.data.push({ rev, run: i, error: String(e.message).slice(0, 300) }); }
  }
}
await b.close();
fs.mkdirSync(path.join(HERE, 'vysledky'), { recursive: true });
fs.writeFileSync(path.join(HERE, "vysledky", `merit-${label}.json`), JSON.stringify(out, null, 1));
console.log('OK merit-' + label + '.json');
