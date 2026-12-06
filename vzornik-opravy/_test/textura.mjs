// Stažení textury (detail ve 1024 px, nezávislý kontext): živá vs opravená, pixelové srovnání. Použití: node textura.mjs <živá URL> <opravená URL> [gpu|sw]
import fs from 'fs'; import { launch, open, settle, pick, toView, waitLive, waitTech, diffPng, sleep } from './lib.mjs';
const [liveBase, fixBase, mode = 'gpu'] = process.argv.slice(2);
const b = await launch(mode);
const dp = await (await b.newContext()).newPage(); await dp.setContent('<html></html>');
async function grabTex(base, tech) {
  const o = await open(b, base, {});
  await toView(o.page); await waitLive(o.page); await settle(o.page, 700);
  if (tech !== 'beton') { await pick(o.page, 'technika', tech); await waitTech(o.page, tech); await settle(o.page, 700); }
  const [dl] = await Promise.all([o.page.waitForEvent('download', { timeout: 60000 }), o.page.evaluate(() => document.querySelector('[data-vz-tex]').click())]);
  const p = await dl.path(); const buf = fs.readFileSync(p);
  await o.close(); return { name: dl.suggestedFilename(), data: 'data:image/jpeg;base64,' + buf.toString('base64') };
}
const rows = [];
for (const t of ['marmorino', 'travertino', 'stuk', 'encanto', 'beton']) {
  const a = await grabTex(liveBase, t), c = await grabTex(fixBase, t);
  rows.push({ tech: t, soubor: c.name, srovnani: await diffPng(dp, a.data, c.data) });
}
console.log(JSON.stringify(rows, null, 1));
await b.close();
