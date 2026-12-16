// Místnost Kuchyň: moderní linka a volba „stěrka po celé stěně (bez horních skříněk) / za linkou“.
// Dokresluje se do hotové scény přes window.__v3, samotný showroom (main.js, viewer) se nemění.
(() => {
  let mode = 'linka', done = null, oak, stayed = false;
  const ui = document.createElement('div');
  ui.id = 'kt';
  ui.hidden = true;
  ui.innerHTML = '<h2>Kuchyň</h2><div><button type="button" data-m="cela"><b>Celá stěna</b>bez horních skříněk</button><button type="button" data-m="linka"><b>Za linkou</b>s horními skříňkami</button></div>';
  document.getElementById('panel').prepend(ui);
  const show = () => ui.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === mode));
  const apply = c => {
    const k = c.__kitchen;
    k.band.visible = mode === 'linka';
    k.upper.forEach(m => { m.visible = mode === 'linka'; });
    c.renderer.shadowMap.needsUpdate = true;
    c.wall.material = mode === 'linka' ? k.paint : c.wallMat;
    c.wall.receiveShadow = mode === 'linka' ? false : k.shadow;
    show();
    c.render();
    // první snímek se občas nakreslí dřív, než je stěrka připravená, a pás za linkou zůstane černý
    [400, 1500, 4000].forEach(ms => setTimeout(() => done === c && window.__v3?.S === c && c.render(), ms));
  };
  ui.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    mode = b.dataset.m;
    if (done) apply(done);
  });
  function wood() {
    if (oak) return oak;
    const k = document.createElement('canvas'); k.width = 1024; k.height = 256;
    const g = k.getContext('2d'); g.fillStyle = '#a1846a'; g.fillRect(0, 0, 1024, 256);
    let n = 7; const r = () => (n = (n * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 900; i++) {
      const y = r() * 256, x = r() * 1100 - 150, l = 80 + r() * 500;
      g.strokeStyle = r() < 0.6 ? `rgba(70,48,32,${0.08 + r() * 0.22})` : `rgba(232,208,180,${0.06 + r() * 0.16})`;
      g.lineWidth = 0.6 + r() * 2.2; g.beginPath(); g.moveTo(x, y);
      g.bezierCurveTo(x + l * .3, y + r() * 7 - 3.5, x + l * .7, y + r() * 7 - 3.5, x + l, y + r() * 4 - 2); g.stroke();
    }
    return (oak = k);
  }
  function build(c) {
    const S = c.scene, W = c.wall;
    let side, tex;
    S.updateMatrixWorld(true);
    S.traverse(o => {
      if (!o.isMesh) return;
      if (!side && o.geometry.type === 'BoxGeometry' && o.material.color?.getHexString() === 'e6dfd2') side = o;
      if (!tex && o !== W && o.material.map) tex = o.material.map;
    });
    if (!side || !tex) return false;
    // pryč ostrůvek, židle a jejich stín na podlaze
    S.traverse(o => {
      if (!o.isMesh) return;
      o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
      const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;
      const flat = bb.max.y <= 0.05 && bb.max.x - bb.min.x < 2.5;
      if (cz > 1.05 && cx > -1.4 && cx < 1.6 && bb.max.y < 2.4 && (bb.max.y > 0.05 || flat)) o.visible = false;
    });
    // stín ostrůvku a židlí je zapečený v mapě světla: podlaha od 1 m dál bere hodnotu z čistého místa před linkou
    let floor;
    S.traverse(o => { if (!floor && o.isMesh && o.geometry.type === 'PlaneGeometry' && o.geometry.parameters.width > 5 && o.position.y < .05) floor = o; });
    if (floor) {
      const fm = floor.material, before = fm.onBeforeCompile, key = fm.customProgramCacheKey();
      fm.onBeforeCompile = function (sh, r) {
        before.call(this, sh, r);
        sh.fragmentShader = sh.fragmentShader.replace('vec2(tmX, tmZ * (432./944.))', 'vec2(tmX, min(tmZ, .24) * (432./944.))');
      };
      fm.customProgramCacheKey = () => key + '/kuchyn';
      fm.needsUpdate = true;
    }
    const mat = (col, r = 0.55, m = 0) => { const x = side.material.clone(); x.color.set(col); x.roughness = r; x.metalness = m; return x; };
    const front = mat('#cfc6b8', .45), gap = mat('#4a453f', .6), counter = mat('#232120', .3), glass = mat('#0d0d0d', .1, .5), steel = mat('#8d8c89', .3, .8), black = mat('#141414', .4);
    const box = (w, h, d, x, y, z, m) => { const b = new W.constructor(new side.geometry.constructor(w, h, d), m); b.receiveShadow = b.castShadow = false; b.position.set(x, y, z); S.add(b); return b; };
    const upper = [];
    const timber = mat('#ffffff', .6), t = new tex.constructor(wood());
    t.colorSpace = 'srgb'; t.needsUpdate = true; timber.map = t; timber.needsUpdate = true;
    box(3.2, 1.13, .03, 0, .69, .9, front); box(3.2, .13, .02, 0, .065, .85, black); box(3.2, .035, .008, 0, 1.21, .917, black);
    for (const x of [-.96, -.32, .32, .96]) box(.007, 1.08, .008, x, .665, .917, gap);
    for (const y of [.5, .86]) box(.63, .022, .008, -.64, y, .917, black);
    box(3.24, .045, .94, 0, 1.273, .45, counter); box(.56, .006, .4, 1.02, 1.298, .5, steel); box(.66, .008, .52, -.7, 1.299, .46, glass);
    upper.push(box(3.2, .55, .42, 0, 2.125, .21, timber), box(3.2, .32, .42, 0, 2.575, .21, front), box(3.2, .012, .004, 0, 2.408, .423, black));
    for (let i = 1; i < 4; i++) upper.push(box(.007, .55, .004, -1.6 + i * .8, 2.125, .423, black), box(.007, .32, .004, -1.6 + i * .8, 2.575, .423, gap));
    box(1.07, 2.73, .9, 2.145, 1.365, .45, front); box(1.07, .13, .01, 2.145, .065, .905, black);
    box(.008, 2.6, .004, 2.145, 1.43, .902, gap); box(.008, 2.73, .004, 1.615, 1.365, .902, black);
    box(.5, .008, .004, 1.88, 2, .902, gap); box(.5, .008, .004, 1.88, .82, .902, gap);
    box(.47, .55, .012, 1.88, 1.63, .906, glass); box(.47, .36, .012, 1.88, 1.12, .906, glass);
    box(.38, .016, .02, 1.88, 1.84, .92, steel); box(.38, .016, .02, 1.88, 1.25, .92, steel);
    const glow = mat('#fff2d8'); glow.emissive?.set('#ffe2b4'); glow.emissiveIntensity = 2;
    upper.push(box(3.12, .012, .05, 0, 1.845, .36, glow));
    for (const x of [-1.8, -.6, .6, 1.8]) box(.13, .008, .13, x, 2.745, 1.5, glow);
    // pás stěrky za linkou se stejnou kresbou jako na celé stěně
    const g = new W.geometry.constructor(3.2, 1.9), pos = g.attributes.position, uv = g.attributes.uv;
    g.translate(0, .95, 0);
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + 2.7) / 5.4, pos.getY(i) / 2.75);
    const band = new W.constructor(g, c.wallMat);
    band.position.z = .006; band.receiveShadow = W.receiveShadow; S.add(band);
    c.__kitchen = { upper, band, paint: side.material, shadow: W.receiveShadow };
    // výchozí pohled na linku (tlačítko „Výchozí pohled“ ho vrací); při přestavbě scény v téže místnosti zůstane pohled zákazníka
    const camPos = c.camera.position.clone(), camTgt = c.controls.target.clone();
    c.camera.position.set(-.55, 1.72, 4.5); c.controls.target.set(.25, 1.45, .2); c.controls.update(); c.controls.saveState();
    if (stayed) { c.camera.position.copy(camPos); c.controls.target.copy(camTgt); c.controls.update(); }
    c.renderer.shadowMap.needsUpdate = true;
    return true;
  }
  setInterval(() => {
    const v = window.__v3, kitchen = v?.state.room === 'kuchyn';
    if (v && !kitchen) stayed = false;
    ui.hidden = !(kitchen && done);
    const thumb = document.querySelector('#rooms img[src^="thumbs/kuchyn.webp"]');
    if (thumb) thumb.src = 'thumbs/kuchyn-linka.webp';
    if (!kitchen || v.busy) return;
    const c = v.S;
    if (!c?.wall) return;
    if (!c.__kitchen && !build(c)) return;
    if (done !== c) { done = c; apply(c); }
    stayed = true;
  }, 100);
})();
