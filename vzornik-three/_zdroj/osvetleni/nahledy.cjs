// node _zdroj/osvetleni/nahledy.cjs [krb detsky predsin]  (bez argumentů všechny tři)
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const sharp = require(process.env.SHARP_MODULE || 'sharp');

const web = path.resolve(__dirname, '../..');
const base = 'http://127.0.0.1:8796';
const html = fs.readFileSync(path.join(web, 'index.html'), 'utf8')
  .replace('<script type="module" src="js/main.js"></script>', '')
  .replace('</head>', '<style>body,main,.view{display:block;height:100%}header,aside,.room-strip{display:none}.stage{width:100%;height:100%}</style></head>');
const allowed = ['krb', 'detsky', 'predsin'];
const args = [...new Set(process.argv.slice(2).flatMap(a => a.split(',')))];
const ids = args.length ? args : allowed;
const lights = ['', 'vecer', 'noc'];
const viewport = {width:800, height:540};

async function prepare() {
  const THREE = await import('three');
  const {createScene, ROOMS} = await import('./js/scena.js');
  await import('./js/vzornik-materialy.js');
  await import('./js/vzornik-beton.js');
  const {StenaBaker, matState, applyMaps} = await import('./js/stena.js');
  const canvas = document.getElementById('c');
  const data = await (await fetch('./data/odstiny.json')).json();
  let scene, baker, baked;

  function snapshot() {
    scene.render();
    const gl = scene.renderer.getContext(), err = gl.getError();
    if (err || gl.isContextLost()) throw Error('WebGL ' + err);
    if (canvas.width !== 800 || canvas.height !== 540) throw Error('Chybné rozměry plátna.');
    return canvas.toDataURL('image/png').split(',')[1];
  }

  function wallMask() {
    const {scene:world, renderer, wall} = scene;
    const saved = new Map(), black = new Map();
    const white = new THREE.MeshBasicMaterial({color:0xffffff, toneMapped:false, side:wall.material.side});
    function silhouette(m) {
      if (!black.has(m)) {
        // Keep cutouts, e.g. leaves. Vertex-coloured sky and unlit emissive
        // details must be black even though their original shaders bypass light.
        const useAlpha = m.alphaTest > 0 || m.transparent;
        black.set(m, new THREE.MeshBasicMaterial({
          color:0, toneMapped:false, side:m.side, visible:m.visible,
          depthWrite:m.depthWrite, depthTest:m.depthTest,
          map:useAlpha ? m.map ?? null : null, alphaMap:useAlpha ? m.alphaMap ?? null : null,
          alphaTest:m.alphaTest, opacity:m.opacity, transparent:m.transparent,
          blending:m.blending === THREE.AdditiveBlending ? THREE.AdditiveBlending : THREE.NormalBlending
        }));
      }
      return black.get(m);
    }
    const shadows = renderer.shadowMap.enabled, bg = world.background;
    try {
      renderer.shadowMap.enabled = false;
      world.background = new THREE.Color(0);
      world.traverse(o => {
        if (!o.isMesh) return;
        saved.set(o, o.material);
        o.material = o === wall ? white : Array.isArray(o.material)
          ? o.material.map(silhouette) : silhouette(o.material);
      });
      return snapshot();
    } finally {
      for (const [o, material] of saved) o.material = material;
      world.background = bg;
      renderer.shadowMap.enabled = shadows;
      white.dispose();
      for (const m of black.values()) m.dispose();
    }
  }

  window.captureRoom = async (id, lights) => {
    const config = ROOMS[id];
    if (!config) throw Error('Chybí místnost ' + id);
    scene?.dispose();
    scene = await createScene(canvas, {base:'./', lite:true, ao:false, room:id, renderer:scene?.renderer});
    const props = Object.keys(scene.props);
    if (props.length !== config.props.length + Number(!!config.make) || (config.make && !scene.props.vybaveni))
      throw Error('Neúplné vybavení ' + id + ' (' + props.join(', ') + ')');
    if (scene.gtao) throw Error('Nečekaný GTAO render.');
    if (!baker) {
      baker = new StenaBaker(scene.renderer);
      const photo = await new THREE.TextureLoader().loadAsync('./tex/beton-foto.webp');
      photo.colorSpace = THREE.NoColorSpace;
      photo.wrapS = photo.wrapT = THREE.RepeatWrapping;
      baker.photos = {beton:photo};
      const sh = data.sw.beton[0];
      baked = baker.bake(matState({tech:'beton', color:sh['data-color'],
        sheen:sh['data-sheen'], o:{}, prov:0}), [5.4,2.75], 1024);
    }
    scene.resetView();
    scene.controls.update();
    const {wallMat} = scene;
    const original = wallMat.color.clone(), detail = wallMat.userData.detail;
    // Capture before applyMaps. Retain the room lighting hook and visibility
    // atlas, but disable plaster grain in this neutral linear 50% plate.
    wallMat.color.setRGB(.5,.5,.5);
    wallMat.roughness = .88;
    wallMat.userData.detail = {amp:0, rough:0};
    const series = () => lights.map(l => { scene.setLight(l); return snapshot(); });
    const plates = series();
    wallMat.color.copy(original);
    wallMat.userData.detail = detail;
    applyMaps(wallMat, baked);
    const photos = series();
    scene.setLight('');
    return {props, plates, photos, mask:wallMask()};
  };
  window.cleanup = () => { scene?.dispose(); baker?.dispose(); scene?.renderer.dispose(); };
}

