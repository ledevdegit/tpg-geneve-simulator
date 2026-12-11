import * as THREE from 'three';
import { TPG } from '../config.js?v=7';
import { createTextTexture } from '../world/materials.js?v=7';

const bodyMat = () => new THREE.MeshStandardMaterial({ color: TPG.white, roughness: 0.35, metalness: 0.15 });
const violetMat = () => new THREE.MeshStandardMaterial({ color: TPG.violet, roughness: 0.45, metalness: 0.1 });
const darkMat = () => new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.7 });
const glassMat = () => new THREE.MeshPhysicalMaterial({
  color: 0x18222c, roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.72,
});
const tyreMat = () => new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.95 });
const rimMat = () => new THREE.MeshStandardMaterial({ color: 0x9a9da3, roughness: 0.3, metalness: 0.8 });

function wheel(radius, width) {
  const g = new THREE.Group();
  const tyre = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 18), tyreMat());
  tyre.rotation.z = Math.PI / 2;
  g.add(tyre);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.03, 12), rimMat());
  rim.rotation.z = Math.PI / 2;
  g.add(rim);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.16, radius * 0.16, width + 0.07, 8), darkMat());
  hub.rotation.z = Math.PI / 2;
  g.add(hub);
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(width + 0.05, radius * 0.95, radius * 0.13), darkMat());
    spoke.rotation.x = (i / 5) * Math.PI;
    g.add(spoke);
  }
  return g;
}

function addBumpers(group, width, length, y = 0.5) {
  const geo = new THREE.BoxGeometry(width + 0.08, 0.3, 0.16);
  const f = new THREE.Mesh(geo, darkMat()); f.position.set(0, y, length / 2 + 0.01);
  const r = new THREE.Mesh(geo, darkMat()); r.position.set(0, y, -length / 2 - 0.01);
  group.add(f, r);
}

function addMirrors(group, width, frontZ, y = 2.0) {
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.05), darkMat());
    arm.position.set(s * (width / 2 + 0.19), y + 0.08, frontZ - 0.3);
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.19), darkMat());
    m.position.set(s * (width / 2 + 0.38), y - 0.12, frontZ - 0.3);
    group.add(arm, m);
  }
}

function addRoofAC(group, width, length, height, z) {
  const ac = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.55, 0.2, Math.min(3.4, length * 0.3)),
    new THREE.MeshStandardMaterial({ color: 0xcfd2d6, roughness: 0.55, metalness: 0.2 })
  );
  ac.position.set(0, height + 0.06, z === undefined ? -length * 0.06 : z);
  group.add(ac);
}

function addWindowPillars(group, width, glassY, from, to, skipZs = [], count = 7) {
  const span = to - from;
  const pillarGeo = new THREE.BoxGeometry(0.12, 1.18, 0.1);
  for (let i = 0; i <= count; i++) {
    const z = from + (i / count) * span;
    if (skipZs.some(dz => Math.abs(z - dz) < 1.1)) continue;
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(pillarGeo, bodyMat());
      p.position.set(s * (width / 2 + 0.015), glassY, z);
      group.add(p);
    }
  }
}

function lightsPair(w, y, z, color, size = 0.16) {
  const mat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: 0 });
  const geo = new THREE.BoxGeometry(size * 2.4, size, 0.08);
  const l = new THREE.Mesh(geo, mat); l.position.set(-w, y, z);
  const r = new THREE.Mesh(geo, mat); r.position.set(w, y, z);
  return { left: l, right: r, mat };
}

function makeDestinationTexture(line, destination) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0a0a0a';
  ctx.fillRect(0, 0, 1024, 192);
  ctx.fillStyle = '#ffb400';
  ctx.fillRect(20, 26, 150, 140);
  ctx.fillStyle = '#0a0a0a';
  ctx.font = 'bold 120px "Segoe UI", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(line || '—', 95, 102, 130);
  ctx.fillStyle = '#ffb400';
  ctx.font = 'bold 88px "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText((destination || 'TPG').slice(0, 26), 200, 102, 790);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function destinationDisplay(width, line, destination) {
  const tex = makeDestinationTexture(line, destination);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, width * 0.24),
    new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.75, roughness: 0.6 })
  );
  mesh.userData.updateText = (newLine, newDest) => {
    const t = makeDestinationTexture(newLine, newDest);
    mesh.material.map.dispose();
    mesh.material.map = t;
    mesh.material.emissiveMap = t;
    mesh.material.needsUpdate = true;
  };
  return mesh;
}

