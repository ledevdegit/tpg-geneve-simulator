import * as THREE from 'three';
import { CAR_ROAD_TYPES } from '../config.js?v=7';

function key(x, z) {
  return x.toFixed(2) + ',' + z.toFixed(2);
}

export function edgePosition(edge, t, forward) {
  if (!edge.cum) {
    const cum = [0];
    for (let i = 1; i < edge.points.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(
        edge.points[i][0] - edge.points[i - 1][0],
        edge.points[i][1] - edge.points[i - 1][1]));
    }
    edge.cum = cum;
  }
  const total = edge.length;
  const tt = forward ? t : total - t;
  const cum = edge.cum;
  let i = 1;
  while (i < cum.length - 1 && cum[i] < tt) i++;
  const a = edge.points[i - 1], b = edge.points[i];
  const segL = (cum[i] - cum[i - 1]) || 1;
  const segT = Math.max(0, Math.min(1, (tt - cum[i - 1]) / segL));
  let dx = (b[0] - a[0]) / segL, dz = (b[1] - a[1]) / segL;
  if (!forward) { dx = -dx; dz = -dz; }
  const nx = -dz, nz = dx;
  return {
    x: a[0] + (b[0] - a[0]) * segT,
    z: a[1] + (b[1] - a[1]) * segT,
    dx, dz, nx, nz,
    heading: Math.atan2(dx, dz),
    endDist: forward ? total - t : t,
  };
}

export class LaneGraph {
  constructor(osm) {
    this.nodes = new Map();
    this.edges = [];
    this.junctionsOfSignal = [];
    this.build(osm);
  }

  addNode(x, z) {
    const k = key(x, z);
    let node = this.nodes.get(k);
    if (!node) {
      node = { key: k, x, z, out: [], id: this.nodes.size };
      this.nodes.set(k, node);
    }
    return node;
  }

  build(osm) {
    const roadWays = osm.roads.filter(r => r.car);
    const counts = new Map();
    for (const way of roadWays) {
      for (const p of way.points) {
        const k = key(p[0], p[1]);
        counts.set(k, (counts.get(k) || 0) + 1);
      }
    }
    const isJunction = (p) => {
      const k = key(p[0], p[1]);
      return counts.get(k) > 1;
    };

    for (const way of roadWays) {
      const pts = way.points;
      let segmentStart = 0;
      for (let i = 1; i < pts.length; i++) {
        if (isJunction(pts[i]) || i === pts.length - 1) {
          this.addEdge(way, pts.slice(segmentStart, i + 1));
          segmentStart = i;
        }
      }
    }

    for (const node of this.nodes.values()) {
      node.out.sort(() => Math.random() - 0.5);
    }
  }

  addEdge(way, points) {
    if (points.length < 2) return;
    const a = this.addNode(points[0][0], points[0][1]);
    const b = this.addNode(points[points.length - 1][0], points[points.length - 1][1]);
    if (a === b) return;
    let len = 0;
    for (let i = 1; i < points.length; i++) {
      len += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    }
    if (len < 1) return;
    const edge = {
      a, b, points, length: len,
      kind: way.kind, speed: way.speed, oneway: way.oneway, width: way.width,
      id: this.edges.length,
    };
    this.edges.push(edge);
    a.out.push({ edge, forward: true });
    if (!way.oneway) b.out.push({ edge, forward: false });
  }

  nearestNode(x, z, maxDist = 25) {
    let best = null, bestD = maxDist * maxDist;
    for (const node of this.nodes.values()) {
      const d = (node.x - x) ** 2 + (node.z - z) ** 2;
      if (d < bestD) { bestD = d; best = node; }
    }
    return best;
  }

  aStar(start, goal) {
    if (!start || !goal) return null;
    const open = new Map();
    const cameFrom = new Map();
    const gScore = new Map();
    const h = (n) => Math.hypot(n.x - goal.x, n.z - goal.z);
    const startKey = start.key;
    gScore.set(startKey, 0);
    open.set(startKey, { node: start, f: h(start) });
    const closed = new Set();
    let iterations = 0;

    while (open.size && iterations++ < 30000) {
      let currentEntry = null;
      for (const e of open.values()) {
        if (!currentEntry || e.f < currentEntry.f) currentEntry = e;
      }
      const current = currentEntry.node;
      if (current === goal) {
        const path = [current];
        let k = current.key;
        while (cameFrom.has(k)) {
          k = cameFrom.get(k);
          path.unshift(this.nodes.get(k));
        }
        return path;
      }
      open.delete(current.key);
      closed.add(current.key);
      for (const { edge, forward } of current.out) {
        const next = forward ? edge.b : edge.a;
        if (closed.has(next.key)) continue;
        const tg = gScore.get(current.key) + edge.length;
        if (tg < (gScore.get(next.key) ?? Infinity)) {
          gScore.set(next.key, tg);
          cameFrom.set(next.key, current.key);
          open.set(next.key, { node: next, f: tg + h(next) });
        }
      }
    }
    return null;
  }