async function encode(id, {props, plates, photos, mask}, outputs) {
  const image = png => sharp(Buffer.from(png, 'base64'));
  const preview = name => path.join(web, 'preview', id + name + '.webp');
  const pixels = await image(mask).extractChannel(0).raw().toBuffer();
  const coverage = pixels.reduce((sum,c) => sum + c, 0) / (255 * pixels.length);
  if (!(coverage > .02 && coverage < .8)) throw Error('Vadná maska ' + id + ' ' + coverage);
  // Lossless: a JPEG-like ringing halo would recolour background and furniture.
  outputs.set(preview('-maska'), await image(mask).removeAlpha().webp({lossless:true}).toBuffer());
  for (const [i, light] of lights.entries()) {
    outputs.set(preview(light ? '-' + light : ''), await image(plates[i]).webp({quality:90}).toBuffer());
    outputs.set(path.join(process.cwd(), 'room-' + id + '-' + (light || 'den') + '.webp'),
      await image(photos[i]).webp({quality:94}).toBuffer());
  }
  outputs.set(path.join(web, 'thumbs', id + '.webp'),
    await image(photos[0]).resize(160,108).webp({quality:88}).toBuffer());
  console.log(id, props, 'stěna ' + (coverage * 100).toFixed(1) + ' %');
}

async function main() {
  if (!ids.every(id => allowed.includes(id))) throw Error('Použití: node qa/capture.cjs [krb detsky predsin]');
  const browser = await chromium.launch({headless:true, args:['--disable-background-networking',
    '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-dev-shm-usage']});
  const outputs = new Map(), errors = [];
  try {
    const page = await browser.newPage({viewport, deviceScaleFactor:1});
    page.on('pageerror', err => errors.push(err.message));
    page.on('console', msg => {
      if (msg.type() === 'error' || /se nenačetl/.test(msg.text())) errors.push(msg.text());
      if (['warning','error'].includes(msg.type())) console.warn(msg.text().slice(0,800));
    });
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== base) return route.abort();
      if (url.pathname === '/web/') return route.fulfill({contentType:'text/html', body:html});
      const file = path.resolve(web, '.' + decodeURIComponent(url.pathname).replace(/^\/web\//, '/'));
      if (!file.startsWith(web + path.sep) || !fs.existsSync(file)) return route.abort();
      return route.fulfill({path:file});
    });
    await page.goto(base + '/web/', {waitUntil:'networkidle'});
    await page.evaluate(prepare);
    for (const id of ids) {
      const result = await page.evaluate(([id,l]) => window.captureRoom(id,l), [id, lights]);
      await encode(id, result, outputs);
    }
    await page.evaluate(() => window.cleanup());
    if (errors.length) throw Error(errors.join('\n'));
  } finally { await browser.close(); }
  for (const [file, bytes] of outputs) {
    fs.mkdirSync(path.dirname(file), {recursive:true});
    fs.writeFileSync(file, bytes);
  }
  console.log('Uloženo souborů', outputs.size);
}
main().catch(err => { console.error(err); process.exitCode = 1; });
