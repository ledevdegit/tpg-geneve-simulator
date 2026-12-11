import { ORIGIN } from './config.js?v=7';

const M_PER_DEG_LAT = 111320;
const M_PER_DEG_LON = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);

export function latLonToWorld(lat, lon) {
  return [
    (lon - ORIGIN.lon) * M_PER_DEG_LON,
    (lat - ORIGIN.lat) * M_PER_DEG_LAT,
  ];
}

export function worldToLatLon(x, z) {
  return [
    ORIGIN.lat + z / M_PER_DEG_LAT,
    ORIGIN.lon + x / M_PER_DEG_LON,
  ];
}

export function bearing(p1, p2) {
  return Math.atan2(p2[0] - p1[0], -(p2[1] - p1[1]));
}

export function dist2D(ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  return Math.sqrt(dx * dx + dz * dz);
}

export function polylineLength(points) {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += dist2D(points[i - 1][0], points[i - 1][1], points[i][0], points[i][1]);
  }
  return len;
}

export function pointAtDistance(points, target) {
  let acc = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const seg = dist2D(a[0], a[1], b[0], b[1]);
    if (acc + seg >= target) {
      const t = seg > 1e-6 ? (target - acc) / seg : 0;
      return {
        x: a[0] + (b[0] - a[0]) * t,
        z: a[1] + (b[1] - a[1]) * t,
        heading: Math.atan2(b[0] - a[0], b[1] - a[1]),
        index: i,
      };
    }
    acc += seg;
  }
  const n = points.length - 1;
  const a = points[n - 1] || points[0];
  const b = points[n] || points[0];
  return {
    x: b[0], z: b[1],
    heading: Math.atan2(b[0] - a[0], b[1] - a[1]),
    index: n,
  };
}

export function projectOnPath(points, px, pz, hintIndex = 1) {
  let best = { d: Infinity, s: 0, index: 1, t: 0 };
  let acc = 0;
  const n = points.length;
  const start = Math.max(1, hintIndex - 40);
  const end = Math.min(n - 1, hintIndex + 60);
  for (let i = start; i <= end; i++) {
    const a = points[i - 1], b = points[i];
    const seg = dist2D(a[0], a[1], b[0], b[1]);
    if (seg > 1e-6) {
      const t = Math.max(0, Math.min(1,
        ((px - a[0]) * (b[0] - a[0]) + (pz - a[1]) * (b[1] - a[1])) / (seg * seg)));
      const cx = a[0] + (b[0] - a[0]) * t;
      const cz = a[1] + (b[1] - a[1]) * t;
      const d = dist2D(px, pz, cx, cz);
      if (d < best.d) best = { d, s: acc + seg * t, index: i, t };
    }
    acc += seg;
  }
  if (best.d === Infinity) {
    for (let i = 1; i < n; i++) {
      const seg = dist2D(points[i-1][0], points[i-1][1], points[i][0], points[i][1]);
      const d = Math.min(dist2D(px, pz, points[i-1][0], points[i-1][1]), dist2D(px, pz, points[i][0], points[i][1]));
      if (d < best.d) best = { d, s: acc, index: i, t: 0 };
      acc += seg;
    }
  }
  best.dist = best.d;
  return best;
}

export function clipPolygonToRect(poly, minX, maxX, minZ, maxZ) {
  const out = [];
  const edges = [
    [p => p[0] >= minX, (a, b) => intersectX(a, b, minX)],
    [p => p[0] <= maxX, (a, b) => intersectX(a, b, maxX)],
    [p => p[1] >= minZ, (a, b) => intersectZ(a, b, minZ)],
    [p => p[1] <= maxZ, (a, b) => intersectZ(a, b, maxZ)],
  ];
  let current = poly;
  for (const [inside, intersect] of edges) {
    if (current.length === 0) return [];
    const next = [];
    for (let i = 0; i < current.length; i++) {
      const prev = current[(i + current.length - 1) % current.length];
      const cur = current[i];
      const prevIn = inside(prev), curIn = inside(cur);
      if (curIn) {
        if (!prevIn) next.push(intersect(prev, cur));
        next.push(cur);
      } else if (prevIn) {
        next.push(intersect(prev, cur));
      }
    }
    current = next;
  }
  for (const p of current) out.push(p);
  return out;
}

function intersectX(a, b, x) {
  const t = (x - a[0]) / (b[0] - a[0]);
  return [x, a[1] + (b[1] - a[1]) * t];
}
function intersectZ(a, b, z) {
  const t = (z - a[1]) / (b[1] - a[1]);
  return [a[0] + (b[0] - a[0]) * t, z];
}

export function ringArea(points) {
  let a = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i], q = points[(i + 1) % points.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}
