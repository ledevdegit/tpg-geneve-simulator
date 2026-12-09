import * as THREE from 'three';

const SHIRT_COLORS = [0xc23b4e, 0x2e5e8f, 0x3f7a44, 0xd8a038, 0x7a4a8f, 0xd8d8d8, 0x35383e];

function personMesh() {
  const g = new THREE.Group();
  const shirt = new THREE.MeshStandardMaterial({
    color: SHIRT_COLORS[Math.floor(Math.random() * SHIRT_COLORS.length)], roughness: 0.9,
  });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.55, 3, 8), shirt);
  body.position.y = 1.05;
  body.castShadow = true;
  g.add(body);
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 8, 7),
    new THREE.MeshStandardMaterial({ color: 0xd8a882, roughness: 0.8 })
  );
  head.position.y = 1.62;
  g.add(head);
  return g;
}

export class PassengerManager {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.stopCrowds = new Map();
    this.boarding = [];
    this.alighting = [];
    this.onboard = 0;
    this.totalCarried = 0;
    this.line = null;
  }

  setLine(line) {
    this.clear();
    this.line = line || null;
    if (!line || !line.stops) return;
    for (const stop of line.stops) {
      const waiting = 1 + Math.floor(Math.random() * 5);
      const crowd = { stop, people: [], spawnTimer: 0 };
      for (let i = 0; i < waiting; i++) crowd.people.push(this.spawnAtStop(stop, i));
      this.stopCrowds.set(stop.name, crowd);
    }
  }

  spawnAtStop(stop, i) {
    const mesh = personMesh();
    const angle = Math.random() * Math.PI * 2;
    const r = 1.2 + Math.random() * 2.2;
    mesh.position.set(stop.x + Math.cos(angle) * r, 0, stop.z + Math.sin(angle) * r);
    this.group.add(mesh);
    return { mesh, home: mesh.position.clone(), state: 'waiting', target: null, speed: 1.2 };
  }

  clear() {
    this.group.clear();
    this.stopCrowds.clear();
    this.boarding = [];
    this.alighting = [];
    this.onboard = 0;
  }

  notifyStopServed(stop, alightingCount) {
    const crowd = this.stopCrowds.get(stop.name);
    if (!crowd) return;
    this.totalCarried += Math.min(this.onboard, alightingCount);
    this.onboard = Math.max(0, this.onboard - alightingCount);
    for (let i = 0; i < alightingCount; i++) {
      const mesh = personMesh();
      mesh.position.set(stop.x + (Math.random() - 0.5) * 2, 0, stop.z + (Math.random() - 0.5) * 2);
      this.group.add(mesh);
      const angle = Math.random() * Math.PI * 2;
      this.alighting.push({
        mesh,
        target: new THREE.Vector3(stop.x + Math.cos(angle) * 14, 0, stop.z + Math.sin(angle) * 14),
        speed: 1.1 + Math.random() * 0.5,
        life: 12,
      });
    }
  }

  requestBoarding(stop) {
    const crowd = this.stopCrowds.get(stop.name);
    if (!crowd || crowd.people.length === 0) return 0;
    const p = crowd.people.shift();
    if (p) {
      p.state = 'boarding';
      this.boarding.push(p);
    }
    return 1;
  }

  update(dt, playerX, playerZ, playerDoorsOpen, playerSpeed, playerCapacity, doorPos) {
    if (this.line) {
      for (const [, crowd] of this.stopCrowds) {
        crowd.spawnTimer -= dt;
        if (crowd.spawnTimer <= 0 && crowd.people.length < 9) {
          crowd.spawnTimer = 20 + Math.random() * 60;
          if (Math.random() < 0.65) {
            crowd.people.push(this.spawnAtStop(crowd.stop, crowd.people.length));
          }
        }
      }
    }

    for (let i = this.boarding.length - 1; i >= 0; i--) {
      const p = this.boarding[i];
      const target = doorPos;
      const dx = target.x - p.mesh.position.x;
      const dz = target.z - p.mesh.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 1.4 || !playerDoorsOpen) {
        if (playerDoorsOpen && d < 1.4 && this.onboard < playerCapacity) {
          this.onboard++;
          this.totalCarried++;
        }
        this.group.remove(p.mesh);
        this.boarding.splice(i, 1);
      } else {
        p.mesh.position.x += (dx / d) * p.speed * dt;
        p.mesh.position.z += (dz / d) * p.speed * dt;
        p.mesh.rotation.y = Math.atan2(dx, dz);
      }
    }

    for (let i = this.alighting.length - 1; i >= 0; i--) {
      const p = this.alighting[i];
      const dx = p.target.x - p.mesh.position.x;
      const dz = p.target.z - p.mesh.position.z;
      const d = Math.hypot(dx, dz);
      p.life -= dt;
      if (d < 0.5 || p.life <= 0) {
        this.group.remove(p.mesh);
        this.alighting.splice(i, 1);
      } else {
        p.mesh.position.x += (dx / d) * p.speed * dt;
        p.mesh.position.z += (dz / d) * p.speed * dt;
        p.mesh.rotation.y = Math.atan2(dx, dz);
      }
    }
  }

  waitingAt(stop) {
    const crowd = this.stopCrowds.get(stop.name);
    return crowd ? crowd.people.length : 0;
  }
}