  pathToPolyline(nodePath) {
    if (!nodePath || nodePath.length < 2) return null;
    const out = [];
    for (let i = 0; i < nodePath.length - 1; i++) {
      const a = nodePath[i], b = nodePath[i + 1];
      const link = a.out.find(o => (o.forward ? o.edge.b === b : o.edge.a === b));
      if (!link) return out.length > 1 ? out : null;
      const pts = link.forward ? link.edge.points : link.edge.points.slice().reverse();
      const startIdx = out.length ? 1 : 0;
      for (let j = startIdx; j < pts.length; j++) out.push([pts[j][0], pts[j][1]]);
    }
    return out.length >= 2 ? out : null;
  }
}

function vehicleMesh(type) {
  const g = new THREE.Group();
  const colors = [0xc0c4c8, 0x2a2f36, 0x84162a, 0x1c3a5e, 0x5a5e64, 0xd9d9d9, 0x3f5c3f];
  const color = type === 'taxi' ? 0xe8c832 : colors[Math.floor(Math.random() * colors.length)];
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.3 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x18222c, roughness: 0.15, metalness: 0.4 });

  let len, wid, hei;
  if (type === 'truck') { len = 9; wid = 2.5; hei = 3.2; }
  else if (type === 'van') { len = 5.4; wid = 2.1; hei = 2.6; }
  else { len = 4.5; wid = 1.85; hei = 1.45; }

  const body = new THREE.Mesh(new THREE.BoxGeometry(wid, hei * 0.62, len), bodyMat);
  body.position.y = hei * 0.45;
  body.castShadow = true;
  g.add(body);

  if (type === 'truck') {
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(wid, hei * 0.8, len * 0.62), new THREE.MeshStandardMaterial({ color: 0xd8d8d8, roughness: 0.7 }));
    cargo.position.set(0, hei * 0.55, -len * 0.16);
    g.add(cargo);
  } else {
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(wid - 0.15, hei * 0.45, len * 0.52), glassMat);
    cabin.position.set(0, hei * 0.78, -len * 0.05);
    g.add(cabin);
  }

  if (type === 'taxi') {
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.18, 0.28), new THREE.MeshStandardMaterial({ color: 0xffd23c, emissive: 0xa08000, emissiveIntensity: 0.4 }));
    sign.position.set(0, hei * 1.06, len * 0.18);
    g.add(sign);
  }

  const headMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xfff2c0, emissiveIntensity: 0 });
  for (const x of [-wid / 2 + 0.2, wid / 2 - 0.2]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.05), headMat);
    hl.position.set(x, hei * 0.4, len / 2);
    g.add(hl);
  }

  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.95 });
  const tyreGeo = new THREE.CylinderGeometry(hei * 0.22, hei * 0.22, 0.22, 10);
  for (const x of [-wid / 2 + 0.02, wid / 2 - 0.02]) {
    for (const z of [len * 0.32, -len * 0.32]) {
      const t = new THREE.Mesh(tyreGeo, tyreMat);
      t.rotation.z = Math.PI / 2;
      t.position.set(x, hei * 0.22, z);
      g.add(t);
    }
  }

  g.userData.headlightMat = headMat;
  return g;
}

export class TrafficManager {
  constructor(scene, osm, graph, signals) {
    this.scene = scene;
    this.graph = graph;
    this.vehicles = [];
    this.count = 0;
    this.signals = signals;
    this.player = null;
    this.osm = osm;
    this.group = new THREE.Group();
    scene.add(this.group);
  }

  setPlayer(vehicle) {
    this.player = vehicle;
  }

  setCount(n) {
    this.count = n;
    while (this.vehicles.length > n) {
      const v = this.vehicles.pop();
      this.group.remove(v.mesh);
    }
    while (this.vehicles.length < n) this.spawn();
  }

  spawn() {
    const types = ['car', 'car', 'car', 'car', 'car', 'car', 'taxi', 'van', 'van', 'truck'];
    const type = types[Math.floor(Math.random() * types.length)];
    const edge = this.graph.edges[Math.floor(Math.random() * this.graph.edges.length)];
    if (!edge || edge.kind === 'service') return;
    const mesh = vehicleMesh(type);
    this.group.add(mesh);
    const v = {
      type, mesh,
      edge, forward: Math.random() < 0.5 ? true : edge.oneway ? true : false,
      t: Math.random() * edge.length,
      speed: 5 + Math.random() * 5,
      desired: 0,
      maxSpeed: type === 'truck' ? 60 / 3.6 : 50 / 3.6,
      len: type === 'truck' ? 9 : type === 'van' ? 5.4 : 4.5,
      width: type === 'truck' ? 2.5 : 1.85,
      waitTimer: 0,
    };
    this.vehicles.push(v);
  }