function buildInterior(group, length, width, height, frontZ) {
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.2, 0.06, length - 0.4),
    new THREE.MeshStandardMaterial({ color: 0x4a4d52, roughness: 0.9 })
  );
  floor.position.y = 0.42;
  group.add(floor);

  const seatMat = new THREE.MeshStandardMaterial({ color: 0x2e485e, roughness: 0.8 });
  const seatGeo = new THREE.BoxGeometry(0.42, 0.1, 0.4);
  const backGeo = new THREE.BoxGeometry(0.42, 0.5, 0.08);
  for (let x = -width / 2 + 0.5; x <= width / 2 - 0.5; x += 0.9) {
    for (let z = frontZ - 2.2; z > -length / 2 + 1; z -= 1.5) {
      const seat = new THREE.Mesh(seatGeo, seatMat);
      seat.position.set(x, 0.95, z);
      const back = new THREE.Mesh(backGeo, seatMat);
      back.position.set(x, 1.2, z + 0.22);
      group.add(seat, back);
    }
  }
}

function buildCab(group, width, cabZ, length) {
  const dash = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.3, 0.5, 0.5),
    new THREE.MeshStandardMaterial({ color: 0x26282c, roughness: 0.8 })
  );
  dash.position.set(0, 1.35, cabZ - 0.5);
  group.add(dash);

  const wheel = new THREE.Mesh(
    new THREE.TorusGeometry(0.26, 0.035, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0x1a1a1e, roughness: 0.6 })
  );
  wheel.position.set(-0.72, 1.5, cabZ - 0.95);
  wheel.rotation.x = -1.1;
  group.add(wheel);
  wheel.name = 'steeringWheel';

  const seat = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.55, 0.55),
    new THREE.MeshStandardMaterial({ color: 0x303338, roughness: 0.85 })
  );
  seat.position.set(-0.72, 0.95, cabZ - 1.35);
  group.add(seat);

  const console_ = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.25, 0.3),
    new THREE.MeshStandardMaterial({ color: 0x14161a, emissive: 0x201a10, emissiveIntensity: 0.5 })
  );
  console_.position.set(-0.72, 1.15, cabZ - 0.85);
  group.add(console_);
  void length;
}

function addWheelsAt(group, positions, radius, width, frontSteer = false) {
  const wheels = [];
  for (const [x, z] of positions) {
    const w = wheel(radius, width);
    w.position.set(x, radius, z);
    group.add(w);
    if (frontSteer && x < 0) wheels.push(w);
  }
  return wheels;
}

