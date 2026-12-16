// Procenta u prvního načtení showroomu: počítá stažené soubory (kB), poslední část (skládání scény) jen odhaduje.
(() => {
  const busy = document.getElementById('busy');
  const box = document.createElement('div');
  box.id = 'progress';
  box.setAttribute('role', 'progressbar');
  box.setAttribute('aria-label', 'Načítání místnosti');
  box.innerHTML = '<b></b><span></span><i><i></i></i>';
  busy.after(box);
  busy.classList.add('quiet');
  const [pct, label] = box.children, bar = box.querySelector('i i');
  const sizes = new Map(), start = performance.now();
  let fine = false, last = start, step = 'Spouštím showroom', shown = 0;
  const watch = new PerformanceObserver(list => {
    for (const e of list.getEntries()) {
      const m = e.name.match(/\/(js|tex|modely)\/(.+?)(\?|$)/);
      if (!m) continue;
      if (/^hq\/|^hq-/.test(m[2])) fine = true;
      sizes.set(e.name, e.encodedBodySize || 0);
      last = performance.now();
      step = { js: 'Připravuji 3D prohlížeč', tex: 'Načítám povrchy stěn', modely: 'Načítám nábytek' }[m[1]];
    }
  });
  watch.observe({ type: 'resource', buffered: true });
  const end = () => { clearInterval(timer); watch.disconnect(); box.remove(); busy.classList.remove('quiet'); };
  const timer = setInterval(() => {
    if (busy.hidden || /nenačetl/.test(busy.textContent)) return end();
    const bytes = [...sizes.values()].reduce((a, b) => a + b, 0);
    let value = 80 * Math.min(1, bytes / (fine ? 11e6 : 3.8e6));
    if (value >= 76) step = 'Skládám místnost a světlo';
    // mezi soubory ukazatel pomalu leze dál, ať nevypadá zaseknutě
    if (value >= 76 || performance.now() - last > 1200) value = Math.max(value, shown + Math.max(0, (97 - shown) / 150));
    shown = Math.min(97, Math.max(shown, value));
    pct.textContent = Math.round(shown) + ' %';
    label.textContent = step + (performance.now() - start > 8000 ? ' (poprvé to chvíli trvá)' : '');
    bar.style.width = shown + '%';
    box.setAttribute('aria-valuenow', Math.round(shown));
  }, 200);
})();
