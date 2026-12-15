/* Stěrka jako PBR materiál pro Three.js.
   Mapy se pečou stejnými fragment shadery jako ve stávajícím vzorníku (vzornik-materialy.js, window.TM_VZ_MAT):
   barva + drsnost, sklon + výška + dutiny, kov + směr tahů + lak. Druhý průchod dopočte normály a lak z uložené výšky a barvy, takže světlo, stíny a odrazy počítá renderer scény. */
import * as THREE from 'three';

const MAT = window.TM_VZ_MAT;
const hex = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const lin = c => c.map(v => Math.pow(v, 2.2));
const mixc = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const GOLD = lin([0.86, 0.68, 0.43]), SILVER = lin([0.86, 0.87, 0.91]);

/* volba -> popis materiálu; stejná pravidla jako matState() ve vzorníku */
export function matState(sel) {
  const t = sel.tech, col = hex(sel.color), lc = lin(col), o = sel.o || {};
  const m = { id: t, col, col2: sel.color2 ? hex(sel.color2) : col, mix: (sel.mixCol || ['#808080', '#808080', '#808080']).map(hex), A: [0, 0, 0, 0], B: [0, 0, 0, 0], hr: 0.2, ns: 0.1, coatR: 0.2, metOn: 0, metA: [1, 1, 1], metB: [1, 1, 1], span: 0 };
  const effect = { jemny: [1, 0.45, 0], lesk: [1, 0.55, 0.45] }[o.efekt] || [1, 0.9, 0.1];
  const fin = sel.fin || (+o.uprava === 1 ? effect : [0, 0, 0]);
  const met = lin(sel.met || hex(o.kov || '#c8963a'));
  const metal = c => { m.metOn = 1; m.metA = m.metB = c; };
  if (t === 'beton') { m.hr = 3; m.ns = 0.6; m.coatR = 0.5; }
  else if (t === 'travertino') {
    m.A[0] = +(o.provedeni ?? 2); m.B = [...fin, 0]; m.hr = 6; m.ns = 0.8; m.coatR = fin[0] ? 0.2 : 0.4;
    if (fin[0]) metal(met);
  }
  else if (t === 'stuk') {
    m.A = [+o.stukefekt || 0, +o.stukpovrch || 0, 0, 0]; m.hr = 0.08; m.ns = 0.08; m.coatR = [0.3, 0.24, 0.09, 0.18][m.A[1]];
    if (m.A[1] === 3) metal(mixc(lc, [0.85, 0.85, 0.82], 0.6));
  } else if (t === 'marmorino') {
    m.A = [+(sel.prov ?? o.provedenim) || 0, sel.mix ? +sel.mix : 0, 0, 0]; m.B = [fin[0], fin[1], fin[2], 0]; m.hr = 3; m.ns = 0.25; m.coatR = 0.22;
    if (fin[0]) metal(met);
  } else if (t === 'seta') {
    /* kov a lesk dopočítá povrchový shader po pixelech (albedo vydělené 1 - kov), proto metOn zůstává 0 */
    m.A = [+o.setaefekt || 0, 0, 0, 0]; m.hr = 0.12; m.ns = 0.1;
  } else if (t === 'encanto') {
    const s = String(sel.color).toLowerCase() === '#c3d8dd' ? 3 : sel.sheen === 'dab' ? 2 : sel.sheen === 'silver' ? 1 : 0;
    /* barvu kovu (uMetA, uMetB) čte povrchový shader, albedo skládá sám, proto metOn zůstává 0 */
    m.A = [0, 0, s, 0]; m.hr = 0.06; m.ns = 0.06;
    if (s === 2) {
      m.metA = lin([0.89, 0.72, 0.45]);
      m.metB = lin([0.66, 0.45, 0.3]);
    } else m.metA = m.metB = s ? SILVER : GOLD;
    /* odlesk změřený na vzorku z karty: poměr světlých a tmavých míst k základu */
    if (sel.hi) { m.A = [0, 0, 4, 0]; m.metA = sel.hi; m.metB = sel.lo; }
  } else if (t === 'magictouch') {
    const s = { gold: 1, matt: 2, pearl: 3 }[sel.sheen] || 0;
    m.A = [0, 0, s, 0]; m.hr = 0.8; m.ns = 0.5;
    if (s === 1) metal(mixc(lc, lin([0.97, 0.82, 0.48]), 0.35)); else if (s === 3) metal(mixc(lc, [0.82, 0.82, 0.8], 0.45));
  } else throw new Error('Technika ' + t + ' zatím není v Three.js verzi');
  return m;
}

const QUAD_VS = 'in vec3 position; out vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';