export function buildBusModel(spec, line, destination) {
  const { length, width, height } = spec;
  const group = new THREE.Group();

  const bodyH = height - 0.45;
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, bodyH, length), bodyMat());
  body.position.y = 0.45 + bodyH / 2;
  body.castShadow = true;
  group.add(body);

  const skirt = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.55, length - 0.4), violetMat());
  skirt.position.y = 0.5;
  group.add(skirt);

  const glassBand = new THREE.Mesh(new THREE.BoxGeometry(width + 0.05, 1.15, length - 1.6), glassMat());
  glassBand.position.y = 1.55 + 0.45;
  group.add(glassBand);

  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.25, 1.5), glassMat());
  windshield.position.set(0, 1.85, length / 2 - 0.02);
  group.add(windshield);
  const rearGlass = windshield.clone();
  rearGlass.position.z = -length / 2 + 0.02;
  rearGlass.rotation.y = Math.PI;
  group.add(rearGlass);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(width - 0.3, 0.12, length - 0.8), bodyMat());
  roof.position.y = height - 0.08;
  group.add(roof);

  for (const dz of [length * 0.28, -length * 0.1, -length * 0.34]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(width + 0.06, 2.0, 1.15), darkMat());
    door.position.set(0, 1.45, dz);
    door.name = 'door';
    door.userData.baseX = 0;
    group.add(door);
  }

  const head = lightsPair(width / 2 - 0.1, 0.85, length / 2 - 0.05, 0xfff2c0, 0.2);
  group.add(head.left, head.right);
  const tail = lightsPair(width / 2 - 0.1, 0.85, -length / 2 + 0.05, 0xff3020, 0.16);
  group.add(tail.left, tail.right);
  group.userData.headlightMat = head.mat;
  group.userData.taillightMat = tail.mat;

  addWheelsAt(group, [
    [-width / 2 + 0.15, length * 0.32], [width / 2 - 0.15, length * 0.32],
    [-width / 2 + 0.15, -length * 0.32], [width / 2 - 0.15, -length * 0.32],
  ], 0.52, 0.32, true);

  const display = destinationDisplay(width * 0.6, line, destination);
  display.position.set(0, 2.55, length / 2 - 0.06);
  group.add(display);
  group.userData.display = display;

  addBumpers(group, width, length, 0.5);
  addMirrors(group, width, length / 2, 2.05);
  addRoofAC(group, width, length, height);
  addWindowPillars(group, width, 2.0, -length / 2 + 1.0, length / 2 - 1.0, [length * 0.28, -length * 0.1, -length * 0.34], 8);

  const sideDisplay = destinationDisplay(width * 0.4, line, destination);
  sideDisplay.position.set(width / 2 + 0.02, 2.2, length * 0.2);
  sideDisplay.rotation.y = Math.PI / 2;
  group.add(sideDisplay);
  group.userData.sideDisplay = sideDisplay;

  buildInterior(group, length, width, height, length / 2);
  buildCab(group, width, length / 2, length);

  group.userData.driverCam = new THREE.Vector3(-0.72, 1.85, length / 2 - 1.15);
  return group;
}

export function buildArticulatedModel(spec, line, destination) {
  const group = new THREE.Group();
  const frontLen = 10.6, rearLen = spec.length - frontLen - 0.9;
  const width = spec.width, height = spec.height;

  const front = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height - 0.45, frontLen), bodyMat());
  body.position.y = 0.45 + (height - 0.45) / 2;
  body.castShadow = true;
  front.add(body);
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.55, frontLen - 0.4), violetMat());
  skirt.position.y = 0.5;
  front.add(skirt);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(width + 0.05, 1.15, frontLen - 1.4), glassMat());
  glass.position.y = 2.0;
  front.add(glass);
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.25, 1.55), glassMat());
  windshield.position.set(0, 1.9, frontLen / 2 - 0.02);
  front.add(windshield);
  for (const dz of [frontLen * 0.3, -frontLen * 0.25]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(width + 0.06, 2.0, 1.15), darkMat());
    door.position.set(0, 1.45, dz);
    front.add(door);
  }
  const head = lightsPair(width / 2 - 0.1, 0.85, frontLen / 2 - 0.05, 0xfff2c0, 0.2);
  front.add(head.left, head.right);
  addWheelsAt(front, [[-width / 2 + 0.15, frontLen * 0.3], [width / 2 - 0.15, frontLen * 0.3]], 0.52, 0.32, true);
  buildInterior(front, frontLen, width, height, frontLen / 2);
  buildCab(front, width, frontLen / 2, frontLen);
  const display = destinationDisplay(width * 0.6, line, destination);
  display.position.set(0, 2.6, frontLen / 2 - 0.06);
  front.add(display);
  group.add(front);

  addBumpers(front, width, frontLen, 0.5);
  addMirrors(front, width, frontLen / 2, 2.1);
  addRoofAC(front, width, frontLen, height, frontLen * 0.1);
  addWindowPillars(front, width, 2.0, -frontLen / 2 + 0.8, frontLen / 2 - 0.8, [frontLen * 0.3, -frontLen * 0.25], 4);

  const bellows = new THREE.Mesh(new THREE.BoxGeometry(width - 0.25, 2.3, 1.15), darkMat());
  bellows.position.set(0, 1.6, -frontLen / 2 - 0.45);
  group.add(bellows);

  const rear = new THREE.Group();
  rear.position.set(0, 0, -frontLen / 2 - 0.9);
  const rBody = new THREE.Mesh(new THREE.BoxGeometry(width, height - 0.45, rearLen), bodyMat());
  rBody.position.set(0, 0.45 + (height - 0.45) / 2, -rearLen / 2);
  rBody.castShadow = true;
  rear.add(rBody);
  const rSkirt = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.55, rearLen - 0.4), violetMat());
  rSkirt.position.set(0, 0.5, -rearLen / 2);
  rear.add(rSkirt);
  const rGlass = new THREE.Mesh(new THREE.BoxGeometry(width + 0.05, 1.15, rearLen - 1.3), glassMat());
  rGlass.position.set(0, 2.0, -rearLen / 2);
  rear.add(rGlass);
  for (const dz of [-rearLen * 0.15, -rearLen * 0.55]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(width + 0.06, 2.0, 1.15), darkMat());
    door.position.set(0, 1.45, dz);
    rear.add(door);
  }
  const tail = lightsPair(width / 2 - 0.1, 0.85, -rearLen + 0.05, 0xff3020, 0.16);
  rear.add(tail.left, tail.right);
  addWheelsAt(rear, [[-width / 2 + 0.15, -rearLen * 0.8], [width / 2 - 0.15, -rearLen * 0.8]], 0.52, 0.32);
  group.add(rear);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.3, 0.16), darkMat());
  rearBumper.position.set(0, 0.5, -rearLen - 0.01);
  rear.add(rearBumper);
  addRoofAC(rear, width, rearLen, height, -rearLen * 0.4);
  addWindowPillars(rear, width, 2.0, -rearLen + 0.8, -0.8, [-rearLen * 0.15, -rearLen * 0.55], 5);

  if (spec.trolley) {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x30343a, roughness: 0.4, metalness: 0.6 });
    for (const side of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 6.4, 6), poleMat);
      pole.position.set(side * 1.0, height + 2.2, -1.8);
      pole.rotation.x = 0.55;
      pole.rotation.z = side * -0.1;
      group.add(pole);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.22), poleMat);
      shoe.position.set(side * 1.0, height + 4.9, -4.5);
      group.add(shoe);
    }
  }

  group.userData.sections = { front, rear, jointZ: -frontLen / 2 - 0.9 };
  group.userData.display = display;
  group.userData.headlightMat = head.mat;
  group.userData.taillightMat = tail.mat;
  group.userData.driverCam = new THREE.Vector3(-0.72, 1.9, frontLen / 2 - 1.15);
  return group;
}

