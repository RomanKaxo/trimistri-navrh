/* Obývací pokoj jako skutečná 3D scéna (Three.js). Rozměry a světla převzaté z Blenderové scény vzorníku (rooms.py):
   stěna se stěrkou je v rovině z = 0, místnost je v z > 0 (Blender y = -z), okno v levé stěně. Rekvizity jsou vygenerované modely (modely/*.glb). */
import * as THREE from 'three';
import { groupFurniture } from './skupiny.js';
import { roomLighting, windowView } from './osvetleni.js';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { RectAreaLightUniformsLib } from 'three/addons/RectAreaLightUniformsLib.js';
// Na telefonu není potřeba stahovat celý řetězec postprocessingu.
const aoModules = () => Promise.all([
  import('three/addons/postprocessing/EffectComposer.js'),
  import('three/addons/postprocessing/RenderPass.js'),
  import('three/addons/postprocessing/GTAOPass.js'),
  import('three/addons/postprocessing/OutputPass.js')
]);

export const ROOM = { W: 5.4, H: 2.75, D: 5.5, win: { z0: 0.5, z1: 2.3, y0: 0.55, y1: 2.35 }, cam: [0.55, 1.3, 4.9], tgt: [0.05, 1.12, 0], lamp: [2.05, 1.5, 0.45] };

/* světelné režimy: slunce, světlo oblohy v okně, výplň prostředí, lampa */
const LIGHTS = {
  '': { sun:[3.25,0xffefd8], dir:[.71,-.34,-.57], sky:[10.8,0xeaf2ff], env:.275, lamp:0,
    near:[1.29,1.32,1.36], far:[.79,.76,.71], exposure:1.09, skyTop:'#a1c6ec', skyBot:'#fbfdff' },
  vecer: { sun:[2.26,0xffb779], dir:[.75,-.175,-.415], sky:[3.65,0xffe6d5], env:.18, lamp:5.25,
    near:[1.19,1.06,1.04], far:[.96,.81,.71], exposure:1.02, skyTop:'#949fc4', skyBot:'#ffcd96' },
  noc: { sun:[.36,0x9fbfff], dir:[.75,-.38,-.53], sky:[2.15,0x94baff], env:.095, lamp:6.25,
    near:[.72,.87,1.24], far:[1.03,.86,.75], exposure:1.04, skyTop:'#08132a', skyBot:'#274474' }
};


/* místnosti: stejná skořepina (stěna se stěrkou vzadu, okno vlevo), jiná podlaha, rekvizity, světlo.
   props: [soubor, velikost (m) podél osy, osa, x, z, otočení]; z = střed modelu od stěny; front = kam míří přední strana (+z do místnosti) */
export const ROOMS = {
  obyvak: { name: 'Obývací pokoj', floor: ['podlaha.webp', 1.3, 0.42, 0.25], rug: [0.2, 2.15, 3.2, 2.2], art: [2.7], lamp: [2.05, 1.5, 0.45], lampColor: 0xffb36b,
    props: [['sofa.glb', 2.3, 'z', 0.2, 1.0, -Math.PI / 2], ['stolek.glb', 1.0, 'x', 0.25, 2.1, 0], ['lampa.glb', 1.65, 'y', 2.05, 0.45, 0], ['kvetina.glb', 1.5, 'y', -2.15, 0.45, 0],
      ['kreslo.glb', 1.05, 'y', -1.75, 1.45, 0.5], ['vaza.glb', 1.0, 'y', 2.35, 1.25, 0]] },
  loznice: { name: 'Ložnice', floor: ['podlaha.webp', 1.3, 0.42, 0.25], rug: [0.2, 1.7, 3.0, 2.3], art: [2.7], lamp: [-1.2, 1.01, 0.3], lampColor: 0xffb36b,
    props: [['postel.glb', 2.05, 'z', 0.2, 1.05, -Math.PI / 2], ['nocni.glb', 0.6, 'y', -1.2, 0.3, 0], ['nocni.glb', 0.6, 'y', 1.6, 0.3, 0], ['kvetina.glb', 1.5, 'y', -2.15, 2.4, 0], ['kreslo.glb', 1.05, 'y', 2.1, 2.5, 2.5]] },
  kuchyn: { name: 'Kuchyň', floor: ['dlazdice.webp', 1.8, 0.3, 0.6], rug: null, art: null, lamp: [0.1, 2.52, 1.9], lampColor: 0xffc890,
    props: [['linka.glb', 3.2, 'z', 0.0, 0.35, -Math.PI / 2], ['ostruvek.glb', 2.0, 'z', 0.1, 2.0, -Math.PI / 2], ['kvetina.glb', 1.5, 'y', -2.2, 0.5, 0]] },
  krb: { name: 'Krb', cam: [1.85,1.3,4.55], floor: ['podlaha.webp', 1.3, 0.42, 0.25], rug: [0.2, 2.4, 3.2, 2.2], art: [2.7], lamp: [.2,.52,.62], lampColor: 0xff8a3a, lampPower: .6, make: () => import('./krb.js'),
    props: [['stolek.glb', 1.0, 'x', 0.25, 2.0, 0], ['kreslo.glb', 1.05, 'y', -1.6, 1.8, 0.66], ['kreslo.glb', 1.05, 'y', 2.0, 1.8, 2.48], ['kvetina.glb', 1.5, 'y', -2.15, 0.45, 0], ['vaza.glb', 1.0, 'y', 2.35, 0.7, 0]] },
  detsky: { name: 'Dětský pokoj', floor: ['podlaha.webp', 1.3, .42, .25], rug: [.05, 2.1, 3, 2.1], art: null,
    lamp: [1.93, 1.085, .36], lampColor: 0xffc58a, lampPower: .5, make: () => import('./detsky.js'), props: [] },
  predsin: { name: 'Předsíň', floor: ['dlazdice.webp', 1.8, .34, .45], rug: [.05, 2.1, 2.95, 1.22], art: null,
    lamp: [1.71, 1.235, .295], lampColor: 0xffc888, lampPower: .54, make: () => import('./predsin.js'),
    props: [['kvetina.glb', 1.3, 'y', 2.25, .86, 0]] },
  koupelna: { name: 'Koupelna', floor: ['dlazdice.webp', 1.8, 0.28, 0.7], rug: null, art: null, lamp: [1.5, 2.12, 0.62], lampColor: 0xffd9a8,
    props: [['vana.glb', 1.7, 'x', -1.0, 0.7, 0], ['umyvadlo.glb', 1.9, 'y', 1.5, 0.25, -Math.PI / 2], ['kvetina.glb', 1.5, 'y', 2.25, 1.1, 0]] }
};

// Detail vzorkuje pouze červený kanál. Výpočet sdílíme mezi místnostmi,
// na GPU se nahrává jedna složka místo čtyř. Okraje na sebe navazují.
const detailMaps = new Map();
function grain(N) {
  if (detailMaps.has(N)) return detailMaps.get(N);
  let seed = 7, weight = 0;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const data = new Uint8Array(N * N), sum = new Float32Array(N * N);
  for (const [f, amplitude] of [[16, .55], [32, .7], [64, .5], [128, .42], [256, .36]]) {
    const grid = Float32Array.from({ length: f * f }, rnd);
    const step = N / f, mix = new Float32Array(step);
    for (let i = 0; i < step; ++i) {
      const t = i / step;
      mix[i] = t * t * (3 - 2 * t);
    }
    for (let y = 0; y < N; ++y) {
      const a = Math.floor(y / step) * f, b = (a + f) % grid.length, v = mix[y % step];
      let offset = y * N;
      for (let x = 0; x < f; ++x) {
        const next = (x + 1) % f;
        const left = grid[a + x] * (1 - v) + grid[b + x] * v;
        const right = grid[a + next] * (1 - v) + grid[b + next] * v;
        for (let j = 0; j < step; ++j) sum[offset++] += amplitude * (left + (right - left) * mix[j]);
      }
    }
    weight += amplitude;
  }
  for (let i = 0; i < sum.length; ++i) {
    data[i] = Math.max(0, Math.min(255, Math.round(((sum[i] / weight - .5) * 2.4 + .5) * 255)));
  }
  detailMaps.set(N, data);
  return data;
}

