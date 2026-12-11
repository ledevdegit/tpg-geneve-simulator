import * as THREE from 'three';
import { TPG } from '../config.js?v=7';
import { createTextTexture } from './materials.js?v=7';
import { dist2D } from '../geo.js?v=7';

export function buildStopFurniture(scene, stops, materials, customModel = null) {
  const group = new THREE.Group();
  const signTex = createTextTexture('tpg', { bg: '#8f1854', fg: '#ffffff', font: 'bold 150px sans-serif' });

  for (const stop of stops) {
    const g = new THREE.Group();
    g.position.set(stop.x, 0, stop.z);

    if (customModel) {
      const m = customModel.clone();
      g.add(m);
    } else {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3, 6), materials.pole);
      pole.position.y = 1.5;
      g.add(pole);

      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(0.85, 0.28),
        new THREE.MeshStandardMaterial({ map: signTex, side: THREE.DoubleSide, roughness: 0.6 })
      );
      sign.position.set(0, 2.75, 0);
      g.add(sign);

      const shelter = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(4, 0.12, 1.6), materials.shelter);
      base.position.y = 0.06;
      shelter.add(base);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.1, 1.9), materials.shelter);
      roof.position.y = 2.5;
      shelter.add(roof);
      const back = new THREE.Mesh(new THREE.BoxGeometry(4, 2.2, 0.06), materials.shelterGlass);
      back.position.set(0, 1.25, -0.75);
      shelter.add(back);
      const side1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.2, 1.7), materials.shelterGlass);
      side1.position.set(-2, 1.25, 0);
      shelter.add(side1);
      const bench = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 0.4), materials.shelter);
      bench.position.set(0, 0.55, -0.55);
      shelter.add(bench);
      const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.75, 8), materials.shelter);
      bin.position.set(2.5, 0.37, 0.4);
      shelter.add(bin);

      const machine = new THREE.Group();
      const mBody = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.5, 0.4), materials.shelter);
      mBody.position.y = 0.75;
      machine.add(mBody);
      const mScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.4, 0.3),
        new THREE.MeshStandardMaterial({ color: 0x11161c, roughness: 0.2, emissive: 0x1c2c40, emissiveIntensity: 0.6 })
      );
      mScreen.position.set(0, 1.15, 0.21);
      machine.add(mScreen);
      const mBand = new THREE.Mesh(new THREE.BoxGeometry(0.67, 0.22, 0.42), materials.tpgViolet);
      mBand.position.set(0, 1.42, 0);
      machine.add(mBand);
      machine.position.set(3.4, 0, 0.6);
      g.add(shelter, machine);
    }

    scene.add(g);
    stop.object3d = g;
  }
  return group;
}

export function buildStreetLamps(scene, osm, materials) {
  const positions = [];
  for (const road of osm.roads) {
    if (!['primary', 'secondary', 'tertiary', 'trunk', 'residential'].includes(road.kind)) continue;
    let acc = 0;
    for (let i = 1; i < road.points.length; i++) {
      const a = road.points[i - 1], b = road.points[i];
      const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
      acc += segLen;
      if (acc >= 42) {
        acc = 0;
        const dx = b[0] - a[0], dz = b[1] - a[1];
        const len = Math.hypot(dx, dz) || 1;
        const nx = -dz / len, nz = dx / len;
        const side = Math.random() < 0.5 ? 1 : -1;
        const off = road.width / 2 + 1.2;
        positions.push([a[0] + nx * off * side, a[1] + nz * off * side, Math.atan2(dx, dz)]);
      }
    }
  }

  const group = new THREE.Group();
  if (!positions.length) return group;

  const poleGeo = new THREE.CylinderGeometry(0.06, 0.09, 6, 5);
  const poleInst = new THREE.InstancedMesh(poleGeo, materials.pole, positions.length);
  const headGeo = new THREE.SphereGeometry(0.18, 6, 5);
  const headMat = new THREE.MeshStandardMaterial({
    color: 0x222222, emissive: 0xffdf9e, emissiveIntensity: 0,
  });
  const headInst = new THREE.InstancedMesh(headGeo, headMat, positions.length);
  const m4 = new THREE.Matrix4();
  positions.forEach(([x, z], i) => {
    m4.makeTranslation(x, 3, z);
    poleInst.setMatrixAt(i, m4);
    m4.makeTranslation(x, 6.1, z);
    headInst.setMatrixAt(i, m4);
  });
  poleInst.castShadow = true;
  group.add(poleInst, headInst);
  group.userData.headMat = headMat;
  scene.add(group);
  return group;
}

