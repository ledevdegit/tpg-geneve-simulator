import { dist2D, polylineLength, pointAtDistance, projectOnPath } from '../geo.js?v=7';
import { normalizeName } from '../data/osm.js?v=7';

export class Line {
  constructor(def) {
    Object.assign(this, def);
    this.path = def.path;
    this.length = polylineLength(def.path);
    this.stops = def.stops.map((s, i) => {
      const proj = projectOnPath(this.path, s.x, s.z, 1);
      return { ...s, index: i, s: Math.max(0, proj.s) };
    });
    for (let i = 1; i < this.stops.length; i++) {
      if (this.stops[i].s <= this.stops[i - 1].s) this.stops[i].s = this.stops[i - 1].s + 5;
    }
  }

  timetable(startHour = 5.5, endHour = 24.5, frequencyMin = 8) {
    const table = [];
    for (let h = startHour; h < endHour; h += frequencyMin / 60) {
      table.push(h);
    }
    return table;
  }

  nextStopAfter(s) {
    for (const stop of this.stops) {
      if (stop.s > s + 2) return stop;
    }
    return this.stops[this.stops.length - 1];
  }

  reversed() {
    return new Line({
      ...this,
      path: this.path.slice().reverse(),
      stops: this.stops.slice().reverse().map(s => ({ ...s, x: s.x, z: s.z })),
    });
  }
}

export class LineManager {
  constructor(osm, graph) {
    this.osm = osm;
    this.graph = graph;
    this.lines = [];
    this.buildBusLines();
    this.buildTrolleyLines();
    this.buildTramLines();
  }

  buildBusLines() {
    for (const route of this.osm.routes.bus) {
      if (route.operator && !/TPG/i.test(route.operator)) continue;
      const path = route.paths[0];
      if (!path || polylineLength(path) < 300) continue;
      const stops = this.resolveStops(route, this.osm.busStops, 15);
      if (stops.length < 2) continue;
      this.lines.push(new Line({
        ref: route.ref, from: route.from, to: route.to,
        vehicle: 'bus', operator: route.operator || 'TPG',
        path, stops, frequency: 8,
      }));
    }
  }

  buildTrolleyLines() {
    for (const route of this.osm.routes.trolley) {
      const path = route.paths[0];
      if (!path || polylineLength(path) < 300) continue;
      const stops = this.resolveStops(route, this.osm.busStops, 15);
      if (stops.length < 2) continue;
      this.lines.push(new Line({
        ref: route.ref, from: route.from, to: route.to,
        vehicle: 'trolley', operator: route.operator || 'TPG',
        path, stops, frequency: 8,
      }));
    }
  }

  buildTramLines() {
    for (const route of this.osm.routes.tram) {
      const path = route.paths[0];
      if (!path || polylineLength(path) < 300) continue;
      const stops = this.resolveStops(route, this.osm.tramStops, 20);
      if (stops.length < 2) continue;
      this.lines.push(new Line({
        ref: route.ref, from: route.from, to: route.to,
        vehicle: 'tram', operator: route.operator || 'TPG',
        path, stops, frequency: 10,
      }));
    }
  }

  resolveStops(route, stopPool, maxDist) {
    const out = [];
    const used = new Set();
    for (const rs of route.stops) {
      let best = null, bestD = maxDist;
      for (const cand of stopPool) {
        if (used.has(cand.id)) continue;
        const d = dist2D(rs.x, rs.z, cand.x, cand.z);
        if (d < bestD) {
          const nameMatch = rs.name && normalizeName(rs.name) === normalizeName(cand.name);
          const score = d - (nameMatch ? 10 : 0);
          if (!best || score < best.score) best = { ...cand, score };
          bestD = d;
        }
      }
      if (best) {
        used.add(best.id);
        out.push({ name: best.name || rs.name || 'Arrêt', x: rs.x, z: rs.z, id: best.id });
      }
    }
    const seen = new Set();
    return out.filter(s => {
      const k = s.name;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  linesFor(vehicleType) {
    return this.lines.filter(l => l.vehicle === vehicleType);
  }

  findLine(ref, vehicle) {
    return this.lines.find(l => l.ref === ref && l.vehicle === vehicle) || null;
  }

  describeLine(line) {
    const first = line.stops[0];
    const last = line.stops[line.stops.length - 1];
    return {
      ref: line.ref,
      vehicle: line.vehicle,
      terminus: last ? last.name : (line.to || '?'),
      origin: first ? first.name : (line.from || '?'),
      stopCount: line.stops.length,
      lengthKm: (line.length / 1000).toFixed(1),
    };
  }
}

export function spawnTransformForLine(line, atStart = true) {
  const s = atStart ? 0.5 : line.length - 0.5;
  const p = pointAtDistance(line.path, s);
  return { x: p.x, z: p.z, heading: p.heading };
}
