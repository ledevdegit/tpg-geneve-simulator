import * as THREE from 'three';
import { offsetPolyline } from '../world/roads.js?v=7';

const SHIRT_COLORS = [0xc23b4e, 0x2e5e8f, 0x3f7a44, 0xd8a038, 0x7a4a8f, 0xd8d8d8, 0x35383e];

function personMesh() {
  const g = new THREE.Group();
  const shirt = new THREE.MeshStandardMaterial({
    color: SHIRT_COLORS[Math.floor(Math.random() * SHIRT_COLORS.length)], roughness: 0.9,
  });
  const pants = new THREE.MeshStandardMaterial({ color: 0x2c3038, roughness: 0.9 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xd8a882, roughness: 0.8 });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.55, 3, 8), shirt);
  body.position.y = 1.05;
  body.castShadow = true;
  g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 7), skin);
  head.position.y = 1.62;
  g.add(head);
  for (const x of [-0.1, 0.1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.72, 6), pants);
    leg.position.set(x, 0.36, 0);
    g.add(leg);
  }
  return g;
}

export class PedestrianManager {
  constructor(scene, osm) {
    this.scene = scene;
    this.paths = [];
    this.pedestrians = [];
    this.count = 0;
    this.group = new THREE.Group();
    scene.add(this.group);

    for (const road of osm.roads) {
      if (!road.sidewalk) continue;
      const off = road.width / 2 + 1.6;
      this.paths.push(offsetPolyline(road.points, off));
      this.paths.push(offsetPolyline(road.points, -off));
    }
    this.pathLengths = this.paths.map(p => {
      let l = 0;
      for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i-1][0], p[i][1] - p[i-1][1]);
      return l;
    });
  }

  setCount(n) {
    this.count = n;
    while (this.pedestrians.length > n) {
      const p = this.pedestrians.pop();
      this.group.remove(p.mesh);
    }
    while (this.pedestrians.length < n) {
      const idx = Math.floor(Math.random() * this.paths.length);
      if (!this.paths[idx]) break;
      const mesh = personMesh();
      this.group.add(mesh);
      this.pedestrians.push({
        mesh, pathIdx: idx, s: Math.random() * this.pathLengths[idx],
        speed: 0.9 + Math.random() * 0.7, dir: Math.random() < 0.5 ? 1 : -1,
        phase: Math.random() * 10,
      });
    }
  }

  update(dt, time) {
    for (const p of this.pedestrians) {
      p.s += p.speed * p.dir * dt;
      if (p.s >= this.pathLengths[p.pathIdx] || p.s <= 0) {
        p.dir *= -1;
        p.s = Math.max(0, Math.min(this.pathLengths[p.pathIdx], p.s));
        if (Math.random() < 0.4) {
          p.pathIdx = Math.floor(Math.random() * this.paths.length);
          p.s = Math.random() * this.pathLengths[p.pathIdx];
        }
      }
      const pts = this.paths[p.pathIdx];
      let acc = 0, i = 1;
      while (i < pts.length - 1 && acc + Math.hypot(pts[i][0] - pts[i-1][0], pts[i][1] - pts[i-1][1]) < p.s) {
        acc += Math.hypot(pts[i][0] - pts[i-1][0], pts[i][1] - pts[i-1][1]);
        i++;
      }
      const a = pts[i - 1], b = pts[i];
      const segL = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const t = (p.s - acc) / segL;
      p.mesh.position.set(
        a[0] + (b[0] - a[0]) * t,
        Math.abs(Math.sin(time * 6 + p.phase)) * 0.03,
        a[1] + (b[1] - a[1]) * t
      );
      p.mesh.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]) + (p.dir < 0 ? Math.PI : 0);
    }
  }
}
