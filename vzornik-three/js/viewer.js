import * as THREE from 'three';
import './vzornik-materialy.js';
import './vzornik-beton.js';
import { createScene, createEnvironment } from './scena.js';
import { StenaBaker, matState, applyMaps } from './stena.js';

// Let StenaBaker prepare the two original passes and uniforms. Record draws
// locally, never replace methods on the renderer shared with OrbitControls.
function stripedBaker(renderer) {
  const passes = [];
  let target;
  const baker = new StenaBaker({
    capabilities: renderer.capabilities,
    getRenderTarget: () => target,
    setRenderTarget: value => { target = value; },
    render: (scene, camera) => passes.push({target, scene, camera, material:baker.quad.material})
  });
  const gl = renderer.getContext();
  async function bake(m, width, cancelled) {
    passes.length = 0;
    const result = baker.bake(m, [5.4,2.75], width);
    for (const {target, scene, camera, material} of passes) {
      baker.quad.material = material;
      const rows = Math.max(32, Math.floor(131072 / width));
      for (let y = 0; y < target.height; y += rows) {
        if (cancelled()) { baker.key = ''; return null; }
        const previous = renderer.getRenderTarget(), clear = renderer.autoClear;
        try {
          renderer.autoClear = false;
          target.scissorTest = true;
          target.scissor.set(0, y, width, Math.min(rows, target.height - y));
          for (const t of target.textures) t.mipmapsAutoUpdate = y + rows >= target.height;
          renderer.setRenderTarget(target);
          renderer.render(scene, camera);
        } finally {
          renderer.setRenderTarget(previous);
          renderer.autoClear = clear;
        }
        // Keep at most one strip queued even when the GPU is much slower
        // than JS. No blocking readback, input and painting can run between polls.
        const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        if (fence) {
          try {
            while (!cancelled() && gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED)
              await new Promise(resolve => setTimeout(resolve, 4));
          } finally { gl.deleteSync(fence); }
        } else await new Promise(resolve => setTimeout(resolve, 0));
      }
    }
    return result;
  }
  return {baker, bake};
}

