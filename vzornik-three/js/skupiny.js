import * as THREE from 'three';
import { mergeGeometries } from '../vendor/three/utils/BufferGeometryUtils.js';

// Statický nábytek. Látky a odstíny dřeva se společnou mapou mohou sdílet
// vykreslení. Světelné zdroje, průhledné části a jejich ovládání zůstanou samostatné.
export function groupFurniture(root) {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  const batches = new Map();
  root.traverse(obj => {
    if (!obj.isMesh || obj.isInstancedMesh || obj.userData.noBake) return;
    const m = obj.material, g = obj.geometry;
    if (m.type !== 'MeshStandardMaterial' || m.transparent || m.vertexColors ||
        m.emissive.getHex() || m.alphaMap || m.normalMap || m.bumpMap || m.roughnessMap) return;
    const key = [m.map?.uuid, m.roughness, m.metalness, m.side, m.flatShading,
      obj.castShadow, obj.receiveShadow, !!g.index, ...Object.keys(g.attributes).sort()].join('/');
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(obj);
  });
  for (const pieces of batches.values()) {
    if (pieces.length < 2) continue;
    const first = pieces[0], material = first.material;
    const tint = pieces.some(o => !o.material.color.equals(material.color));
    const geometries = pieces.map(o => {
      const g = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld));
      if (tint) {
        const col = new Float32Array(3 * g.attributes.position.count);
        for (let i=0; i<col.length; i+=3) o.material.color.toArray(col, i);
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      }
      return g;
    });
    const combined = mergeGeometries(geometries);
    if (!combined) continue;
    const surface = tint ? material.clone() : material;
    if (tint) { surface.vertexColors = true; surface.color.set(0xffffff); }
    const mesh = new THREE.Mesh(combined, surface);
    mesh.castShadow = first.castShadow;
    mesh.receiveShadow = first.receiveShadow;
    for (const piece of pieces) piece.removeFromParent();
    root.add(mesh);
  }
  return root;
}