export class TrafficSignalVisuals {
  constructor(scene, signals, materials) {
    this.items = [];
    const poleGeo = new THREE.CylinderGeometry(0.06, 0.06, 3.4, 6);
    const boxGeo = new THREE.BoxGeometry(0.26, 0.72, 0.22);
    const lampGeo = new THREE.SphereGeometry(0.09, 6, 5);
    const redMat = new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0x000000 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0x333300, emissive: 0x000000 });
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x003300, emissive: 0x000000 });

    for (const sig of signals) {
      const g = new THREE.Group();
      g.position.set(sig.x, 0, sig.z);
      const pole = new THREE.Mesh(poleGeo, materials.pole);
      pole.position.y = 1.7;
      g.add(pole);
      const box = new THREE.Mesh(boxGeo, materials.shelter);
      box.position.y = 3.2;
      g.add(box);
      const lights = [];
      for (const [mat, y] of [[redMat, 3.44], [yellowMat, 3.2], [greenMat, 2.96]]) {
        const lamp = new THREE.Mesh(lampGeo, mat.clone());
        lamp.position.set(0, y, 0.12);
        g.add(lamp);
        lights.push(lamp);
      }
      scene.add(g);
      this.items.push({ signal: sig, lights, mats: { red: lights[0].material, yellow: lights[1].material, green: lights[2].material } });
    }
  }

  setState(signal, state) {
    const item = this.items.find(i => i.signal === signal);
    if (!item) return;
    const on = (mat, color) => { mat.emissive.setHex(color); mat.emissiveIntensity = 1.6; };
    const off = (mat) => { mat.emissive.setHex(0x000000); mat.emissiveIntensity = 0; };
    off(item.mats.red); off(item.mats.yellow); off(item.mats.green);
    if (state === 'red') on(item.mats.red, 0xff2020);
    else if (state === 'yellow') on(item.mats.yellow, 0xffc010);
    else if (state === 'green') on(item.mats.green, 0x30e050);
  }

  updateNight(intensity) {
    for (const it of this.items) {
      for (const key of ['red', 'yellow', 'green']) {
        if (it.mats[key].emissiveIntensity > 0) it.mats[key].emissiveIntensity = 1.2 + intensity * 0.8;
      }
    }
  }
}

// Passages piétons (zebra) aux abords des carrefours à feux.
export function buildCrosswalks(scene, graph, materials) {
  const stripes = [];
  const seen = new Set();
  for (const node of graph.junctionsOfSignal) {
    for (const link of node.out) {
      const edge = link.edge;
      if (seen.has(edge.id)) continue;
      seen.add(edge.id);
      if (edge.length < 22) continue;
      const pts = edge.points;
      let dx, dz;
      if (Math.hypot(pts[0][0] - node.x, pts[0][1] - node.z) < 2) {
        dx = pts[1][0] - pts[0][0]; dz = pts[1][1] - pts[0][1];
      } else {
        dx = pts[pts.length - 2][0] - pts[pts.length - 1][0];
        dz = pts[pts.length - 2][1] - pts[pts.length - 1][1];
      }
      const len = Math.hypot(dx, dz) || 1;
      dx /= len; dz /= len;
      const latX = dz, latZ = -dx;
      const w = Math.max(4, Math.min(edge.width || 7, 12));
      const cx = node.x + dx * 9, cz = node.z + dz * 9;
      const heading = Math.atan2(dx, dz);
      for (let s = -w / 2 + 0.5; s <= w / 2 - 0.5; s += 0.95) {
        stripes.push({ x: cx + latX * s, z: cz + latZ * s, heading });
      }
    }
  }
  if (!stripes.length) return 0;

  const geo = new THREE.BoxGeometry(0.5, 0.02, 2.6);
  const mesh = new THREE.InstancedMesh(geo, materials.marking, stripes.length);
  const dummy = new THREE.Object3D();
  stripes.forEach((st, i) => {
    dummy.position.set(st.x, 0.11, st.z);
    dummy.rotation.set(0, st.heading, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  scene.add(mesh);
  return stripes.length;
}