function detailTexture(N, anisotropy) {
  const t = new THREE.DataTexture(grain(N), N, N, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = anisotropy; t.needsUpdate = true;
  return t;
}

// Stejný model může mít více instancí. Materiál nastavíme jen před klonováním.
// Jedna bezešvá mapa na materiál. RG = sklon, B = výška vláken / změna drsnosti.
// Opakování odpovídá hustotě UV konkrétního GLB, nikoliv rozměru celé místnosti.
const surfaces = {
  sofa: ['weave', 29, .25, .71], kreslo: ['loop', 15, .55, .14],
  postel: ['linen', 26, .21, .78], stolek: ['oak', 8, .15, .81],
  nocni: ['oak', 7, .12, .78], ostruvek: ['oak', 14, .11, .68],
  linka: ['steel', 18, .025, .24], lampa: ['steel', 7, .08, .55],
  vaza: ['glaze', 9, .065, .76]
};

function furnitureMaterial(mesh, file, anisotropy, micro) {
  let mat = mesh.material;
  const key = file.slice(0, -4), surface = surfaces[key];
  // Nové samostatné části používají barvu vrcholů jako pigment, nikoli AO.
  if (mat.name === 'ceramics') return mat;
  if (mat.name === 'plumes') {
    mat.customProgramCacheKey = () => 'pampa';
    mat.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `$&
        // Světlo procházející světlejšími vlákny na koncích lat.
        #if NUM_DIR_LIGHTS > 0
          reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color
            * .12 * max(0., -dot(normal, directionalLights[0].direction));
        #endif
      `);
    };
    return mat;
  }
  const cloth = ['sofa', 'kreslo', 'postel'].includes(key);
  const wood = ['stolek', 'nocni'].includes(key);
  for (const map of [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap]) {
    if (map) map.anisotropy = anisotropy;
  }
  if (cloth || wood) {
    const physical = new THREE.MeshPhysicalMaterial();
    THREE.MeshStandardMaterial.prototype.copy.call(physical, mat);
    physical.defines = { STANDARD: '', PHYSICAL: '' };
    mesh.material = mat = physical;
    if (cloth) {
      mat.sheen = key === 'postel' ? .24 : .38;
      mat.sheenColor.setHex(0xf5dfc5);
      mat.sheenRoughness = .86;
      mat.sheenColorMap = mat.map;
    } else {
      mat.clearcoat = .055;
      mat.clearcoatRoughness = .56;
    }
  }
  if (surface) mat.normalScale.multiplyScalar(surface[3]);
  if (key === 'kvetina') mat.normalScale.multiplyScalar(.42);
  // Uložení na materiálu zapojí sdílenou mapu do dispose() místnosti.
  mat.microMap = micro;
  mat.customProgramCacheKey = () => 'furniture-3-' + key + (micro ? '-detail' : '');
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vFurniture;\n' + shader.vertexShader.replace(
      '#include <project_vertex>', '$&\n vFurniture = (modelMatrix * vec4(transformed, 1.)).xyz;');
    let fs = 'varying vec3 vFurniture;\n' + shader.fragmentShader;
    if (micro) {
      shader.uniforms.uFibre = { value: micro };
      fs = 'uniform sampler2D uFibre;\n' + fs.replace('#include <roughnessmap_fragment>', `$&
        vec2 fibreUv = vNormalMapUv * ${surface[1]}.0;
        // Mipy a útlum pod rozlišovací schopností pixelu včetně šikmých ploch.
        vec2 footprint = fwidth(fibreUv);
        float resolve = 1. - smoothstep(.017, .052, max(footprint.x, footprint.y));
        vec3 fibre = (texture2D(uFibre, fibreUv).rgb - .502) * resolve;
        ${key === 'kreslo' ? 'fibre *= .42 * smoothstep(.18,.24,vFurniture.y) * (1. - smoothstep(.006,.034,length(footprint)));' : ''}
        roughnessFactor -= fibre.b * .19;
        ${key === 'lampa' ? 'diffuseColor.rgb *= 1. + .57*fibre.b*smoothstep(1.29,1.32,vFurniture.y);' : ''}
        diffuseColor.rgb *= 1. + fibre.b * ${key === 'kreslo' ? '.43' : cloth ? '.46' : '.09'};
      `).replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace(
        'mapN.xy *= normalScale;', '$&\n mapN.xy += fibre.xy * ' + surface[2] + ';'));
    }
    const finish = cloth ? `
      roughnessFactor = clamp(roughnessFactor, .76, .99);
      ${key === 'sofa' ? `
        // Mělké sklady u paty opěradel, směrem nahoru rychle mizí.
        float foldY = vFurniture.y - .465;
        float folds = sin(vFurniture.x*96. + 2.8*sin(9.*vFurniture.x + 7.*foldY) + 15.*foldY);
        float tension = exp(-85.*foldY*foldY) * smoothstep(.2,.94,sin(17.*vFurniture.x + foldY*3.));
        diffuseColor.rgb *= 1. + .105*tension*folds;` : ''}
      // Širší změny vlasu přežijí i v mipmapách celkového záběru.
      vec3 p = vFurniture * vec3(13., 23., 17.);
      float nap = sin(p.x + sin(p.z))*sin(p.y + p.z);
      diffuseColor.rgb *= vec3(1.02,.985,.94) * (.95 + .069*nap + .034*sin(2.7*p.x + p.y - p.z));
      ${key === 'postel' ? `
        float frame = 1. - smoothstep(.305,.36,vFurniture.y);
        float hem = 1. - smoothstep(.006,.026,abs(vFurniture.y-.655));
        diffuseColor.rgb *= mix(vec3(1.), vec3(.74,.91,1.14),frame);
        diffuseColor.rgb *= 1. - .12*hem*smoothstep(1.35,1.8,vFurniture.z);
        roughnessFactor = mix(roughnessFactor,.62,frame);` : ''}
    ` : key === 'lampa' ? `
      vec2 radial = vFurniture.xz - vec2(2.05,.45);
      float shade = smoothstep(1.29,1.32,vFurniture.y);
      float seamX = dot(radial,vec2(.82,.572));
      float seam = 1.-smoothstep(.001,.004+fwidth(seamX),abs(seamX));
      float rim = 1.-smoothstep(.002,.009,abs(abs(vFurniture.y-1.48)-.162));
      float trim = 1.-shade*(.31*seam+.22*rim);
      diffuseColor.rgb = mix(vec3(.16,.135,.11),diffuseColor.rgb*trim,shade);
      totalEmissiveRadiance *= trim;
    ` : key === 'linka' || key === 'ostruvek' ? `
      float level = ${key === 'linka' ? '1.22' : '1.029'};
      float edge = vFurniture.y-level;
      float lip = 1.-smoothstep(.001,.005,abs(edge+.004));
      float under = 1.-smoothstep(.002,.022,abs(edge+.059));
      diffuseColor.rgb *= 1. + .24*lip - .27*under;
      float tap = smoothstep(level+.01,level+.035,vFurniture.y)
        * smoothstep(${key === 'linka' ? '.93,1.04' : '-.09,.025'},vFurniture.x);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.21,.185,.15),tap);
      metalnessFactor = mix(metalnessFactor,.82,tap);
      roughnessFactor = mix(roughnessFactor,.235,tap);
      ${key === 'linka' ? `
      // Čtyři úchytky leží před čely. Potlačíme šmouhy ze zdrojového atlasu.
      float handle = smoothstep(.831,.839,vFurniture.z)
        * (1.-smoothstep(.018,.026,abs(vFurniture.y-1.121)));
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.102,.085,.064),handle*.91);
      roughnessFactor = mix(roughnessFactor,.33,handle);
      metalnessFactor = mix(metalnessFactor,.74,handle);` : `
      float seat = smoothstep(2.15,2.24,vFurniture.z)*(1.-smoothstep(.79,.83,vFurniture.y));
      diffuseColor.rgb *= mix(vec3(1.),vec3(.77,.94,1.14),seat);
      roughnessFactor = max(roughnessFactor,.57*seat);`}
    ` : key === 'kvetina' ? `
      float leaf = smoothstep(.008,.045,diffuseColor.g - max(diffuseColor.r,diffuseColor.b));
      roughnessFactor = max(roughnessFactor, mix(.58,.87,leaf));
      diffuseColor.rgb *= mix(vec3(1.), vec3(.62,.54,.73), leaf);
    ` : key === 'vaza' ? `
      roughnessFactor = .39 + .16*roughnessFactor;
    ` : wood ? `
      float oak = ${key === 'stolek' ? 'smoothstep(.34,.36,vFurniture.y)' : '1.'};
      diffuseColor.rgb *= mix(vec3(1.),vec3(.73,.92,1.21),oak);
      roughnessFactor = clamp(roughnessFactor,.56,.78);
      ${key === 'stolek' ? `
        float bevel = 1.-smoothstep(.001,.005,abs(vFurniture.y-.415));
        diffuseColor.rgb *= 1. + .25*bevel - .17*(1.-smoothstep(.35,.38,vFurniture.y))*oak;` : ''}
    ` : '';
    fs = fs.replace('#include <metalnessmap_fragment>', '$&\n' + finish);
    // COLOR_0 nese dostupnost okolního světla. Přímé slunce má vlastní stín.
    if (mat.vertexColors) {
      fs = fs.replace('#include <color_fragment>', '')
        .replace('#include <aomap_fragment>', `$&
          reflectedLight.indirectDiffuse *= vColor.rgb;
          reflectedLight.indirectSpecular *= vColor.rgb;
        `);
    }
    shader.fragmentShader = fs.replace('#include <lights_fragment_end>', `$&
      float floorReturn = 1. - smoothstep(0., 1.2, vFurniture.y);
      ${surface || key === 'kvetina' ? `
        float contact = (.60 + .40*smoothstep(.0,.115,vFurniture.y))
          * (.72 + .28*smoothstep(.0,.29,vFurniture.z));
        reflectedLight.indirectDiffuse *= contact * (vec3(1.) + floorReturn * vec3(.20,.045,-.055));
        reflectedLight.indirectSpecular *= contact;
      ` : 'reflectedLight.indirectDiffuse *= vec3(1.) + floorReturn * vec3(.19,.071,.008);'}
      ${key === 'kvetina' ? `
        #if NUM_DIR_LIGHTS > 0
          float back = max(0., -dot(normal, directionalLights[0].direction));
          reflectedLight.directDiffuse += leaf * back * diffuseColor.rgb
            * directionalLights[0].color * vec3(.12,.105,.05);
        #endif` : ''}
    `);
  };
  return mat;
}

async function roomAssets(base, room, anisotropy, layoutMatches, wallMat, hq) {
  const loader = new GLTFLoader(), textureLoader = new THREE.TextureLoader();
  const models = new Map(), reflections = new Map();
  const decoder = hq && room.props.length
    ? import('../vendor/three/meshopt_decoder.js').then(({ MeshoptDecoder }) => {
        if (!MeshoptDecoder.supported) return false;
        loader.setMeshoptDecoder(MeshoptDecoder);
        return true;
      }).catch(() => false)
    : false;

  const tiles = new Map();
  function tile(file) {
    const name = file === 'lampa.glb' ? 'linen' : surfaces[file.slice(0, -4)]?.[0];
    if (!name) return null;
    if (!tiles.has(name)) tiles.set(name, textureLoader.loadAsync(base + 'tex/' + name + '.webp').then(map => {
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.anisotropy = Math.min(4, anisotropy);
      return map;
    }).catch(() => null));
    return tiles.get(name);
  }
  // Keep colour and cutout edges at native resolution. Small props can
  // share a lower-resolution normal/ORM bitmap across all their instances.
  async function reduceMaps(scene, file, size) {
    if (!globalThis.createImageBitmap || !['lampa.glb','vaza.glb','nocni.glb','kvetina.glb'].includes(file)) return;
    const sources = new Set();
    scene.traverse(({material:m}) => {
      for (const map of [m?.normalMap, m?.roughnessMap, m?.metalnessMap]) {
        if (map?.image?.width > size && map.source !== m.map?.source) sources.add(map.source);
      }
    });
    for (const source of sources) {
      const image = source.data;
      try {
        source.data = await createImageBitmap(image, {resizeWidth:size, resizeHeight:size,
          resizeQuality:'high', colorSpaceConversion:'none', premultiplyAlpha:'none'});
        if (!THREE.Cache.enabled) image.close?.();
      } catch { /* Older browsers keep the original bitmap. */ }
    }
  }
  async function model(file) {
    if (await decoder) {
      try {
        const { scene } = await loader.loadAsync(base + 'modely/hq/' + file);
        const [micro] = await Promise.all([tile(file), reduceMaps(scene, file, 1024)]);
        scene.traverse(obj => {
          if (!obj.isMesh) return;
          const mat = furnitureMaterial(obj, file, anisotropy, micro);
          reflections.set(mat, file === 'lampa.glb' ? 1.4 : mat.sheen ? .94 : 1.10);
        });
        return scene;
      } catch (error) {
        console.warn('Používám lehký model ' + file, error);
      }
    }
    try {
      const { scene } = await loader.loadAsync(base + 'modely/' + file);
      await reduceMaps(scene, file, 512);
      return scene;
    } catch {
      console.warn('Model ' + file + ' se nenačetl.');
      return null;
    }
  }
  for (const [file] of room.props) {
    if (!models.has(file)) models.set(file, model(file));
  }
  const texture = async (file, repeat = [1, 1]) => {
    try {
      const map = await textureLoader.loadAsync(base + 'tex/' + file);
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.repeat.set(...repeat); map.anisotropy = anisotropy; map.colorSpace = THREE.SRGBColorSpace;
      return map;
    } catch {
      console.warn('Textura ' + file + ' se nenačetla.');
      return null;
    }
  };
  const roomName = Object.keys(ROOMS).find(key => ROOMS[key] === room);
  // Only these interiors need the extra tiles. Keep builders synchronous
  // and apply material hooks after groupFurniture has cloned the batches.
  async function furnishings() {
    const names = { detsky:'oak glaze weave loop linen', predsin:'oak glaze weave loop linen steel',
      koupelna:'oak glaze steel' }[roomName];
    const kit = hq && names ? await import('./predsin.js').then(m=>m.finishes(base,names)) : null;
    if (room.make) {
      const mod = await room.make();
      const group = groupFurniture(mod.default(wallMat, ROOM, kit));
      return kit ? kit.finish(group) : group;
    }
    if (room !== ROOMS.koupelna || !kit || !layoutMatches) return null;
    const [bath,basin] = await Promise.all([models.get('vana.glb'),models.get('umyvadlo.glb')]);
    const root = new THREE.Group();
    // The compressed meshes have a single atlas each. Preserve baked AO
    // and normal maps while separating the finishes in world coordinates.
    for (const model of [bath,basin]) {
      const mat = model?.getObjectByProperty('isMesh',true)?.material;
      if (!mat || !reflections.has(mat)) continue;
      const tub = model === bath;
      mat.normalScale.setScalar(tub ? .24 : .48);
      const original = mat.onBeforeCompile;
      mat.customProgramCacheKey = ()=>'bath-'+tub;
      mat.microMap = tub ? kit.tiles.glaze : kit.tiles.oak;
      mat.metalGrain = kit.tiles.steel;
      if (!mat.microMap || !mat.metalGrain) continue;
      mat.onBeforeCompile = shader=>{
        original.call(mat,shader);
        shader.uniforms.uSurface = {value:mat.microMap};
        shader.uniforms.uBrush = {value:mat.metalGrain};
        shader.fragmentShader = 'uniform sampler2D uSurface,uBrush;\n'+shader.fragmentShader.replace(
          '#include <metalnessmap_fragment>', `$&
          vec3 b = vFurniture;
          float grain = texture2D(uSurface,vec2(b.x+.47*b.z,b.y+.24*b.z)*vec2(1.6,4.)).b-.5;
          float brush = texture2D(uBrush,b.xy*5.).b-.5;
          float metal = ${tub ? 'float(b.y>.73 || (b.z>1.13 && b.x>-.845 && b.x<-.54 && (b.y<.56 || diffuseColor.r<.28)) || diffuseColor.r<.048)'
             : 'float(b.y>.745 || (b.y<.53 && b.z>.71))'};
          float wood = ${tub ? '0.' : 'float(b.y<.599)'};
          roughnessFactor = mix(.21+.09*grain,.48-.16*grain,wood);
          diffuseColor.rgb = mix(vec3(.82,.804,.76)*(.99+.046*grain),diffuseColor.rgb*(.85+.52*grain),wood);
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.085,.077,.068)*(1.+.21*brush),metal);
          roughnessFactor = mix(roughnessFactor,.24+.11*brush,metal);
          metalnessFactor = .81*metal;`);
      };
    }
    const add=(g,m,x,y,z)=>{
      const o=new THREE.Mesh(g,m);
      o.position.set(x,y,z); o.castShadow=o.receiveShadow=true;root.add(o);return o;
    };
    if (bath) {
      const baseMat=new THREE.MeshStandardMaterial({color:0xc9beb0,roughness:.43});
      add(new THREE.CylinderGeometry(.614,.562,.161,56),baseMat,-1,.082,.66).scale.z=.65;
      kit.contact(root,-1,.002,.66,1.94,1.26,.62);
    }
    if (basin) {
      const rim=new THREE.MeshStandardMaterial({color:0x9e7c51,metalness:.78,roughness:.29});
      kit.mirror(root,1.504,1.427,.318,.455);
      add(new THREE.TorusGeometry(.46,.009,8,72),rim,1.504,1.427,.319);
      // Amber soap dispenser with pump and a shallow ceramic tray.
      const amber=new THREE.MeshStandardMaterial({color:0x603322,roughness:.23});
      const china=new THREE.MeshStandardMaterial({color:0xe1d7c3,roughness:.29});
      const profile=[[0,0],[.041,0],[.045,.007],[.045,.115],[.041,.124],[.019,.134],[.019,.15],[0,.15]];
      add(new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),24),amber,1.043,.606,.37);
      add(new THREE.CylinderGeometry(.023,.023,.028,20),rim,1.043,.757,.37);
      add(new THREE.CylinderGeometry(.007,.007,.026,12),rim,1.043,.78,.37);
      add(new THREE.BoxGeometry(.061,.009,.014),rim,1.063,.794,.37);
      add(new THREE.CylinderGeometry(.092,.077,.022,32),china,1.043,.597,.37).scale.x=.8;
      kit.contact(root,1.043,.598,.37,.22,.26);
    }
    return root;
  }
  const [floor, art, rug, items, interior, visibility] = await Promise.all([
    texture(room.floor[0]), room.art && texture('obraz.webp'),
    room.rug && texture('koberec.webp', [room.rug[2] / .8, room.rug[3] / .8]),
    Promise.all(room.props.map(([file]) => models.get(file))),
    furnishings(),
    !layoutMatches ? null : texture((hq && room.props.length ? 'hq-light-' : 'light-') + roomName + '.webp' + (room.make ? '?v=8' : '')).then(map => {
      if (!map) return null;
      map.colorSpace = THREE.NoColorSpace; map.flipY = false;
      map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
      return map;
    })
  ]);
  return { floor, art, rug, items, interior, visibility, reflections };
}

// Všechny místnosti mají stejnou obálku. r187 vynutí u PMREM alespoň
// 256 px na stěnu, proto ji připravíme jen jednou. Odraz okna a lampy
// se mění přes RectAreaLight, PointLight a místní zabarvení v roomLighting.
export function createEnvironment(renderer) {
  const pm = new THREE.PMREMGenerator(renderer);
  const proxy = new THREE.Scene(), box = new THREE.BoxGeometry();
  const { W, H, D, win } = ROOM;
  function panel(x,y,z,w,h,d,color,power) {
    const material = new THREE.MeshBasicMaterial({color, side:THREE.DoubleSide});
    material.color.multiplyScalar(power);
    const mesh = new THREE.Mesh(box, material);
    mesh.position.set(x,y,z);
    mesh.scale.set(w,h,d);
    proxy.add(mesh);
  }
  panel(0,H/2,D/2,W,H,D,0xfffaf4,.84);
  panel(0,.01,D/2,W,.01,D,0xc0a78c,.85);
  panel(0,H-.01,D/2,W,.01,D,0xfffcf8,1.23);
  panel(-W/2+.02,(win.y0+win.y1)/2,(win.z0+win.z1)/2,.01,
    win.y1-win.y0,win.z1-win.z0,0xecf3ff,6.8);
  try {
    return pm.fromScene(proxy,.035,.02,16,{
      position:new THREE.Vector3(0,H/2,.08)
    });
  } finally {
    box.dispose();
    for (const mesh of proxy.children) mesh.material.dispose();
    pm.dispose();
  }
}

export async function createScene(canvas, opts = {}) {
  const R = ROOMS[opts.room] || ROOMS.obyvak;
  const renderer = opts.renderer || new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const maxAni = Math.min(renderer.capabilities.getMaxAnisotropy(), opts.lite ? 4 : 8);
  const useAO = (opts.ao ?? !opts.lite) && renderer.extensions.has('EXT_color_buffer_float');
  const wallMat = new THREE.MeshPhysicalMaterial({ color: 0xaaaaaa, roughness: 0.9 });
  // Na telefonu ponecháme malou sadu i při ručním zvýšení detailu stěrky.
  const hq = !opts.medium && !opts.lite && !matchMedia('(pointer:coarse)').matches && !navigator.maxTouchPoints;
  const layoutMatches = !opts.yaws;
  const assets = roomAssets(opts.base || './', R, maxAni, layoutMatches, wallMat, hq);
  const ao = useAO ? aoModules().catch(() => null) : null;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  if (!THREE.UniformsLib.LTC_FLOAT_1) RectAreaLightUniformsLib.init();

  const scene = new THREE.Scene();
  const environment = opts.environment || createEnvironment(renderer);
  scene.environment = environment.texture;

  const { W, H, D, win } = ROOM, t = 0.12;
  const white = new THREE.MeshStandardMaterial({ color: 0xe6dfd2, roughness: 0.92 });
  // The interior faces meet exactly. Use the outer shell in the shadow
  // pass so PCF taps at a seam cannot let sunlight through a closed corner.
  white.shadowSide = THREE.FrontSide;
  const frameM = new THREE.MeshStandardMaterial({ color: 0xe6e5e0, roughness: 0.4 });
  const box = (m, sx, sy, sz, x, y, z, cast = true) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); b.position.set(x, y, z); b.castShadow = cast; b.receiveShadow = true; scene.add(b); return b; };

  /* stěna se stěrkou: materiál doplní pečení map */
  /* jemný detail štuku (zrno, drobné nerovnosti) dlaždicový po 30 cm; dohání rozlišení mapy, když se kamera přiblíží */
  const detail = detailTexture(opts.lite ? 512 : 1024, maxAni);
  wallMat.userData.detail = { amp: 0.00032, rough: 0.22 };
  /* fotka skutečného vzorku: k = (síla kresby, síla reliéfu, drsnost plotny, drsnost kráterů), tile = počet dlaždic přes stěnu */
  wallMat.userData.photo = { tex: null, rough: null, k: new THREE.Vector4(0, 0, .6, .95), k2: new THREE.Vector2(1, 0), k3: new THREE.Vector4(0, .5, 1, 0), tile: new THREE.Vector2(1, 1) };
  /* Honza 15. 12.: speciální odstíny Encanta mění barvu podle toho, zda se díváte zleva, nebo zprava (0 ne, 1 ORO 12, 2 GOLD 07) */
  wallMat.userData.flip = { value: 0 };
  wallMat.userData.side = { value: 0 }; // -1 zleva, 0 výchozí pohled, 1 zprava
  wallMat.onBeforeCompile = sh => {
    sh.uniforms.uFlip = wallMat.userData.flip;
    sh.uniforms.uSide = wallMat.userData.side;
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  if (uFlip > 0.) {
    float side = uSide;
    vec3 tl = uFlip < 1.5 ? vec3(.82, .68, 1.5) : vec3(.55, 1.12, 1.3);
    vec3 tr = uFlip < 1.5 ? vec3(1.45, .98, .5) : vec3(1.36, 1.04, .5);
    diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)) * (side < 0. ? tl : tr), .78 * abs(side));
  }`).replace('void main() {', 'uniform float uFlip, uSide;\nvoid main() {');
    sh.uniforms.uDetail = { value: detail }; sh.uniforms.uDS = { value: new THREE.Vector2(W / 0.3, H / 0.3) };
    const ph = wallMat.userData.photo;
    sh.uniforms.uPhoto = { get value() { return ph.tex; } }; sh.uniforms.uPhotoR = { get value() { return ph.rough; } }; sh.uniforms.uPh = { value: ph.k }; sh.uniforms.uPh2 = { value: ph.k2 }; sh.uniforms.uPh3 = { value: ph.k3 }; sh.uniforms.uPhTile = { value: ph.tile };
    sh.uniforms.uDAmp = { get value() { return wallMat.userData.detail.amp; } }; sh.uniforms.uDRough = { get value() { return wallMat.userData.detail.rough; } };
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec2 vDUv;\nvoid main() {').replace('#include <uv_vertex>', '#include <uv_vertex>\n  vDUv = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `varying vec2 vDUv; uniform sampler2D uDetail; uniform vec2 uDS; uniform float uDAmp, uDRough;
uniform sampler2D uPhoto, uPhotoR; uniform vec4 uPh; uniform vec2 uPh2; uniform vec2 uPhTile; uniform vec4 uPh3;
float phN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); float a = fract(sin(dot(i, vec2(41.3, 289.1))) * 43758.5453), b = fract(sin(dot(i + vec2(1., 0.), vec2(41.3, 289.1))) * 43758.5453), c = fract(sin(dot(i + vec2(0., 1.), vec2(41.3, 289.1))) * 43758.5453), d = fract(sin(dot(i + 1., vec2(41.3, 289.1))) * 43758.5453); return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
/* fotka vzorku bez viditelného opakování: tři náhodně posunuté výřezy v šestiúhelníkové síti, ostré prolnutí zachová kontrast */
vec2 phHash(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
vec4 phTex(vec2 uv){
  vec2 sk = mat2(1., 0., -.57735027, 1.15470054) * uv * .7, id = floor(sk); vec3 f = vec3(fract(sk), 0.); f.z = 1. - f.x - f.y;
  vec2 a, b, c; vec3 w;
  if (f.z > 0.) { w = vec3(f.z, f.y, f.x); a = id; b = id + vec2(0., 1.); c = id + vec2(1., 0.); }
  else { w = vec3(-f.z, 1. - f.y, 1. - f.x); a = id + 1.; b = id + vec2(1., 0.); c = id + vec2(0., 1.); }
  w = pow(w, vec3(9.)); w /= w.x + w.y + w.z;
  vec2 ua = uv + phHash(a), ub = uv + phHash(b), uc = uv + phHash(c);
  return vec4((texture2D(uPhoto, ua) * w.x + texture2D(uPhoto, ub) * w.y + texture2D(uPhoto, uc) * w.z).rgb,
    texture2D(uPhotoR, ua).r * w.x + texture2D(uPhotoR, ub).r * w.y + texture2D(uPhotoR, uc).r * w.z);
}
vec4 phS = vec4(.5, .5, .5, 0.);
void main() {`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  if (uPh.x > 0.) { phS = phTex(vDUv * uPhTile);
    /* skutečná stěna: hrubá struktura jen v nepravidelných ostrovech, mezi nimi zahlazená světlejší plocha */
    if (uPh3.x > 0.) { vec2 pm = mat2(.9, -.44, .44, .9) * (vDUv * vec2(5.4, 2.75)) * vec2(uPh3.x, uPh3.x * uPh3.z);
      pm += (vec2(phN(pm * 1.7 + 3.), phN(pm * 1.7 + 9.)) - .5) * .9;
      float n = phN(pm) * .58 + phN(pm * 2.3 + 7.) * .28 + phN(pm * 5.3 + 2.) * .14 + (phS.a - .3) * .22;
      float mk = smoothstep(uPh3.y - .05, uPh3.y + .05, n), cl = phN(pm * .8 + 20.) - .5;
      phS = mix(vec4(.5, .5, .5, 0.), phS, mk);
      diffuseColor.rgb *= mix(1. + uPh3.w + cl * uPh3.w, 1. - uPh3.w * .8, mk); }
    /* záporné uPh3.x: fotka jen tam, kde vypočítaný povrch má propadlou krupici (dutiny v pečené mapě) */
    #ifdef USE_ROUGHNESSMAP
    if (uPh3.x < 0.) phS = mix(vec4(.5, .5, .5, 0.), phS, clamp((1. - texture2D(roughnessMap, vRoughnessMapUv).r) / .1, 0., 1.));
    #endif
    diffuseColor.rgb *= max(1. + (phS.b - .5) * 2.2 * uPh.x, .05); }`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  if (uPh.x > 0.) metalnessFactor = clamp(metalnessFactor * (1. + (phS.b - .5) * 2. * uPh2.y), 0., 1.);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  float dh0 = texture2D(uDetail, vDUv * uDS).r; roughnessFactor = clamp(roughnessFactor * (1.0 - uDRough * 0.5 + uDRough * dh0), 0.05, 1.0);\n  if (uPh.x > 0.) roughnessFactor = mix(roughnessFactor, mix(uPh.z, uPh.w, phS.a), uPh2.x);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { vec2 dH = vec2(dFdx(dh0), dFdy(dh0)) * uDAmp;
    vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
    float det = dot(sx, r1) * faceDirection; vec3 grad = sign(det) * (dH.x * r1 + dH.y * r2); normal = normalize(abs(det) * normal - grad); }
  #ifdef USE_NORMALMAP_TANGENTSPACE
  if (uPh.x > 0.) { vec2 ps = (phS.rg - .5) * 2. * uPh.y; normal = normalize(normal + tbn[0] * ps.x + tbn[1] * ps.y); }
  #endif`);
  };
  /* Honza + Jakub 15. 12.: v krbu je stěrka jen na samotném krbu, stěna zůstává hladká bílá */
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(W, H), R === ROOMS.krb ? new THREE.MeshStandardMaterial({ color: 0xe9e6e0, roughness: 0.95 }) : wallMat); wall.position.set(0, H / 2, 0); wall.receiveShadow = true; scene.add(wall);
  box(white, W + 2 * t, H, t, 0, H / 2, -t / 2 - 0.002);

  const [{ floor: floorTex, art: artT, rug: rugT, items, interior, visibility, reflections }, passes] = await Promise.all([assets, ao]);
  const floorM = new THREE.MeshPhysicalMaterial({ map: floorTex, color: floorTex ? 0xffffff : 0xb69c81, roughness: R.floor[2], bumpMap: floorTex, bumpScale: R.floor[0].startsWith('dlazdice') ? 0.004 : 0.009, clearcoat: R.floor[3], clearcoatRoughness: 0.24 });
  // Jediný vzorek původní mapy. Zvýrazní póry a spáry i v nízkém úhlu.
  const tileFloor = R.floor[0].startsWith('dlazdice');
  floorM.customProgramCacheKey = () => tileFloor ? 'tile' : 'oak';
  floorM.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      #ifdef USE_MAP
        diffuseColor.rgb *= clamp(1.0 + (diffuseColor.g - ${tileFloor ? '.54' : '.36'}) * .88, .68, 1.15);
      #endif`);
  };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W + 2 * t, D + 2), floorM);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, D / 2); floor.receiveShadow = true;
  /* dlaždice textury = R.floor[1] m */
  floor.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * ((i % 2) ? (D + 2) / R.floor[1] : (W + 2 * t) / R.floor[1]); });
  scene.add(floor);
  const ceiling = box(new THREE.MeshStandardMaterial({ color: 0xece8e0, roughness: 0.9 }), W + 2 * t, t, D + 2, 0, H + t / 2, D / 2);
  ceiling.material.shadowSide = THREE.FrontSide;
  box(white, t, H, D + 2, W / 2 + t / 2, H / 2, D / 2);
  box(white, W + 2 * t, H, t, 0, H / 2, D + t / 2 + 1);
  /* levá stěna s oknem */
  const X = -W / 2 - t / 2, L = D + 2;
  box(white, t, H, win.z0 + 1, X, H / 2, (win.z0 - 1) / 2);
  box(white, t, H, L - win.z1 - 1, X, H / 2, (win.z1 + L - 1) / 2);
  box(white, t, win.y0, win.z1 - win.z0, X, win.y0 / 2, (win.z0 + win.z1) / 2);
  box(white, t, H - win.y1, win.z1 - win.z0, X, (win.y1 + H) / 2, (win.z0 + win.z1) / 2);
  const wz = (win.z0 + win.z1) / 2, wy = (win.y0 + win.y1) / 2, ww = win.z1 - win.z0, wh = win.y1 - win.y0;
  // Profil křídla, těsnění a okenní kování sdílejí jeden instancovaný kvádr.
  const profiles = [], trim = [];
  function join(parts, material, cast) {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), material, parts.length);
    parts.forEach(([color,x,y,z,w,h,d],i) => {
      mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(w,h,d).setPosition(x,y,z));
      mesh.setColorAt(i, new THREE.Color(color));
    });
    mesh.receiveShadow = true;
    mesh.castShadow = cast;
    scene.add(mesh);
  }
  const ivory = 0xfffdf7, shadow = 0x918a7f;
  for (const [dx,depth,width,inset,color] of [
    [-.024,.083,.061,0,ivory], [.008,.04,.027,.039,0xbfb9ae],
    [.019,.044,.026,.052,ivory], [.001,.016,.012,.07,0x353934]
  ]) {
    for (const side of [-1,1]) {
      profiles.push([color,X+dx,wy+side*(wh/2-inset),wz,depth,width,ww-2*inset+width],
        [color,X+dx,wy,wz+side*(ww/2-inset),depth,wh-2*inset-width,width]);
    }
  }
  profiles.push([ivory,X,wy,wz,.124,wh-.13,.076],
    [shadow,X+.064,wy,wz,.008,wh-.13,.006],
    [0x62584a,X+.075,wy,wz,.04,.026,.026],
    [0x716554,X+.099,wy-.05,wz,.015,.122,.019],
    [ivory,X+.064,win.y0-.018,wz,.255,.035,ww+.12],
    [shadow,X+.107,win.y0-.045,wz,.10,.018,ww+.06]);
  join(profiles,frameM,true);

  // Sokl se stupňovitou horní hranou a tenká stínová spára pod stropem.
  for (const [y,h,d,color] of [[.037,.074,.017,ivory],[.076,.004,.014,shadow],
    [.082,.008,.011,ivory],[H-.021,.012,.023,0xded7ca],[H-.007,.014,.014,shadow]]) {
    trim.push([color,0,y,d/2,W,h,d]);
    for (const sign of [-1,1]) trim.push([color,sign*(W-d)/2,y,(D+d)/2,d,h,D-d]);
  }
  const skyLayers = [];
  function garden(close) {
    const geo = new THREE.PlaneGeometry(close ? 16 : 32, close ? 6 : 12);
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12),3));
    const mat = new THREE.MeshBasicMaterial({vertexColors:true, map:windowView(close,opts.lite),
      alphaTest:close ? .39 : 0});
    const sky = new THREE.Mesh(geo,mat);
    sky.position.set(close ? -4.1 : -7,1.5,close ? -1 : -6);
    sky.rotation.y = Math.PI/2;
    scene.add(sky);
    skyLayers.push(sky);
  }
  garden(false);
  let glass, voile;
  if (!opts.lite) {
    garden(true);
    // Odraz obdélníků protějšího interiéru. Bez druhého renderu scény.
    const pane = new THREE.PlaneGeometry(ww-.13,wh-.13,32,12);
    const rgba = [];
    const uv = pane.attributes.uv;
    for (let i=0;i<uv.count;i++) {
      const u=uv.getX(i), v=uv.getY(i);
      const glint = u>.63 && u<.88 && v>.24 && v<.8 ? .105 : 0;
      rgba.push(.86,.91,1,.032+.062*v+glint);
    }
    pane.setAttribute('color',new THREE.Float32BufferAttribute(rgba,4));
    glass = new THREE.MeshBasicMaterial({transparent:true,vertexColors:true,depthWrite:false});
    const glazing = new THREE.Mesh(pane,glass);
    glazing.rotation.y=Math.PI/2;
    glazing.position.set(X,wy,wz);
    scene.add(glazing);

    // Dva pruhy voálu v jedné geometrii, dolní lem je mírně rozvolněný.
    const fabric = new THREE.PlaneGeometry(1,1,128,14);
    const coords = fabric.attributes.position, tint = [];
    const top=H-.069;
    trim.push([0x847b70,X+.189,top+.018,wz,.028,.026,ww+.56]);
    for (let i=0;i<coords.count;i++) {
      const j=i%129, side=j<65 ? -1 : 1;
      const u=(j<65 ? j/64 : (j-65)/63), v=.5+coords.getY(i);
      const phase=u*31.416+.55*Math.sin(u*11+v)+.29*Math.sin(v*5+u*4);
      const fold=Math.sin(phase), pleat=Math.cos(phase);
      coords.setXYZ(i,X+.19+.042*fold*(1.28-.28*v),
        .024+v*(top-.024)+.006*fold*(1-v),
        wz+side*.917+(.39+.11*(1-v))*(.5-u));
      const l=(.72+.23*fold+.085*pleat)*(.76+.24*Math.sin(v*2.85));
      tint.push(l,l*.975,l*.925,.58+.23*Math.abs(pleat)+(v<.04 || v>.96 ? .11 : 0));
    }
    // Vynechat můstek mezi oběma kusy.
    const ix=fabric.index.array;
    for(let row=0;row<14;row++) ix.fill(0,(row*128+64)*6,(row*128+65)*6);
    fabric.setAttribute('color',new THREE.Float32BufferAttribute(tint,4));
    voile=new THREE.MeshBasicMaterial({transparent:true,vertexColors:true,depthWrite:false,side:THREE.DoubleSide});
    voile.forceSinglePass=true;
    const drape=new THREE.Mesh(fabric,voile);
    drape.renderOrder=2;
    scene.add(drape);

    // Dva útlé svazky na parapetu, mimo hlavní stěnu.
    for (const [y,z,w,d,c] of [[.532,1.13,.14,.223,0x84644a],[.559,1.15,.135,.201,0x49584e]]) {
      trim.push([c,X+.111,y+.012,z,w,.025,d],[0xeedfc3,X+.113,y+.012,z,w,.018,d-.012]);
    }
  }
  join(trim,new THREE.MeshStandardMaterial({roughness:.57}),false);
  function setSky(L) {
    const night=L===LIGHTS.noc, dusk=L===LIGHTS.vecer;
    const a=new THREE.Color(L.skyTop), b=new THREE.Color(L.skyBot);
    for (const sky of skyLayers) {
      const c=sky.geometry.attributes.color;
      [a,a,b,b].forEach((k,i)=>c.setXYZ(i,k.r,k.g,k.b));
      c.needsUpdate=true;
      sky.material.color.setScalar(night ? 1.42 : dusk ? 1.17 : 1.78);
    }
    if (glass) {
      glass.opacity=night ? .32 : .68;
      glass.color.setHex(night ? 0xc3b9ab : dusk ? 0xffdfa8 : 0xffffff);
      voile.color.setHex(night ? 0x696277 : dusk ? 0xffc897 : 0xfffaf3);
      voile.color.multiplyScalar(night ? .54 : dusk ? 1 : 1.68);
    }
  }

  /* světla */
  const sun = new THREE.DirectionalLight(0xffeccf, 3.4);
  const size = Math.min(opts.shadow || 2048, opts.lite ? 1024 : 2048, renderer.capabilities.maxTextureSize);
  sun.castShadow = true; sun.shadow.mapSize.set(size, size);
  sun.shadow.autoUpdate = false;
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 30 });
  sun.shadow.bias = -0.00012; sun.shadow.normalBias = 0.003; sun.shadow.radius = size / 425;
  scene.add(sun, sun.target); sun.target.position.set(0, 1, 1.5);
  const skyLight = new THREE.RectAreaLight(0xa3b8db, 7, wh, ww);
  skyLight.position.set(-W / 2 - 0.02, wy, wz); skyLight.lookAt(0, wy, wz); scene.add(skyLight);
  const lamp = new THREE.PointLight(0xffb36b, 0, 9, 2); lamp.position.set(...R.lamp); lamp.color.setHex(R.lampColor); lamp.castShadow = true; lamp.shadow.mapSize.set(512, 512); lamp.shadow.bias = -0.001; lamp.shadow.autoUpdate = false;
  lamp.shadow.radius = 4; lamp.shadow.intensity = .61;
  Object.assign(lamp.shadow.camera, {near: .05, far: 9});
  lamp.shadow.camera.updateProjectionMatrix(); scene.add(lamp);
  const light = roomLighting(lamp, [ROOMS.obyvak, ROOMS.loznice, ROOMS.detsky].includes(R), visibility, opts.lite);
  if (!opts.lite) {
    // Sdílené zrno stěrky používáme i pro matnou malbu a smyčky koberce.
    for (const mat of [white,ceiling.material]) {
      mat.onBeforeCompile = shader => {
        shader.uniforms.uPaint = {value:detail};
        shader.fragmentShader = 'uniform sampler2D uPaint;\n' + shader.fragmentShader.replace(
          '#include <color_fragment>', `#include <color_fragment>
            vec2 paintUV = vec2(vRoomPos.z, vRoomPos.y + vRoomPos.x);
            diffuseColor.rgb *= .965 + .07 * texture2D(uPaint,paintUV*1.52).r;`);
      };
    }
  }
  light.attach(floorM,1); light.attach(wallMat,2);
  light.attach(white,3); light.attach(ceiling.material,4);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 60);
  camera.position.set(...(R.cam ?? ROOM.cam));
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(...ROOM.tgt); controls.enablePan = false; controls.enableDamping = !opts.lite && !matchMedia('(prefers-reduced-motion: reduce)').matches; controls.dampingFactor = 0.22;
  controls.minDistance = 1.8; controls.maxDistance = 5.3; controls.minAzimuthAngle = -0.46; controls.maxAzimuthAngle = 0.46;
  controls.minPolarAngle = Math.PI / 2 - 0.25; controls.maxPolarAngle = Math.PI / 2 + 0.17;
  controls.update(); controls.saveState();
  /* Honza 16. 12.: ve výchozím pohledu vypadá stěrka jako dřív, barva se mění až otočením do stran */
  const azimuth0 = controls.getAzimuthalAngle();
  controls.addEventListener('change', () => {
    const d = controls.getAzimuthalAngle() - azimuth0;
    wallMat.userData.side.value = Math.sign(d) * THREE.MathUtils.smoothstep(Math.abs(d), 0.04, 0.34);
  });
  const resetView = () => {
    const damping = controls.enableDamping;
    controls.enableDamping = false;
    controls.update(); // vypustí zbylou setrvačnost před obnovením pohledu
    controls.reset(); controls.enableDamping = damping; opts.invalidate?.();
  };

  let composer = null, gtao = null;
  if (passes) {
    const [{ EffectComposer }, { RenderPass }, { GTAOPass }, { OutputPass }] = passes;
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 2 }));
    composer.addPass(new RenderPass(scene, camera));
    gtao = new GTAOPass(scene, camera, 2, 2);
    gtao.updateGtaoMaterial({ radius: 0.32, distanceExponent: 1.4, thickness: 1.2, scale: 1.1, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, radiusExponent: 1, rings: 2, samples: 12 });
    gtao.blendIntensity = 0.46;
    composer.addPass(gtao); composer.addPass(new OutputPass());
  }
  const render = () => composer ? composer.render() : renderer.render(scene, camera);

  let width = 0, height = 0, ratio = 0;
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio, opts.maxDpr || 2, Math.sqrt((opts.lite ? 850000 : opts.medium ? 1250000 : 2000000) / (w * h)));
    if (w === width && h === height && dpr === ratio) return;
    width = w; height = h; ratio = dpr;
    renderer.setDrawingBufferSize(w, h, dpr);
    if (composer) {
      if (composerRatio !== dpr) composer.setPixelRatio(dpr);
      composerRatio = dpr;
      composer.setSize(w, h);
    }
    camera.aspect = w / h;
    // Zachovat stěnu v záběru i v telefonu na šířku, na výšku neukazovat zbytečně strop.
    const span = THREE.MathUtils.clamp(6.6 / camera.aspect, 3.35, 5.4);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(span / (2 * ROOM.cam[2])));
    camera.updateProjectionMatrix(); opts.invalidate?.();
  };
  let composerRatio = renderer.getPixelRatio();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas); addEventListener('resize', resize); resize();

  const shadeMaterials = new Set();
  let fireTime, firePower = 0;
  const motion = R === ROOMS.krb && !opts.lite && !opts.medium
    ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  // Jen při už naplánovaném vykreslení. Neprobouzí nečinný prohlížeč.
  if (motion) scene.onBeforeRender = () => {
    if (!firePower) return;
    const t = performance.now() * .001;
    const pulse = motion.matches || document.hidden || !scene.visible ? 1 :
      1 + .038*Math.sin(9*t) + .021*Math.sin(17.3*t);
    lamp.intensity = firePower * pulse;
    interior?.userData.setLight?.(fireTime, pulse);
  };
  const setLight = name => {
    const L = LIGHTS[name] || LIGHTS[''];
    sun.intensity = L.sun[0]; sun.color.setHex(L.sun[1]);
    sun.position.copy(sun.target.position).addScaledVector(new THREE.Vector3(...L.dir).normalize(), -16);
    skyLight.intensity = L.sky[0]; skyLight.color.setHex(L.sky[1]);
    scene.environmentIntensity = L.env;
    // r187 používá envMapIntensity jen s explicitní mapou prostředí.
    for (const [mat, gain] of reflections) {
      mat.envMap = scene.environment;
      mat.envMapIntensity = L.env * gain;
    }
    interior?.userData.setLight?.(name);
    lamp.intensity = L.lamp * (R.lampPower ?? (R === ROOMS.loznice ? .51 : R === ROOMS.obyvak ? .82 : R === ROOMS.koupelna ? .7 : 1.03));
    light.fill(L.near, L.far);
    fireTime = name;
    firePower = motion ? lamp.intensity : 0;
    lamp.castShadow = L.lamp > 0 && !opts.lite;
    renderer.toneMappingExposure = L.exposure;
    for (const mat of shadeMaterials) mat.emissiveIntensity = L.lamp * (R === ROOMS.loznice ? .32 : .29);
    // Kamera ani změna povrchu stěny neposouvá žádný vržený stín.
    sun.shadow.needsUpdate = true; lamp.shadow.needsUpdate = lamp.castShadow;
    setSky(L); opts.invalidate?.();
  };
  /* rekvizity: model se vycentruje, postaví na podlahu a zvětší na cílový rozměr */
  const place = (model, { size, axis = 'y', pos, yaw = 0, cast = true }) => {
    const root = model.clone(); root.updateMatrixWorld(true);
    const pivot = new THREE.Group(); pivot.add(root);
    const b = new THREE.Box3().setFromObject(root), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
    root.position.set(-c.x, -b.min.y, -c.z);
    pivot.scale.setScalar(size / s[axis]); pivot.rotation.y = yaw; pivot.position.set(pos[0], 0, pos[1]);
    root.traverse(o => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = true; if (o.material.map) o.material.map.anisotropy = maxAni; } });
    scene.add(pivot); return pivot;
  };
  const props = {};
  R.props.forEach(([file, size, axis, x, z, yaw], i) => {
    if (!items[i]) return;
    const key = file.replace('.glb', '');
    props[key + (props[key] ? '2' : '')] = place(items[i], { size, axis, pos: [x, z], yaw: opts.yaws?.[key] ?? yaw });
  });
  if (interior) { props.vybaveni = interior; scene.add(interior); }
  // Stínítko a tmavá noha lampy sdílejí jediný materiál. Rozsvítíme jen
  // textil ve výšce 1,31–1,65 m, včetně původní kresby vláken.
  props.lampa?.traverse(obj => {
    if (!obj.isMesh) return;
    // The bulb sits inside the shade. Its own shadow would block the light.
    obj.castShadow = false;
    const mat = obj.material;
    mat.emissive.copy(lamp.color);
    mat.emissiveMap = mat.map;
    const finish = mat.onBeforeCompile;
    mat.onBeforeCompile = shader => {
      finish.call(mat, shader);
      shader.vertexShader = 'varying float vShadeY;\n' + shader.vertexShader.replace(
        '#include <project_vertex>', '#include <project_vertex>\n vShadeY = (modelMatrix * vec4(transformed, 1.)).y;');
      shader.fragmentShader = 'varying float vShadeY;\n' + shader.fragmentShader.replace(
        '#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance *= smoothstep(1.29, 1.32, vShadeY)
          * (1.0 - 0.45 * smoothstep(0.0, 0.18, abs(vShadeY - 1.48)));`);
    };
    if (reflections.has(mat)) {
      const illuminate = mat.onBeforeCompile;
      mat.onBeforeCompile = shader => {
        illuminate(shader);
        shader.fragmentShader = shader.fragmentShader.replace('#include <metalnessmap_fragment>', `
          #include <metalnessmap_fragment>
          float stem = 1. - smoothstep(1.29, 1.32, vShadeY);
          metalnessFactor = mix(metalnessFactor, .84, stem);
          roughnessFactor = mix(.83, .24, stem);
          totalEmissiveRadiance *= 1. + .35 * (1. - smoothstep(.0,.155,abs(vShadeY-1.48)));`);
      };
    }
    shadeMaterials.add(mat);
  });
  // Večerní světlo v ložnici vychází z lampičky na levém stolku.
  if (props.nocni) {
    const dark = new THREE.MeshStandardMaterial({ color: 0x574637, roughness: .48 });
    const shade = new THREE.MeshStandardMaterial({ color: 0xf2e5d6, emissive: lamp.color, roughness: .9, side: THREE.DoubleSide });
    const cylinder = (top, bottom, height, y, mat) => {
      const part = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, height, 24), mat);
      part.position.set(R.lamp[0], y, R.lamp[2]);
      part.receiveShadow = mat !== shade;
      scene.add(part);
    };
    cylinder(.096, .106, .025, .612, dark);
    cylinder(.015, .015, .3, .773, dark);
    cylinder(.122, .16, .225, R.lamp[1], shade);
    if (!opts.lite) {
      shade.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
          `$&
          float rim = abs(vRoomPos.y - 1.01);
          totalEmissiveRadiance *= 1.22 - .8*smoothstep(.01,.12,rim);`);
      };
    }
    shadeMaterials.add(shade);
  }
  setLight('');
  // V dodaném modelu chybí část podpěry pod deskou. Sokl a dubové lamely
  // zakryjí celý korpus, zatímco sedáky a nohy stoliček zůstávají volné.
  if (props.ostruvek) {
    const island = props.ostruvek;
    const support = new THREE.Mesh(new THREE.BoxGeometry(.423, .482, .914),
      new THREE.MeshStandardMaterial({ color: 0x674225, roughness: .88 }));
    support.position.set(-.14, .241, .032);
    support.receiveShadow = support.castShadow = true;
    const count = 39, step = .914 / count;
    const oak = new THREE.InstancedMesh(new THREE.BoxGeometry(.011, .451, step * .88),
      new THREE.MeshStandardMaterial({ roughness: .68 }), count);
    oak.castShadow = oak.receiveShadow = true;
    for (let i = 0; i < count; ++i) {
      oak.setMatrixAt(i, new THREE.Matrix4().makeTranslation(.077, .257, -.425 + (i + .5) * step));
      oak.setColorAt(i, new THREE.Color(0xc89361).multiplyScalar(.96 + .05 * Math.sin(i * 5)));
    }
    const grainMap = island.getObjectByProperty('isMesh', true)?.material.microMap;
    if (grainMap) {
      // Svislá kresba po jednotlivých lamelách, bez další textury nebo draw callu.
      oak.material.customProgramCacheKey = () => 'island-grain';
      oak.material.onBeforeCompile = shader => {
        shader.uniforms.uOak = { value: grainMap };
        shader.vertexShader = 'varying vec2 vOak;\n' + shader.vertexShader.replace(
          '#include <project_vertex>', '$&\n vOak = (instanceMatrix * vec4(transformed, 1.)).yz * vec2(3.,6.);');
        shader.fragmentShader = 'varying vec2 vOak; uniform sampler2D uOak;\n' + shader.fragmentShader.replace(
          '#include <color_fragment>', '$&\n diffuseColor.rgb *= .84 + .32 * texture2D(uOak,vOak).b;');
      };
    }
    island.add(support, oak);
  }
  /* obraz na pravé stěně */
  if (artT) {
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a2623, roughness: 0.6 });
    const art = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.35, 1.0), [dark, new THREE.MeshStandardMaterial({ map: artT, roughness: 0.85 }), dark, dark, dark, dark]);
    art.position.set(W / 2 - 0.03, 1.5, R.art[0]); art.castShadow = true; scene.add(art);
  }
  /* koberec */
  if (rugT) {
    const rug = new THREE.Mesh(new THREE.BoxGeometry(R.rug[2], 0.02, R.rug[3]), new THREE.MeshPhysicalMaterial({ map: rugT, roughness: 0.97, bumpMap: rugT, bumpScale: 0.036, sheen: 0.32, sheenRoughness: 0.8, sheenColor: new THREE.Color(0xfff2dc) }));
    rug.material.customProgramCacheKey = () => `pile-${R.rug}`;
    if (!opts.lite) rug.material.onBeforeCompile = shader => {
      shader.uniforms.uPile = {value:detail};
      shader.fragmentShader = 'uniform sampler2D uPile;\n' + shader.fragmentShader.replace(
        '#include <color_fragment>', `#include <color_fragment>
          float pile = texture2D(uPile,vRoomPos.xz * vec2(1.35,2.1)).r;
          vec2 edge = vec2(${R.rug[2]/2},${R.rug[3]/2}) - abs(vRoomPos.xz-vec2(${R.rug[0]},${R.rug[1]}));
          diffuseColor.rgb *= (.86+.28*pile) * (.78+.22*smoothstep(.008,.015,min(edge.x,edge.y)));`);
    };
    light.attach(rug.material,1);
    rug.position.set(R.rug[0], 0.01, R.rug[1]); rug.receiveShadow = true; scene.add(rug);
  }

  // Three r187 sdílí hloubkový materiál mezi neprůhlednými objekty.
  // Jejich barva nemůže změnit stín. Bez ní se nepřenáší ani uložená
  // textura posledního kusu nábytku z už zrušené místnosti.
  const opaqueShadow = (_renderer, _obj, _camera, _lightCamera, _geometry, depth) => {
    if (!depth.alphaTest) depth.map = null;
  };
  scene.traverse(obj => {
    if (!obj.isMesh) return;
    if (obj.castShadow) obj.onBeforeShadow = opaqueShadow;
    for (const mat of [].concat(obj.material)) light.attach(mat);
  });

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    observer.disconnect(); removeEventListener('resize', resize); controls.dispose();
    if (composer) {
      for (const pass of composer.passes) pass.dispose();
      // r187 neuvolňuje tyto dva materiály v GTAOPass.dispose().
      gtao.gtaoMaterial.dispose(); gtao.blendMaterial.dispose();
      composer.dispose();
    }
    sun.shadow.dispose(); lamp.shadow.dispose(); visibility?.dispose();
    if (!opts.environment) environment.dispose();
    const resources = new Set([detail]);
    scene.traverse(obj => {
      if (obj.isInstancedMesh) resources.add(obj);
      if (obj.geometry) resources.add(obj.geometry);
      if (!obj.material) return;
      for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) {
        resources.add(mat);
        if (mat === wallMat) continue; // mapy stěny vlastní baker napříč místnostmi
        for (const value of Object.values(mat)) if (value?.isTexture && value !== scene.environment) resources.add(value);
      }
    });
    const bitmaps = new Set();
    for (const value of resources) {
      value.dispose();
      if (value.isTexture && value.image?.close) bitmaps.add(value.image);
    }
    if (!THREE.Cache.enabled) for (const bitmap of bitmaps) bitmap.close();
    scene.clear();
  }

  return { renderer, scene, camera, controls, wallMat, wall, setLight, props, sun, skyLight, lamp, resize, render, gtao, resetView, dispose };
}