export function buildMinibusModel(spec, line, destination) {
  const { length, width, height } = spec;
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height - 0.75, length), bodyMat());
  body.position.y = 0.4 + (height - 0.75) / 2;
  body.castShadow = true;
  group.add(body);
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(width + 0.03, 0.45, length - 0.3), violetMat());
  skirt.position.y = 0.42;
  group.add(skirt);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.95, length - 1.2), glassMat());
  glass.position.y = height - 1.0;
  group.add(glass);
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.2, 1.1), glassMat());
  windshield.position.set(0, height - 1.05, length / 2 - 0.02);
  group.add(windshield);
  const head = lightsPair(width / 2 - 0.08, 0.8, length / 2 - 0.05, 0xfff2c0, 0.16);
  group.add(head.left, head.right);
  const tail = lightsPair(width / 2 - 0.08, 0.8, -length / 2 + 0.05, 0xff3020, 0.13);
  group.add(tail.left, tail.right);
  addWheelsAt(group, [
    [-width / 2 + 0.1, length * 0.3], [width / 2 - 0.1, length * 0.3],
    [-width / 2 + 0.1, -length * 0.3], [width / 2 - 0.1, -length * 0.3],
  ], 0.4, 0.26, true);
  const display = destinationDisplay(width * 0.5, line, destination);
  display.position.set(0, height - 0.42, length / 2 - 0.06);
  group.add(display);
  group.userData.display = display;
  buildCab(group, width, length / 2, length);
  addBumpers(group, width, length, 0.42);
  addMirrors(group, width, length / 2, height - 0.95);
  group.userData.headlightMat = head.mat;
  group.userData.taillightMat = tail.mat;
  group.userData.driverCam = new THREE.Vector3(-0.6, 1.7, length / 2 - 1.05);
  return group;
}

