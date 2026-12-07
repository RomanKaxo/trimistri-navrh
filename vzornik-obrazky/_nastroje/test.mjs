// Kontrola zkoušky na telefonu s 6x zpomaleným procesorem: node vzornik-obrazky/_nastroje/test.mjs [url]
import { spawn } from 'node:child_process';
import { chromium, devices } from '/home/roman/Projects/trimistri-app/node_modules/playwright/index.mjs';
const PORT = 8932, url = process.argv[2] || `http://127.0.0.1:${PORT}/`;
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', 'vzornik-obrazky'], { stdio: 'ignore' });
const browser = await chromium.launch();
let chyby = [];
try {
  const ctx = await browser.newContext({ ...devices['Pixel 7'] }), page = await ctx.newPage();
  page.on('pageerror', e => chyby.push(e.message));
  page.on('response', r => { if (r.status() >= 400 && /vzornik|hotove/.test(r.url())) chyby.push(r.status() + ' ' + r.url()); });
  await (await ctx.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await page.goto(url, { waitUntil: 'load' });
  await page.locator('.tm-vz-stage').scrollIntoViewIfNeeded();
  const src = () => page.$eval('.tm-vz-poster', i => i.getAttribute('src'));
  await page.waitForFunction(() => document.querySelector('.tm-vz-poster').getAttribute('src').includes('hotove/'));
  await page.waitForTimeout(1500);
  await page.evaluate(() => { window.__f = []; let t = performance.now(); const f = n => { window.__f.push(n - t); t = n; requestAnimationFrame(f); }; requestAnimationFrame(f); });
  const casy = [];
  const klik = async (fn, popis) => {
    const pred = await src(), t0 = Date.now();
    await page.evaluate(fn);
    await page.waitForFunction(p => document.querySelector('.tm-vz-poster').getAttribute('src') !== p, pred, { timeout: 10000 }).catch(() => chyby.push('obrázek se nezměnil: ' + popis));
    casy.push(Date.now() - t0); await page.waitForTimeout(150);
  };
  for (const t of ['stuk', 'marmorino', 'travertino', 'seta', 'encanto', 'magictouch', 'beton']) {
    await klik(`document.querySelector('input[name="technika"][value="${t}"]').click()`, t);
    for (let i = 1; i < 4; i++) await klik(`[...document.querySelectorAll('.tm-vz-swatch[data-only="${t}"]')][${i}].querySelector('input').click()`, t + ' odstín ' + i);
    await klik(`document.querySelector('[data-vz-light]').click()`, t + ' světlo');
  }
  const f = await page.evaluate(() => window.__f), s = [...casy].sort((a, b) => a - b);
  console.log(`změn ${casy.length}, obrázek do ${s[s.length >> 1]} ms (nejpomalejší ${s.at(-1)} ms), snímky nad 50 ms: ${f.filter(x => x > 50).length}, nejdelší ${Math.round(Math.max(...f))} ms`);
  const vidim = await page.$$eval('.tm-vz-chip:has(input[name="mistnost"]), .tm-vz-nav, .tm-vz-zoom, [data-vz-more]', l => l.filter(e => e.offsetParent).map(e => e.textContent.trim() || e.className));
  console.log('viditelné zakázané volby:', vidim.join(' | '));
  await page.locator('.tm-vz-stage').scrollIntoViewIfNeeded();
  await page.screenshot({ path: '/tmp/claude-1000/s/229748347649/scratchpad/mobil.png' });
} finally { await browser.close(); server.kill(); }
console.log(chyby.length ? 'CHYBY:\n' + chyby.slice(0, 8).join('\n') : 'bez chyb');
