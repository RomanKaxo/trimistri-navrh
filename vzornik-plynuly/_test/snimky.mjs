// Pixelové srovnání živé a opravené verze na skutečné grafice: stejné volby, stejné rozměry, stejná viditelnost lupy.
// Použití: node snimky.mjs <živá URL> <opravená URL> [gpu|sw] [--cfg 1440x900@1,1440x900@2,390x844@2] [--vzmrt0]
// Navíc srovnání opravené verze sama se sebou s ?vzmrt=0 (původní tříprůchodové pečení) = čistý vliv bodu 4.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { launch, open, settle, pick, clickSel, toView, waitLive, waitTech, grab, diffPng, sleep } from './lib.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const [liveBase, fixBase, mode = 'gpu'] = process.argv.slice(2);
const cfgArg = process.argv.includes('--cfg') ? process.argv[process.argv.indexOf('--cfg') + 1] : '1440x900@1,1440x900@2,390x844@2';
const cfgs = cfgArg.split(',').map(s => { const m = /(\d+)x(\d+)@(\d+)/.exec(s); return { w: +m[1], h: +m[2], dpr: +m[3] }; });
const outDir = path.join(HERE, 'vysledky', 'snimky'); fs.mkdirSync(outDir, { recursive: true });
const b = await launch(mode);

const STEPS = [
  ['00-start-beton', async p => { }],
  ['01-stuk', async p => { await pick(p, 'technika', 'stuk'); await waitTech(p, 'stuk'); }],
  ['02-marmorino', async p => { await pick(p, 'technika', 'marmorino'); await waitTech(p, 'marmorino'); }],
  ['03-travertino', async p => { await pick(p, 'technika', 'travertino'); await waitTech(p, 'travertino'); }],
  ['04-seta', async p => { await pick(p, 'technika', 'seta'); await waitTech(p, 'seta'); }],
  ['05-encanto', async p => { await pick(p, 'technika', 'encanto'); await waitTech(p, 'encanto'); }],
  ['06-magictouch', async p => { await pick(p, 'technika', 'magictouch'); await waitTech(p, 'magictouch'); }],
  ['07-beton-zpet', async p => { await pick(p, 'technika', 'beton'); await waitTech(p, 'beton'); }],
  ['08-marmorino-tyrkys', async p => { await pick(p, 'technika', 'marmorino'); await waitTech(p, 'marmorino'); await pick(p, 'kombinace', 'tyrkys'); }],
  ['09-marmorino-barva', async p => { await p.evaluate(() => { const e = document.querySelector('input[name="barva1"]'); e.value = '#112233'; e.dispatchEvent(new Event('input', { bubbles: true })); }); }],
  ['10-travertino-kov', async p => { await pick(p, 'technika', 'travertino'); await waitTech(p, 'travertino'); await pick(p, 'uprava', '1'); }],
  ['11-stuk-loznice-vecer', async p => { await pick(p, 'technika', 'stuk'); await waitTech(p, 'stuk'); await pick(p, 'mistnost', 'loznice'); await clickSel(p, '[data-vz-light]'); }],
  ['12-seta-pohled-noc', async p => { await pick(p, 'technika', 'seta'); await waitTech(p, 'seta'); await clickSel(p, '[data-vz-view="1"]'); await clickSel(p, '[data-vz-light]'); }]
];
async function run(base, cfg, query) {
  const o = await open(b, base, { w: cfg.w, h: cfg.h, dpr: cfg.dpr, query });
  const shots = {};
  try {
    await toView(o.page); await waitLive(o.page); await settle(o.page, 900);
    for (const [name, fn] of STEPS) {
      if (name !== '00-start-beton') { await fn(o.page); await sleep(150); await settle(o.page, 900); }
      shots[name] = await grab(o.page);
    }
  } finally { shots.__errors = o.errors; shots.__miss = o.miss; await o.close(); }
  return shots;
}
const report = { mode, time: new Date().toISOString(), live: liveBase, fixed: fixBase, cfgs: {} };
for (const cfg of cfgs) {
  const key = `${cfg.w}x${cfg.h}@${cfg.dpr}`;
  const live = await run(liveBase, cfg, ''), live2 = await run(liveBase, cfg, ''), fix = await run(fixBase, cfg, ''), fix0 = await run(fixBase, cfg, '?vzmrt=0');
  const dp = await (await b.newContext()).newPage(); await dp.setContent('<html></html>');
  const rows = [];
  for (const [name] of STEPS) {
    const r = { stav: name };
    for (const part of ['room', 'loupe']) {
      r[part + '_zive_vs_opravena'] = await diffPng(dp, live[name][part], fix[name][part]);
      r[part + '_opravena_vs_3pruchody'] = await diffPng(dp, fix[name][part], fix0[name][part]);
      r[part + '_zive_vs_zive'] = await diffPng(dp, live[name][part], live2[name][part]);
    }
    r.rozmery = { room: live[name].rw + '/' + fix[name].rw, loupe: live[name].lw + '/' + fix[name].lw };
    rows.push(r);
  }
  report.cfgs[key] = { rows, errors: { live: live.__errors, live2: live2.__errors, fixed: fix.__errors, fixed0: fix0.__errors }, miss: { live: live.__miss, fixed: fix.__miss } };
  // ukázkové snímky (živá a opravená) do složky
  for (const [name] of STEPS) for (const [lab, sh] of [['zive', live], ['opravena', fix]]) {
    const w = (part, u) => fs.writeFileSync(path.join(outDir, `${key}-${name}-${part}-${lab}.png`), Buffer.from(u.split(',')[1], 'base64'));
    if (key === cfgs[0].w + 'x' + cfgs[0].h + '@' + cfgs[0].dpr) { w('mistnost', sh[name].room); w('lupa', sh[name].loupe); }
  }
  console.log('\n== ' + key);
  console.log('stav'.padEnd(26), 'místnost živá/opr. max/%', ' lupa živá/opr. max/%/>8', '  kontrola živá/živá (místn., lupa)  opr./3 průchody (místn., lupa)');
  for (const r of rows) {
    const f = d => d.size ? 'ROZMER ' + d.size.join('/') : `${d.max}/${d.diffPct}%`;
    const g = d => d.size ? 'ROZMER' : `${d.max}/${d.diffPct}%/${d.over8Pct}%`;
    console.log(r.stav.padEnd(24), f(r.room_zive_vs_opravena).padEnd(14), g(r.loupe_zive_vs_opravena).padEnd(18), (f(r.room_zive_vs_zive) + ' ' + f(r.loupe_zive_vs_zive)).padEnd(22), f(r.room_opravena_vs_3pruchody), f(r.loupe_opravena_vs_3pruchody));
  }
}
fs.writeFileSync(path.join(HERE, 'vysledky', `snimky-${mode}.json`), JSON.stringify(report, null, 1));
await b.close();