/* WebGL 2 umí nejméně čtyři výstupy. Drahý surf() vyhodnotíme jednou na texel.
   Výšku v mm uložíme do dvou kanálů, další dva ponecháme pro náklon lupínků. */
const SURFACE = MAT.SURFACE.replace('varying vec2 vUv;', 'in vec2 vUv;') + `
#define texture2D texture
layout(location = 0) out vec4 paint;
layout(location = 1) out vec4 orm;
layout(location = 2) out vec4 aniso;
layout(location = 3) out vec4 heightTilt;
uniform vec3 uMetA,uMetB;
uniform float uMetOn;
uniform vec2 uFlat;
void main(){
  vec2 pw = uOrg + vUv*uSpan;
  S s; surf(pw, s);
  /* kresbu a reliéf dodá fotka skutečného vzorku: z vypočítaného povrchu zůstane klidné tónování, lesk a kov */
  if (uFlat.x > 0.) {
    float cl = fbm(pw*1.1+uSeed)-.5, c2 = fbm(pw*3.3+7.)-.5;
    s.c = mix(s.c, lin(uCol)*(1.+cl*.12+c2*.05), uFlat.x);
    s.h *= 1.-uFlat.x; s.tl *= 1.-uFlat.x; s.cav *= 1.-uFlat.x;
    if (uFlat.y >= 0.) s.m = mix(s.m, uFlat.y, uFlat.x);
  }
  float d = (hash(gl_FragCoord.xy)-.5)/255.;
  vec3 base = clamp(sqrt(clamp(s.c,0.,1.))+d,0.,1.);
  float metal = clamp(s.m,0.,1.);
  vec3 tintColor = mix(uMetA,uMetB,clamp(s.h/uHR+.5,0.,1.));
  paint = vec4(mix(base*base,tintColor,uMetOn*metal), s.co);
  orm = vec4(1.-clamp(s.cav,0.,1.)*.45, clamp(s.r,.04,1.)+d, metal, 1.);
  float strength = length(s.an);
  vec2 dir = strength > .03 ? s.an / strength : vec2(1.,0.);
  aniso = vec4(dir*.5+.5, min(strength,1.), 1.);
  float h = floor(clamp(s.h/uHR*.25+.5,0.,1.)*65535.+.5);
  heightTilt = vec4(floor(h/256.), mod(h,256.), s.tl/uNS*127.+128.)/255.;
}`;

/* Sklon ze sousedních texelů nahrazuje druhé a třetí volání surf().
   Výšku vzorkujeme beze změny měřítka, bez mipmap a bez interpolace. */
const NORMALS = `
precision highp float;
uniform sampler2D uHeight, uPaint;
uniform float uHR,uNS;
uniform vec2 uStep;
layout(location = 0) out vec4 normalMap;
layout(location = 1) out vec4 coat;
float heightMM(vec2 packedRG) {
  return (dot(packedRG, vec2(256.,1.))/257.-.5)*4.*uHR;
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), hi = textureSize(uHeight, 0)-1;
  vec4 a = texelFetch(uHeight,p,0);
  float x = heightMM(texelFetch(uHeight,min(p+ivec2(1,0),hi),0).rg);
  float y = heightMM(texelFetch(uHeight,min(p+ivec2(0,1),hi),0).rg);
  vec2 slope = (heightMM(a.rg)-vec2(x,y))/uStep + (a.ba*255.-128.)*(uNS/127.);
  vec3 n = normalize(vec3(clamp(slope,-uNS,uNS),1.));
  normalMap = vec4(n*.5+.5,1.);
  coat = vec4(vec3(texelFetch(uPaint,p,0).a),1.);
}`;

const uniform = value => ({ value });
function pass(fragmentShader, uniforms) {
  return new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: QUAD_VS, fragmentShader, uniforms,
    depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending
  });
}

