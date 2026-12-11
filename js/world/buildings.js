import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { latLonToWorld } from '../geo.js?v=7';

const TINTS = [
  [0.92, 0.9, 0.86], [0.88, 0.86, 0.82], [0.8, 0.78, 0.74],
  [0.85, 0.82, 0.7], [0.78, 0.82, 0.84], [0.9, 0.85, 0.78], [0.7, 0.72, 0.75],
];

export class BuildingCollisionGrid {
  constructor(buildings) {
    this.cellSize = 24;
    this.cells = new Map();
    this.rects = [];
    for (const b of buildings) {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const p of b.points) {
        minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]);
        minZ = Math.min(minZ, p[1]); maxZ = Math.max(maxZ, p[1]);
      }
      const rect = { minX, maxX, minZ, maxZ, points: b.points };
      this.rects.push(rect);
      const cx0 = Math.floor(minX / this.cellSize), cx1 = Math.floor(maxX / this.cellSize);
      const cz0 = Math.floor(minZ / this.cellSize), cz1 = Math.floor(maxZ / this.cellSize);
      for (let cx = cx0; cx <= cx1; cx++) {
        for (let cz = cz0; cz <= cz1; cz++) {
          const k = cx + ':' + cz;
          if (!this.cells.has(k)) this.cells.set(k, []);
          this.cells.get(k).push(rect);
        }
      }
    }
  }

  collides(x, z, radius = 1.0) {
    const cx = Math.floor(x / this.cellSize), cz = Math.floor(z / this.cellSize);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const cell = this.cells.get((cx + dx) + ':' + (cz + dz));
        if (!cell) continue;
        for (const r of cell) {
          if (x > r.minX - radius && x < r.maxX + radius && z > r.minZ - radius && z < r.maxZ + radius) {
            if (pointInPolygon(x, z, r.points, radius)) return true;
          }
        }
      }
    }
    return false;
  }
}

function pointInPolygon(x, z, poly, expand) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
    if (((zi > z) !== (zj > z)) && (x < ((xj - xi) * (z - zi)) / (zj - zi) + xi + expand)) inside = !inside;
  }
  return inside;
}

export function buildBuildings(scene, osm, materials, onProgress = () => {}) {
  const group = new THREE.Group();
  const facadeMat = materials.buildingFacade;
  const roofMat = materials.roof;

  const CHUNK = 160;
  const chunks = new Map();
  const geoms = [];
  let done = 0;

  for (const b of osm.buildings) {
    const shape = new THREE.Shape();
    const pts = b.points;
    shape.moveTo(pts[0][0], -pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++) shape.lineTo(pts[i][0], -pts[i][1]);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: b.height, bevelEnabled: false, curveSegments: 1,
    });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0.1, 0);

    const tint = TINTS[Math.abs(hashId(b.points[0])) % TINTS.length];
    const colors = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < geo.attributes.position.count; i++) {
      colors[i * 3] = tint[0]; colors[i * 3 + 1] = tint[1]; colors[i * 3 + 2] = tint[2];
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const cx = Math.floor(((pts[0][0] + pts[Math.floor(pts.length / 2)][0]) / 2) / CHUNK);
    const cz = Math.floor(((pts[0][1] + pts[Math.floor(pts.length / 2)][1]) / 2) / CHUNK);
    const key = cx + ':' + cz;
    if (!chunks.has(key)) chunks.set(key, []);
    chunks.get(key).push(geo);
    geoms.push(geo);
    done++;
    if (done % 1500 === 0) onProgress(done, osm.buildings.length);
  }

  let meshCount = 0;
  for (const [, list] of chunks) {
    if (!list.length) continue;
    const merged = mergeGeometries(list, true);
    list.forEach(g => g.dispose());
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, [roofMat, facadeMat]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
    meshCount++;
  }

  scene.add(group);
  const collision = new BuildingCollisionGrid(osm.buildings);
  return { group, collision, meshCount };
}

function hashId(p) {
  let h = 2166136261;
  const s = p[0].toFixed(1) + ',' + p[1].toFixed(1);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function buildLandmarks(scene, materials) {
  const group = new THREE.Group();

  const jet = new THREE.Group();
  const column = new THREE.Mesh(
    new THREE.CylinderGeometry(2.2, 3.2, 30, 10),
    new THREE.MeshStandardMaterial({ color: 0xbfd4dd, roughness: 0.35, transparent: true, opacity: 0.75 })
  );
  column.position.y = 15;
  jet.add(column);
  const [jx, jz] = latLonToWorld(46.20735, 6.15255);
  jet.position.set(jx, 0, jz);
  scene.add(jet);
  group.add(jet);
  return group;
}