// One context for all rooms. Changing light or orbiting never rebuilds the plaster.
export function viewer(canvas, failed) {
  const renderer = new THREE.WebGLRenderer({canvas, antialias:true, powerPreference:'high-performance'});
  const environment = createEnvironment(renderer);
  const {baker, bake} = stripedBaker(renderer);
  const preview = new StenaBaker(renderer);
  let selection, previous = 0, samples = [], monitoring = false, room, completed;
  function observe(now) {
    if (!monitoring || !selection.adapt || selection.level === 'lite') return;
    if (previous && now - previous < 1500) samples.push(now - previous);
    else samples = [];
    previous = now;
    if (samples.length < 12) return;
    const slow = samples.filter(ms => ms > 35).length;
    samples = [];
    if (slow >= 8) selection.adapt(selection.level === 'full' ? 'medium' : 'lite');
  }
  let current, key, light, wall, frame = 0, dead = false, drawing = false;
  // Pojistka: když se neslinkuje program stěrky (např. limit 16 samplerů), Three.js plochu
  // nevykreslí a bylo by vidět holou zeď za ní. Kontrolu dělá Three.js sám při prvním použití
  // programu, tady jen převezmeme hlášení. Voláme až po dokončení snímku.
  renderer.debug.onShaderError = (gl, program) => {
    const log = (gl.getProgramInfoLog(program) || 'program se neslinkoval').trim().slice(0, 300);
    console.error('Shader se nesestavil: ' + log);
    setTimeout(() => {
      if (dead || !current) return;
      // jen materiál stěny a shadery, které pečou její mapy; drobná dekorace showroom neshodí
      const mats = [current.wallMat, baker.conv, preview.conv, ...baker.programs.values(), ...preview.programs.values()];
      for (const mat of mats) for (const p of renderer.properties.get(mat).programs?.values() || []) if (p.program === program)
        return failed(Object.assign(new Error('Shader stěrky: ' + log), {shader:true}));
    });
  };
  function invalidate() {
    if (!frame && !dead && current && !document.hidden) frame = requestAnimationFrame(paint);
  }
  function paint(now) {
    frame = 0;
    if (!current || dead || document.hidden) return;
    try {
      drawing = true;
      observe(now);
      if (current.controls.update()) invalidate();
      current.render();
    } catch (e) { failed(e); }
    finally { drawing = false; }
  }
  function changed() { if (!drawing) invalidate(); }
  function releaseRoom() {
    cancelAnimationFrame(frame); frame = 0;
    if (!current) return;
    current.controls.removeEventListener('change', changed);
    current.dispose();
    current = null;
    light = wall = undefined;
  }
  const loader = new THREE.TextureLoader();
  async function loadPhoto() {
    const photo = await loader.loadAsync('./tex/beton-foto.webp');
    if (dead) { photo.dispose(); return; }
    photo.colorSpace = THREE.NoColorSpace;
    photo.wrapS = photo.wrapT = THREE.RepeatWrapping;
    preview.photos.beton = baker.photos.beton = photo;
  }
  /* detail z fotek skutečných vzorků a realizací: [soubor, šířka dlaždice v m, kresba, reliéf, drsnost hladkých míst, drsnost hrubých míst,
     podíl drsnosti z fotky, kov podle kresby, zklidnění vypočítaného povrchu, střední podíl kovu (-1 = beze změny)] */
  const DETAIL = {
    travertino: ['det-travertino.webp', .34, .85, 2.2, .5, .95, .6, 0, 0, -1, [-1, .5, 1, 0]],
    marmorino: ['det-marmorino.webp', 1.0, .55, 1.1, .62, .9, .8, 0, 1, -1, [2.1, .5, 1.3, .04]],
    encanto: ['det-encanto.webp', 1.6, .5, .45, .34, .6, .7, .9, 1, .5]
  };
  const details = {};
  async function loadDetail(id) {
    const pair = await Promise.all([DETAIL[id][0], DETAIL[id][0].replace('.webp', '-r.webp')].map(f => loader.loadAsync('./tex/' + f)));
    for (const t of pair) {
      if (dead) { t.dispose(); continue; }
      t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    }
    if (!dead) details[id] = pair;
  }
  const detailFor = sel => {
    const o = sel.o || {};
    if (sel.tech === 'travertino') return ['2','4'].includes(String(o.provedeni ?? 2)) ? 'travertino' : '';   // pásy počítané (Roman 14. 12.), fotka vzorku dává zrno a reliéf jen uvnitř pásů
    // Marmorino a Magictouch se počítají celé v shaderu (vzornik-materialy.js); fotka vzorku u marmorina dávala příliš výrazné ostrovy zrna
    return '';   // Encanto z fotky se nepovedlo (kámen místo tahů štětce), zůstává počítané
  };
  async function update(sel) {
    selection = sel;
    const lite = sel.lite, medium = sel.level === 'medium';
    const cancelled = () => dead || sel.obsolete?.();
    const k = [sel.room,sel.level,sel.ao].join('/');
    const pending = [];
    if (sel.tech === 'beton' && !baker.photos.beton) pending.push(loadPhoto());
    const det = detailFor(sel);
    if (det && !details[det]) pending.push(loadDetail(det));
    if (key !== k) {
      monitoring = false;
      const keep = current && room === sel.room;
      if (!keep) releaseRoom();
      pending.push(createScene(canvas, {base:'./', renderer, environment, room:sel.room, lite, medium, invalidate,
        ao:sel.ao, maxDpr:lite?1.15:medium?1.35:1.75, shadow:lite?1024:medium?1536:2048}).then(s => {
        if (dead) { s.dispose(); return; }
        if (keep) {
          s.camera.position.copy(current.camera.position);
          s.controls.target.copy(current.controls.target);
          s.controls.update();
          releaseRoom();
        }
        key = k;
        room = sel.room;
        current = s;
        current.controls.addEventListener('change', changed);
      }));
    }
    if (pending.length) await Promise.all(pending);
    if (cancelled()) return;
    const m = matState(sel);
    current.wallMat.userData.flip.value = sel.tech !== 'encanto' ? 0 : sel.sheen === 'dab' ? 1 : String(sel.color).toLowerCase() === '#c3d8dd' ? 2 : 0;
    // jemné zrno marmorina (1-3 mm) je pod rozlišením pečené mapy; dokreslí ho detailová textura, jen u této techniky silněji
    // (Lucido je leštěné, Fine jemné; zrno dostane jen zbytek provedení)
    Object.assign(current.wallMat.userData.detail, { amp: sel.tech === 'marmorino' ? [0.0013, 0.0011, 0.0011, 0.0013, 0.0009, 0.00035, 0.0013][m.A[0]] ?? 0.0013 : 0.00032, rough: 0.22 });
    if (det) { m.flat = DETAIL[det][8]; m.flatM = DETAIL[det][9]; }
    const ph = current.wallMat.userData.photo, d = DETAIL[det];
    if (d) {
      const size = d[1] * (String(sel.o?.provedeni) === '4' ? .6 : 1);
      [ph.tex, ph.rough] = details[det]; ph.k.set(d[2], d[3], d[4], d[5]); ph.k2.set(d[6], d[7]); ph.k3.fromArray(d[10] || [0, .5, 1, 0]); ph.tile.set(5.4 / size, 2.75 / size);
    } else ph.k.x = 0;
    const signature = JSON.stringify([m,sel.res]);
    if (light !== sel.light) {
      light = sel.light;
      current.setLight(light);
    }
    if (wall !== signature && signature === completed && baker.last) {
      applyMaps(current.wallMat, baker.last);
      wall = signature;
      previous = 0; samples = []; monitoring = true;
    }
    if (wall !== signature) {
      monitoring = false;
      const width = Math.min(sel.res, renderer.capabilities.maxTextureSize);
      // A separate small target keeps the displayed material complete while
      // the full targets are resized or partially overwritten.
      const quick = preview.bake(m, [5.4,2.75], 512);
      applyMaps(current.wallMat, quick);
      wall = undefined;
      invalidate();
      if (sel.probe && !document.hidden) {
        // A fast JS submission can conceal a saturated GPU. Measure from
        // inside paint until its fence signals, excluding the warm-up frame.
        const gl = renderer.getContext(), times = [];
        for (let i = 0; i < 4 && !cancelled() && !document.hidden; i++) {
          const start = await new Promise(resolve => {
            const timer = setTimeout(() => resolve(null), 150);
            requestAnimationFrame(() => { clearTimeout(timer); resolve(performance.now()); });
          });
          if (cancelled() || document.hidden) break;
          if (start === null) { times.push(150); break; }
          cancelAnimationFrame(frame);
          paint(start);
          if (cancelled()) break;
          const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          if (!fence) { times.push(150); break; }
          try {
            while (!cancelled() && performance.now() - start < (i ? 90 : 500) &&
                   gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED)
              await new Promise(resolve => setTimeout(resolve, 2));
          } finally { gl.deleteSync(fence); }
          if (i) times.push(performance.now() - start);
          if (times.length && times.at(-1) > 80) break;
        }
        if (!cancelled() && times.length) {
          const ms = times.sort((a,b)=>a-b)[Math.floor(times.length/2)];
          sel.adapt(ms <= 20 ? 'full' : ms <= 31 ? 'medium' : 'lite');
        }
      }
      if (cancelled()) return;
      completed = undefined;
      const maps = await bake(m, width, cancelled);
      if (!maps || cancelled()) return;
      applyMaps(current.wallMat, maps);
      wall = completed = signature;
      previous = 0; samples = []; monitoring = true;
    }
    invalidate();
    /* 15. 12.: první snímek po pečení občas zůstal s černou stěnou, dokud zákazník nepohnul pohledem */
    for (const ms of [150,600,1500]) setTimeout(invalidate,ms);
  }
  function move(action) {
    if (!current) return;
    if (action === 'home') { current.resetView(); return; }
    const {controls,camera} = current;
    const offset = camera.position.clone().sub(controls.target);
    if (action === 'plus' || action === 'minus') offset.multiplyScalar(action === 'plus' ? 0.8 : 1.25);
    else offset.applyAxisAngle(camera.up, action === 'left' ? -0.105 : 0.105);
    camera.position.copy(offset.add(controls.target));
    controls.update();
    invalidate();
  }
  function dispose() {
    dead = true;
    releaseRoom();
    preview.photos = {}; // shared photo belongs to the final baker
    preview.dispose();
    baker.dispose();
    for (const pair of Object.values(details)) pair.forEach(t => t.dispose());
    environment.dispose();
    // A later 2D → 3D switch reuses the same canvas and WebGL unpack flags.
    if (!renderer.getContext().isContextLost()) renderer.resetState();
    renderer.dispose();
  }
  /* finish: bez dokončení GPU bylo porovnání i snímek v poptávce s černou stěnou */
  function snapshot() { current.render(); renderer.getContext().finish(); return new Promise(done=>canvas.toBlob(blob=>{ invalidate(); done(blob); },'image/jpeg',.82)); }
  return {update, move, invalidate, dispose, snapshot, get scene(){return current;}};
}
