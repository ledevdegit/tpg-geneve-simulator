import * as THREE from 'three';
import { ZONE } from '../config.js?v=7';
import { latLonToWorld } from '../geo.js?v=7';

export function buildTerrain(scene, osm, sampler, materials, size) {
  const group = new THREE.Group();

  const seg = 48;
  const geo = new THREE.PlaneGeometry(size * 2.2, size * 2.2, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    let h = sampler.heightAtWorld(x, z) - sampler.baseY();
    const edge = Math.max(Math.abs(x), Math.abs(z)) / (size * 1.05);
    if (edge > 1) h = 0;
    h = Math.max(-4, Math.min(4, h * (1 - Math.max(0, edge - 0.9) * 10)));
    pos.setY(i, h - 0.02);
  }
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ color: 0x7a7d72, roughness: 1 })
  );
  ground.receiveShadow = true;
  group.add(ground);

  const greenMeshes = [];
  for (const poly of osm.greens) {
    const shape = new THREE.Shape(poly.map(p => new THREE.Vector2(p[0], -p[1])));
    const g = new THREE.ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2);
    greenMeshes.push(g);
  }
  if (greenMeshes.length) {
    const merged = mergeSimple(greenMeshes);
    merged.translate(0, 0.045, 0);
    const mesh = new THREE.Mesh(merged, materials.green);
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  const canopy = new THREE.SphereGeometry(1, 6, 5);
  const trunkG = new THREE.CylinderGeometry(0.12, 0.18, 2.2, 5);
  const treeCount = Math.min(2600, osm.greens.reduce((a, p) => a + Math.max(1, Math.floor(polyApproxArea(p) / 900)), 0));
  if (treeCount > 0) {
    const canopyInst = new THREE.InstancedMesh(canopy, materials.treeLeaves, treeCount);
    const trunkInst = new THREE.InstancedMesh(trunkG, materials.treeTrunk, treeCount);
    canopyInst.castShadow = true;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    let placed = 0;
    let guard = 0;
    while (placed < treeCount && guard++ < treeCount * 40) {
      const poly = osm.greens[Math.floor(Math.random() * osm.greens.length)];
      const p = randomPointInPoly(poly);
      if (!p) continue;
      const s = 1.6 + Math.random() * 2.2;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2);
      m.compose(new THREE.Vector3(p[0], 2.2 + s * 1.1, p[1]), q, new THREE.Vector3(s, s * 1.15, s));
      canopyInst.setMatrixAt(placed, m);
      m.compose(new THREE.Vector3(p[0], 1.1, p[1]), q, new THREE.Vector3(1, 1, 1));
      trunkInst.setMatrixAt(placed, m);
      placed++;
    }
    canopyInst.count = placed;
    trunkInst.count = placed;
    group.add(canopyInst, trunkInst);
  }

  scene.add(group);
  return group;
}

function polyApproxArea(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(a / 2);
}

function randomPointInPoly(poly) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of poly) {
    minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]);
    minZ = Math.min(minZ, p[1]); maxZ = Math.max(maxZ, p[1]);
  }
  for (let tries = 0; tries < 12; tries++) {
    const x = minX + Math.random() * (maxX - minX);
    const z = minZ + Math.random() * (maxZ - minZ);
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      if (((poly[i][1] > z) !== (poly[j][1] > z)) &&
        (x < ((poly[j][0] - poly[i][0]) * (z - poly[i][1])) / (poly[j][1] - poly[i][1]) + poly[i][0])) {
        inside = !inside;
      }
    }
    if (inside) return [x, z];
  }
  return null;
}

function mergeSimple(geoms) {
  let vcount = 0, icount = 0;
  for (const g of geoms) { vcount += g.attributes.position.count; icount += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(vcount * 3);
  const idx = new Uint32Array(icount);
  let vo = 0, io = 0;
  for (const g of geoms) {
    pos.set(g.attributes.position.array, vo * 3);
    const n = g.attributes.position.count;
    if (g.index) {
      for (let i = 0; i < g.index.count; i++) idx[io + i] = g.index.getX(i) + vo;
      io += g.index.count;
    } else {
      for (let i = 0; i < n; i++) idx[io + i] = i + vo;
      io += n;
    }
    vo += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeVertexNormals();
  return out;
}

export function zoneSizeMeters() {
  const [x0, z0] = latLonToWorld(ZONE.south, ZONE.west);
  const [x1, z1] = latLonToWorld(ZONE.north, ZONE.east);
  return Math.max(x1 - x0, z1 - z0);
}
