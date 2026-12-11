import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ribbonGeometry, offsetPolyline } from './roads.js?v=7';

export function buildRails(scene, osm, materials) {
  const group = new THREE.Group();
  const ballastGeoms = [];
  const railGeoms = [];
  const sleeperTransforms = [];

  for (const rail of osm.rails) {
    const width = rail.kind === 'tram' ? 2.6 : 4.5;
    const bg = ribbonGeometry(rail.points, width);
    if (bg) { bg.translate(0, 0.07, 0); ballastGeoms.push(bg); }
    for (const off of (rail.kind === 'tram' ? [-0.72, 0.72] : [-1.435, 1.435])) {
      const rp = offsetPolyline(rail.points, off);
      const rg = ribbonGeometry(rp, 0.13);
      if (rg) { rg.translate(0, 0.14, 0); railGeoms.push(rg); }
    }
    for (let i = 0; i < rail.points.length - 1; i++) {
      const a = rail.points[i], b = rail.points[i + 1];
      const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const count = Math.floor(segLen / 0.85);
      for (let s = 0; s < count; s++) {
        const t = (s * 0.85) / segLen;
        sleeperTransforms.push([
          a[0] + (b[0] - a[0]) * t,
          a[1] + (b[1] - a[1]) * t,
          Math.atan2(b[0] - a[0], b[1] - a[1]),
        ]);
      }
    }
  }

  if (ballastGeoms.length) {
    const merged = mergeGeometries(ballastGeoms, false);
    ballastGeoms.forEach(g => g.dispose());
    if (merged) {
      const m = new THREE.Mesh(merged, materials.ballast);
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      group.add(m);
    }
  }
  if (railGeoms.length) {
    const merged = mergeGeometries(railGeoms, false);
    railGeoms.forEach(g => g.dispose());
    if (merged) {
      const m = new THREE.Mesh(merged, materials.rail);
      m.matrixAutoUpdate = false;
      group.add(m);
    }
  }

  if (sleeperTransforms.length) {
    const sleeperGeo = new THREE.BoxGeometry(2.3, 0.08, 0.28);
    sleeperGeo.rotateY(0);
    const inst = new THREE.InstancedMesh(sleeperGeo, materials.treeTrunk, sleeperTransforms.length);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    sleeperTransforms.forEach(([x, z, h], i) => {
      q.setFromAxisAngle(up, -h);
      m4.compose(new THREE.Vector3(x, 0.1, z), q, new THREE.Vector3(1, 1, 1));
      inst.setMatrixAt(i, m4);
    });
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
  }

  scene.add(group);
  return group;
}

export function buildCatenary(scene, paths, materials, opts = {}) {
  const group = new THREE.Group();
  const wireGroup = new THREE.Group();
  const polePositions = [];

  for (const path of paths) {
    let segAcc = 0;
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1];
      const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let dx = b[0] - a[0], dz = b[1] - a[1];
      const dl = Math.hypot(dx, dz) || 1;
      dx /= dl; dz /= dl;
      const nx = -dz, nz = dx;
      const pts = [];
      const steps = Math.max(1, Math.ceil(segLen / 6));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        pts.push(new THREE.Vector3(
          a[0] + (b[0] - a[0]) * t,
          opts.height || 5.4,
          a[1] + (b[1] - a[1]) * t
        ));
      }
      for (const off of (opts.wireOffsets || [0])) {
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(pts.map(p =>
            new THREE.Vector3(p.x + nx * off, p.y, p.z + nz * off))),
          materials.wire
        );
        wireGroup.add(line);
      }
      segAcc += segLen;
      if (opts.poles && segAcc > (opts.poleEvery || 32)) {
        segAcc = 0;
        polePositions.push([b[0], b[1], Math.atan2(b[0] - a[0], b[1] - a[1])]);
      }
    }
  }
  group.add(wireGroup);

  if (polePositions.length) {
    const poleGeo = new THREE.CylinderGeometry(0.09, 0.13, (opts.height || 5.4) + 0.6, 6);
    const inst = new THREE.InstancedMesh(poleGeo, materials.pole, polePositions.length);
    const m4 = new THREE.Matrix4();
    polePositions.forEach(([x, z], i) => {
      m4.makeTranslation(x, ((opts.height || 5.4) + 0.6) / 2, z);
      inst.setMatrixAt(i, m4);
    });
    inst.castShadow = true;
    group.add(inst);
  }

  scene.add(group);
  return group;
}
