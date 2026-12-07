// Vyfotí současný vzorník (vzornik-plynuly) do hotových obrázků. Spuštění z kořene repa:
//   node vzornik-obrazky/_nastroje/vyfot.mjs
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { chromium } from '/home/roman/Projects/trimistri-app/node_modules/playwright/index.mjs';

const OUT = 'vzornik-obrazky/assets/img/hotove', PORT = 8931;
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', 'vzornik-plynuly'], { stdio: 'ignore' });
const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=vulkan', '--enable-features=Vulkan'] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  await page.goto(`http://127.0.0.1:${PORT}/?vzlite=0`);
  await page.locator('[data-vzornik-canvas]').scrollIntoViewIfNeeded();
  const idle = () => page.waitForFunction(() => { const s = window.__vzornik?.state; return s && s.current && !s.pending && s.reveal >= 1; }, null, { timeout: 60000 });
  await idle();
  const set = (name, value) => page.evaluate(([name, value]) => {
    const i = document.querySelector(`[data-vzornik-form] input[name="${name}"]${name === 'svetlo' ? '' : `[value="${value}"]`}`);
    if (name === 'svetlo') i.value = value; else i.checked = true;
    i.dispatchEvent(new Event('change', { bubbles: true }));
  }, [name, value]);
  const techs = await page.$$eval('input[name="technika"]', l => l.map(i => i.value));
  const seen = new Map(); let n = 0, bytes = 0;
  for (const tech of techs) {
    await set('technika', tech);
    const shades = await page.$$eval(`.tm-vz-swatch[data-only="${tech}"]`, l => l.filter(e => !e.parentElement.classList.contains('tm-vz-rest') || e.querySelector('input').hasAttribute('data-default')).map(e => e.querySelector('input').value));
    for (const shade of shades) for (const light of ['', 'vecer', 'noc']) {
      await set('odstin', shade); await set('svetlo', light);
      await page.waitForFunction(([t, s, l]) => { const c = window.__vzornik.state.current; return c && c.tech === t && c.shade === s && c.light === l; }, [tech, shade, light], { timeout: 60000 });
      await idle();
      const { url, w } = await page.evaluate(async () => { await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const c = document.querySelector('[data-vzornik-canvas]'); return { url: c.toDataURL('image/webp', 0.8), w: c.width }; });
      const buf = Buffer.from(url.split(',')[1], 'base64'), name = `${tech}-${shade}${light ? '-' + light : ''}.webp`;
      if (w !== 1280) throw new Error(`plátno má ${w} px místo 1280`);
      // stejný obrázek pro dvě různé volby = vzorník se nepřekreslil
      const hash = createHash('sha1').update(buf).digest('hex');
      if (seen.has(hash)) throw new Error(`${name} je stejný jako ${seen.get(hash)}`);
      seen.set(hash, name); writeFileSync(`${OUT}/${name}`, buf); n++; bytes += buf.length;
    }
    console.log(tech, shades.length, 'odstínů hotovo');
  }
  console.log(`celkem ${n} obrázků, ${(bytes / 1048576).toFixed(1)} MB, průměr ${Math.round(bytes / n / 1024)} kB`);
} finally { await browser.close(); server.kill(); }
