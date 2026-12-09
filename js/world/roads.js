import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function ribbonGeometry(points, width) {
  const n = points.length;
  if (n < 2) return null;
  const verts = new Float32Array(n * 2 * 3);
  const norms = new Float32Array(n * 2 * 3);
  const idx = [];
  for (let i = 0; i < n; i++) {
    const p = points[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(n - 1, i + 1)];
    let dx = next[0] - prev[0], dz = next[1] - prev[1];
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;
    const nx = -dz, nz = dx;
    const o = i * 6;
    verts[o] = p[0] + nx * width / 2; verts[o + 1] = 0; verts[o + 2] = p[1] + nz * width / 2;
    verts[o + 3] = p[0] - nx * width / 2; verts[o + 4] = 0; verts[o + 5] = p[1] - nz * width / 2;
    norms[o + 1] = 1; norms[o + 4] = 1;
    if (i < n - 1) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(norms, 3));
  geo.setIndex(idx);
  return geo;
}

export function buildRoads(scene, osm, materials) {
  const asphaltGeoms = [];
  const sidewalkGeoms = [];
  const markingGeoms = [];
  const pathGeoms = [];

  for (const road of osm.roads) {
    if (['footway', 'path', 'steps', 'pedestrian'].includes(road.kind)) {
      const g = ribbonGeometry(road.points, road.width);
      if (g) { g.translate(0, 0.035, 0); pathGeoms.push(g); }
      continue;
    }
    const g = ribbonGeometry(road.points, road.width);
    if (g) { g.translate(0, 0.06, 0); asphaltGeoms.push(g); }

    if (road.sidewalk) {
      const sw1 = offsetPolyline(road.points, road.width / 2 + 1.6);
      const sw2 = offsetPolyline(road.points, -(road.width / 2 + 1.6));
      for (const sw of [sw1, sw2]) {
        const sg = ribbonGeometry(sw, 3.0);
        if (sg) { sg.translate(0, 0.12, 0); sidewalkGeoms.push(sg); }
      }
    }

    if (['primary', 'secondary', 'tertiary', 'trunk'].includes(road.kind)) {
      const dashes = dashedSegments(road.points, 4, 2);
      for (const d of dashes) {
        const dg = ribbonGeometry(d, 0.22);
        if (dg) { dg.translate(0, 0.09, 0); markingGeoms.push(dg); }
      }
    }
  }

  const group = new THREE.Group();
  const addMerged = (geoms, mat, shadow) => {
    if (!geoms.length) return;
    const merged = mergeGeometries(geoms, false);
    if (!merged) return;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.receiveShadow = shadow;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
    geoms.forEach(g => g.dispose());
  };
  addMerged(asphaltGeoms, materials.asphalt, true);
  addMerged(sidewalkGeoms, materials.sidewalk, true);
  addMerged(markingGeoms, materials.marking, false);
  addMerged(pathGeoms, materials.sidewalk, false);

  scene.add(group);
  return group;
}

export function offsetPolyline(points, offset) {
  const n = points.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(n - 1, i + 1)];
    let dx = next[0] - prev[0], dz = next[1] - prev[1];
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;
    out.push([points[i][0] - dz * offset, points[i][1] + dx * offset]);
  }
  return out;
}

function dashedSegments(points, dashLen, gapLen) {
  const segs = [];
  let acc = 0;
  let on = true;
  let cur = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    let segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let t = 0;
    while (t < segLen - 1e-6) {
      const remain = (on ? dashLen : gapLen) - acc;
      const take = Math.min(remain, segLen - t);
      const t2 = t + take;
      const px = a[0] + (b[0] - a[0]) * (t2 / segLen);
      const pz = a[1] + (b[1] - a[1]) * (t2 / segLen);
      if (on) cur.push([px, pz]);
      acc += take;
      t = t2;
      if (acc >= (on ? dashLen : gapLen) - 1e-6) {
        if (on && cur.length >= 2) segs.push(cur);
        cur = [[px, pz]];
        on = !on;
        acc = 0;
      }
    }
    if (on) cur.push([b[0], b[1]]);
  }
  if (on && cur.length >= 2) segs.push(cur);
  return segs;
}
