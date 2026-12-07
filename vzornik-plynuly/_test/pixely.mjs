// Pixelové srovnání všech technik a hlavních voleb: referenční (živá) verze proti nové, na skutečné grafice, stejné rozměry a viditelnost lupy.
// Použití: node pixely.mjs <referenční URL> <nová URL> <štítek> [--cfg 1440x900@1,1440x900@2,390x844@2] [--rychle]
// --rychle: jen výchozí rozměr; zapíše vysledky/pixely-<štítek>.json a tabulku do konzole. Cíl: největší rozdíl kanálu do 1 až 2 z 255.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { launch, open, settle, pick, clickSel, toView, waitLive, waitTech, grab, diffPng, sleep } from './lib.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const A = process.argv.slice(2); const [refBase, newBase, label = 'pixely'] = A;
const cfgArg = A.includes('--cfg') ? A[A.indexOf('--cfg') + 1] : (A.includes('--rychle') ? '1440x900@1' : '1440x900@1,1440x900@2,390x844@2');
const cfgs = cfgArg.split(',').map(s => { const m = /(\d+)x(\d+)@(\d+)/.exec(s); return { w: +m[1], h: +m[2], dpr: +m[3] }; });
const b = await launch('gpu');
const T = (t) => async p => { await pick(p, 'technika', t); await waitTech(p, t); };
const STEPS = [
  ['00-beton', async p => { }],
  ['01-stuk', T('stuk')], ['02-marmorino', T('marmorino')], ['03-travertino', T('travertino')], ['04-seta', T('seta')], ['05-encanto', T('encanto')], ['06-magictouch', T('magictouch')],
  ['07-travertino-svisle', async p => { await T('travertino')(p); await pick(p, 'provedeni', 'svisle'); }],
  ['08-travertino-vodorovne', async p => { await pick(p, 'provedeni', 'vodorovne'); }],
  ['09-travertino-hladke', async p => { await pick(p, 'provedeni', 'hladke'); }],
  ['10-travertino-jemne', async p => { await pick(p, 'provedeni', 'jemne'); }],
  ['11-travertino-kov', async p => { await pick(p, 'provedeni', 'klasicke'); await pick(p, 'uprava', '1'); }],
  ['12-marmorino-tyrkys', async p => { await T('marmorino')(p); await pick(p, 'kombinace', 'tyrkys'); }],
  ['13-stuk-loznice-vecer', async p => { await T('stuk')(p); await pick(p, 'mistnost', 'loznice'); await clickSel(p, '[data-vz-light]'); }],
  ['14-seta-pohled-noc', async p => { await T('seta')(p); await clickSel(p, '[data-vz-view="1"]'); await clickSel(p, '[data-vz-light]'); }],
  ['15-encanto-koupelna', async p => { await T('encanto')(p); await pick(p, 'mistnost', 'koupelna'); }],
  ['16-beton-zpet', async p => { await T('beton')(p); }]
];
const selectedSteps=A.includes('--7')?STEPS.slice(0,7):STEPS;
async function run(base, cfg) {
  const o = await open(b, base, { w: cfg.w, h: cfg.h, dpr: cfg.dpr, query: '' });
  const shots = {};
  try {
    await toView(o.page); await waitLive(o.page); await settle(o.page, 900);
    for (const [name, fn] of selectedSteps) {
      if (name !== '00-beton') { try { await fn(o.page); } catch (e) { shots[name] = { err: String(e.message).slice(0, 80) }; continue; } await sleep(150); await settle(o.page, 900); }
      shots[name] = await grab(o.page);
    }
  } finally { shots.__errors = o.errors; await o.close(); }
  return shots;
}
const dp = await (await b.newContext()).newPage(); await dp.setContent('<html></html>');
const report = { time: new Date().toISOString(), ref: refBase, nova: newBase, cfgs: {} };
let worst = 0, invalid = false;
for (const cfg of cfgs) {
  const key = `${cfg.w}x${cfg.h}@${cfg.dpr}`;
  const ref = await run(refBase, cfg), nw = await run(newBase, cfg);
  console.log('\n== ' + key + '\nstav                        místnost max/%>2/%     lupa max/%>2/%   rozměr');
  const rows = [];
  for (const [name] of selectedSteps) {
    const r = { stav: name };
    if (ref[name].err || nw[name].err) { invalid = true; r.err = [ref[name].err, nw[name].err]; rows.push(r); console.log(name.padEnd(26), 'CHYBA', JSON.stringify(r.err)); continue; }
    for (const part of ['room', 'loupe']) r[part] = await diffPng(dp, ref[name][part], nw[name][part]);
    r.rozmery = [ref[name].rw + '/' + nw[name].rw, ref[name].lw + '/' + nw[name].lw];
    for (const part of ['room', 'loupe']) if (r[part].size) invalid = true; else if (r[part].max !== undefined) worst = Math.max(worst, r[part].max);
    const f = x => (x.size ? 'ROZMĚR ' + x.size : `${x.max}/${x.over2Pct}/${x.diffPct}`);
    console.log(name.padEnd(26), f(r.room).padEnd(18), f(r.loupe).padEnd(18), r.rozmery.join(' '));
    rows.push(r);
  }
  report.cfgs[key] = { rows, errors: { ref: ref.__errors, nova: nw.__errors } };
}
report.worstMax = worst;
fs.writeFileSync(path.join(HERE, 'vysledky', `pixely-${label}.json`), JSON.stringify(report, null, 1));
console.log('\nnejvětší rozdíl kanálu přes vše:', worst, '/255');
await b.close(); process.exit(invalid || worst > 2 ? 1 : 0);
