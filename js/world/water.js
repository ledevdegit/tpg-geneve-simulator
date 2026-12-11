import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ribbonGeometry } from './roads.js?v=7';
import { createNoiseNormalMap } from './materials.js?v=7';
import { clipPolygonToRect } from '../geo.js?v=7';
import { ZONE } from '../config.js?v=7';

const M_LAT = 111320;
const M_LON = 111320 * Math.cos(((ZONE.south + ZONE.north) / 2) * Math.PI / 180);

function boundsWorld() {
  return {
    minX: (ZONE.west - (ZONE.west + ZONE.east) / 2) * M_LON - 40,
    maxX: (ZONE.east - (ZONE.west + ZONE.east) / 2) * M_LON + 40,
    minZ: (ZONE.south - (ZONE.south + ZONE.north) / 2) * M_LAT - 40,
    maxZ: (ZONE.north - (ZONE.south + ZONE.north) / 2) * M_LAT + 40,
  };
}

export function buildWater(scene, osm, materials) {
  const group = new THREE.Group();
  const b = boundsWorld();

  const shapes = [];
  for (const poly of osm.waterPolys) {
    const clipped = clipPolygonToRect(poly, b.minX, b.maxX, b.minZ, b.maxZ);
    if (clipped.length < 3) continue;
    const shape = new THREE.Shape(clipped.map(p => new THREE.Vector2(p[0], -p[1])));
    const geo = new THREE.ShapeGeometry(shape, 1);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0.02, 0);
    shapes.push(geo);
  }
  for (const river of osm.riverLines) {
    const geo = ribbonGeometry(river.points, river.width);
    if (geo) { geo.translate(0, 0.02, 0); shapes.push(geo); }
  }

  if (shapes.length) {
    const merged = mergeGeometries(shapes, false);
    shapes.forEach(g => g.dispose());
    if (merged) {
      const waterMat = materials.water.clone();
      const noise = createNoiseNormalMap();
      noise.repeat.set(60, 60);
      waterMat.normalMap = noise;
      waterMat.normalScale = new THREE.Vector2(0.25, 0.25);
      const mesh = new THREE.Mesh(merged, waterMat);
      mesh.renderOrder = 1;
      group.add(mesh);
      group.userData.waterMat = waterMat;
    }
  }

  scene.add(group);
  return group;
}

export function updateWater(group, time) {
  const mat = group.userData.waterMat;
  if (mat && mat.normalMap) {
    mat.normalMap.offset.set(time * 0.008, time * 0.005);
  }
}
