// Ověření stránky pro měření na cizím zařízení (kuba-merit.js): načte ji jako Kuba, klikne na tlačítko a vypíše výsledek. node kuba-test.mjs <URL s ?kuba=1&rev=...>
import { launch, sleep } from './lib.mjs';
const url = process.argv[2];
const b = await launch('gpu');
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
await p.goto(url, { waitUntil: 'load' });
await p.getByText('Spustit měření').waitFor({ timeout: 20000 });
await sleep(1500);
await p.evaluate(() => [...document.querySelectorAll('button')].find(x => /Spustit/.test(x.textContent)).click());
await p.waitForFunction(() => /SOUHRN/.test(document.body.innerText), null, { timeout: 240000 });
console.log(await p.evaluate(() => [...document.querySelectorAll('pre')].map(x => x.textContent).join('\n')));
console.log('chyby stránky:', JSON.stringify(errs));
await b.close();