export class StenaBaker {
  constructor(renderer) {
    this.r = renderer;
    this.conv = pass(NORMALS, {
      uHeight: uniform(null), uPaint: uniform(null), uHR: uniform(0), uNS: uniform(0),
      uStep: uniform(new THREE.Vector2())
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.conv);
    this.scene = new THREE.Scene(); this.scene.add(this.quad);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.programs = new Map();
    this.photos = {};
    this.outs = null;
    this.key = '';
  }

  bakeMaterial(id) {
    if (this.programs.has(id)) return this.programs.get(id);
    const mat = pass(SURFACE + '\n' + MAT.T[id], {
      uOrg: uniform(new THREE.Vector2()), uSpan: uniform(new THREE.Vector2()), uFp: uniform(0), uSeed: uniform(0.37),
      uNS: uniform(0), uHR: uniform(0), uCol: uniform(new THREE.Vector3()), uCol2: uniform(new THREE.Vector3()),
      uM0: uniform(new THREE.Vector3()), uM1: uniform(new THREE.Vector3()), uM2: uniform(new THREE.Vector3()),
      uA: uniform(new THREE.Vector4()), uB: uniform(new THREE.Vector4()), uPh0: uniform(null),
      uMetA: uniform(new THREE.Vector3()), uMetB: uniform(new THREE.Vector3()), uMetOn: uniform(0), uFlat: uniform(new THREE.Vector2(0, -1))
    });
    this.programs.set(id, mat);
    return mat;
  }

  targets(w, h) {
    if (this.outs) {
      for (const target of this.outs) target.setSize(w, h);
      return this.outs;
    }
    const make = count => new THREE.WebGLRenderTarget(w, h, {
      count, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter
    });
    const first = make(4), second = make(2);
    const aniso = Math.min(4, this.r.capabilities.getMaxAnisotropy());
    for (const t of [...first.textures, ...second.textures]) t.anisotropy = aniso;
    first.textures[0].colorSpace = THREE.SRGBColorSpace;
    const tmp = first.textures[3];
    tmp.generateMipmaps = false; tmp.minFilter = tmp.magFilter = THREE.NearestFilter; tmp.anisotropy = 1;
    this.outs = [first, second];
    return this.outs;
  }

  bake(m, wall, w) {
    const r = this.r, h = Math.round(w * wall[1] / wall[0]);
    const photo = this.photos[m.id];
    const key = JSON.stringify([m, wall, w, photo?.uuid, photo?.version]);
    if (this.key === key) return this.last;
    this.key = '';
    const [first, second] = this.targets(w, h);
    const [albedo, orm, aniso, height] = first.textures, [normal, coat] = second.textures;
    const mat = this.bakeMaterial(m.id), u = mat.uniforms, cu = this.conv.uniforms;
    u.uSpan.value.fromArray(wall); u.uFp.value = Math.max(wall[0]/w, wall[1]/h);
    u.uNS.value = cu.uNS.value = m.ns; u.uHR.value = cu.uHR.value = m.hr;
    u.uCol.value.fromArray(m.col); u.uCol2.value.fromArray(m.col2);
    m.mix.forEach((c, i) => u['uM' + i].value.fromArray(c));
    u.uA.value.fromArray(m.A); u.uB.value.fromArray(m.B);
    u.uPh0.value = photo || null;
    u.uFlat.value.set(m.flat || 0, m.flatM ?? -1);
    u.uMetA.value.fromArray(m.metA); u.uMetB.value.fromArray(m.metB); u.uMetOn.value = m.metOn;
    cu.uHeight.value = height; cu.uPaint.value = albedo;
    cu.uStep.value.set(1000*wall[0]/w, 1000*wall[1]/h);
    const prev = r.getRenderTarget(), autoClear = r.autoClear;
    try {
      r.autoClear = false;
      this.quad.material = mat;
      r.setRenderTarget(first); r.render(this.scene, this.cam);
      this.quad.material = this.conv;
      r.setRenderTarget(second); r.render(this.scene, this.cam);
    } finally {
      r.setRenderTarget(prev); r.autoClear = autoClear;
    }
    this.key = key;
    this.last = { albedo, normal, orm, coat, aniso, m };
    return this.last;
  }

  dispose() {
    this.outs?.forEach(t => t.dispose());
    this.outs = this.last = null; this.key = '';
    for (const mat of this.programs.values()) mat.dispose();
    this.programs.clear();
    this.conv.dispose();
    this.quad.geometry.dispose();
    for (const photo of Object.values(this.photos)) photo.dispose();
    this.photos = {};
  }
}

/* Mapy vlastní StenaBaker, lze je přenést i mezi místnostmi. */
export function applyMaps(material, baked) {
  const m = baked.m;
  if (material.map !== baked.albedo) {
    Object.assign(material, {
      map: baked.albedo, normalMap: baked.normal, roughnessMap: baked.orm, roughness: 1,
      metalnessMap: baked.orm, metalness: 1, aoMap: baked.orm, aoMapIntensity: 1,
      clearcoat: 1, clearcoatMap: baked.coat, anisotropyMap: baked.aniso
    });
    material.normalScale.set(1, 1);
    material.needsUpdate = true;
  }
  material.clearcoatRoughness = m.coatR;
  material.anisotropy = m.id === 'stuk' || m.id === 'marmorino' ? 0.6 : 1;
}