export function buildTramModel(spec, line, destination) {
  const group = new THREE.Group();
  const width = spec.width, height = spec.height;
  const secLen = 11.2;
  const sections = [];
  const white = bodyMat();

  const cabSection = new THREE.Group();
  const cab = new THREE.Mesh(new THREE.BoxGeometry(width, height - 0.6, secLen), white);
  cab.position.set(0, 0.35 + (height - 0.6) / 2, 0);
  cab.castShadow = true;
  cabSection.add(cab);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(width, 2.2, 1.6), white);
  nose.position.set(0, 1.3, secLen / 2 + 0.6);
  nose.rotation.x = -0.12;
  cabSection.add(nose);
  const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.2, 1.7), glassMat());
  frontGlass.position.set(0, 2.0, secLen / 2 + 1.35);
  frontGlass.rotation.x = -0.12;
  cabSection.add(frontGlass);
  const band = new THREE.Mesh(new THREE.BoxGeometry(width + 0.03, 0.5, secLen + 1.4), violetMat());
  band.position.set(0, 0.65, 0.6);
  cabSection.add(band);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 1.5, secLen - 1.6), glassMat());
  glass.position.y = 2.05;
  cabSection.add(glass);
  buildCab(cabSection, width, secLen / 2, secLen);
  sections.push(cabSection);
  group.add(cabSection);

  for (let i = 1; i < 3; i++) {
    const sec = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(width - 0.1, height - 0.6, secLen), white);
    body.position.set(0, 0.35 + (height - 0.6) / 2, -i * (secLen + 0.5));
    body.castShadow = true;
    sec.add(body);
    const sBand = new THREE.Mesh(new THREE.BoxGeometry(width - 0.05, 0.5, secLen), violetMat());
    sBand.position.set(0, 0.65, -i * (secLen + 0.5));
    sec.add(sBand);
    const sGlass = new THREE.Mesh(new THREE.BoxGeometry(width, 1.5, secLen - 1.6), glassMat());
    sGlass.position.set(0, 2.05, -i * (secLen + 0.5));
    sec.add(sGlass);
    sections.push(sec);
    group.add(sec);
  }

  for (let i = 0; i < 3; i++) {
    const bogie = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(width - 0.5, 0.5, 3.2), darkMat());
    bogie.add(frame);
    for (const x of [-(width / 2 - 0.4), width / 2 - 0.4]) {
      for (const z of [-1.0, 1.0]) {
        const w = wheel(0.38, 0.28);
        w.position.set(x, 0.38, z);
        bogie.add(w);
      }
    }
    bogie.position.set(0, 0.15, i === 0 ? secLen * 0.3 : -i * (secLen + 0.5) + secLen * 0.3);
    group.add(bogie);
  }

  const panto = new THREE.Group();
  const armA = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.9), darkMat());
  armA.rotation.x = 0.7; armA.position.set(0, height - 0.75, -secLen - 0.5 + 0.5);
  const armB = armA.clone(); armB.rotation.x = -0.7; armB.position.z += 1.0;
  const bow = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, 0.12), darkMat());
  bow.position.set(0, height - 0.2, -secLen - 0.5 + 1.0);
  panto.add(armA, armB, bow);
  group.add(panto);

  const display = destinationDisplay(width * 0.65, line, destination);
  display.position.set(0, 2.95, secLen / 2 + 1.36);
  group.add(display);
  group.userData.display = display;

  addWindowPillars(group, width, 2.05, -(secLen + 0.5) * 2 - secLen / 2 + 0.8, secLen / 2 - 0.8, [], 14);
  for (let i = 0; i < 3; i++) {
    addRoofAC(group, width - 0.15, secLen, height, -i * (secLen + 0.5) - secLen * 0.1);
  }
  group.userData.sections = { front: sections[0], rear: sections[2], jointZ: -(secLen + 0.5) };
  group.userData.headlightMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xfff2c0, emissiveIntensity: 0 });
  group.userData.taillightMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xff3020, emissiveIntensity: 0 });
  group.userData.driverCam = new THREE.Vector3(-0.7, 2.05, secLen / 2 - 0.9);
  return group;
}

export function buildVehicleModel(spec, line, destination) {
  if (spec.id === 'tram') return buildTramModel(spec, line, destination);
  if (spec.id === 'minibus') return buildMinibusModel(spec, line, destination);
  if (spec.articulated) return buildArticulatedModel(spec, line, destination);
  return buildBusModel(spec, line, destination);
}