  lightState(junction, offset, axis) {
    const t = (performance.now() / 1000 + offset) % 22;
    const nsGreen = t < 10, ewGreen = t >= 12 && t < 21;
    const green = axis === 'ns' ? nsGreen : ewGreen;
    const yellow = axis === 'ns' ? t >= 10 && t < 11.5 : t >= 21;
    if (green) return 'green';
    if (yellow) return 'yellow';
    return 'red';
  }

  update(dt) {
    for (const v of this.vehicles) {
      const pos = edgePosition(v.edge, v.t, v.forward);
      const { dx, dz, nx, nz } = pos;
      const laneOff = Math.min(2.6, v.edge.width / 4);
      const px = pos.x + nx * laneOff;
      const pz = pos.z + nz * laneOff;
      const heading = pos.heading;

      v.desired = Math.min(v.maxSpeed, v.edge.speed / 3.6 + 1);
      let stopFor = null;

      const endDist = pos.endDist;
      const endNode = v.forward ? v.edge.b : v.edge.a;
      if (endDist < 14 && endNode.signal) {
        const axis = Math.abs(dz) > Math.abs(dx) ? 'ns' : 'ew';
        const st = this.lightState(endNode.signal, endNode.signalOffset || 0, axis);
        if (st !== 'green' && endDist > 5) stopFor = 5;
        else if (st === 'red' && endDist <= 5) stopFor = 0;
      }

      let lead = Infinity;
      for (const o of this.vehicles) {
        if (o === v) continue;
        if (o.edge !== v.edge || o.forward !== v.forward) continue;
        const gap = (o.t - v.t) * (v.forward ? 1 : -1);
        if (gap > 0 && gap < lead) lead = gap - o.len;
      }
      if (lead < 9) stopFor = Math.min(stopFor ?? 999, Math.max(0, lead - 5));
      else if (lead < 16) v.desired = Math.min(v.desired, Math.max(2, (lead - 7) * 0.8));

      if (this.player && !this.player.railPath) {
        const relX = this.player.x - px, relZ = this.player.z - pz;
        const ahead = relX * dx + relZ * dz;
        const side = Math.abs(relX * nx + relZ * nz);
        if (ahead > 0 && ahead < 12 && side < 2.6) {
          stopFor = Math.min(stopFor ?? 999, Math.max(0, ahead - 5.5));
        }
      }

      const accel = stopFor !== null
        ? -Math.min(8, (v.speed * v.speed) / Math.max(1, stopFor))
        : (v.desired - v.speed) * 1.4;
      v.speed = Math.max(0, Math.min(v.maxSpeed, v.speed + accel * dt));

      v.t += v.speed * dt;
      if (v.t >= v.edge.length) {
        const choices = endNode.out.filter(o =>
          !(o.edge === v.edge && o.forward === !v.forward));
        let pick = null;
        if (choices.length) {
          let bestDiff = Infinity;
          for (const c of choices) {
            const nEdge = c.edge;
            const nDir = c.forward ? 1 : -1;
            const nPts = nEdge.points;
            const na = nDir > 0 ? nPts[0] : nPts[nPts.length - 1];
            const nb = nDir > 0 ? nPts[1] : nPts[nPts.length - 2];
            const ndx = nb[0] - na[0], ndz = nb[1] - na[1];
            const diff = Math.abs(Math.atan2(ndx, ndz) - heading);
            if (diff < bestDiff) { bestDiff = diff; pick = c; }
          }
          if (Math.random() < 0.45) pick = choices[Math.floor(Math.random() * choices.length)];
        }
        if (pick) {
          v.edge = pick.edge;
          v.forward = pick.forward;
          v.t = 0;
        } else {
          v.forward = !v.forward;
          v.t = 0;
        }
      }

      v.mesh.position.set(px, 0, pz);
      v.mesh.rotation.y = heading;
      if (v.mesh.userData.headlightMat) {
        v.mesh.userData.headlightMat.emissiveIntensity = this.nightHint ? 1.4 : 0;
      }
    }
  }

  setNight(night) {
    this.nightHint = night > 0.5;
  }
}

export function attachSignalsToGraph(graph, osmSignals) {
  for (const sig of osmSignals) {
    const node = graph.nearestNode(sig.x, sig.z, 18);
    if (node && !node.signal) {
      node.signal = sig;
      node.signalOffset = Math.random() * 22;
      graph.junctionsOfSignal.push(node);
    }
  }
}
