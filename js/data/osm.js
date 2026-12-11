import { OVERPASS_ENDPOINTS, ZONE, ORIGIN } from '../config.js?v=7';
import { latLonToWorld, clipPolygonToRect, ringArea } from '../geo.js?v=7';

const CACHE_VERSION = 'tpg-osm-v2';

function openCacheDB() {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open('tpg-sim-cache', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('data');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}

export async function fetchOSM(onStatus = () => {}) {
  const db = await openCacheDB();
  if (db) {
    const cached = await new Promise((resolve) => {
      try {
        const tx = db.transaction('data', 'readonly').objectStore('data').get(CACHE_VERSION);
        tx.onsuccess = () => resolve(tx.result || null);
        tx.onerror = () => resolve(null);
      } catch { resolve(null); }
    });
    const sameZone = cached && cached.zone &&
      cached.zone.south === ZONE.south && cached.zone.north === ZONE.north &&
      cached.zone.west === ZONE.west && cached.zone.east === ZONE.east;
    if (sameZone && cached.elements) {
      onStatus('Données OpenStreetMap chargées depuis le cache local');
      return cached.elements;
    }
  }

  const elements = [];
  const queries = buildQueries();
  const labels = [
    'bâtiments', 'routes', 'rails et cours d\'eau', 'parcs', 'transports publics',
  ];
  for (let qi = 0; qi < queries.length; qi++) {
    let ok = false;
    let lastErr = null;
    for (const endpoint of OVERPASS_ENDPOINTS) {
      try {
        onStatus(`Téléchargement des données OpenStreetMap — ${labels[qi]} (${new URL(endpoint).host})…`);
        const res = await fetch(endpoint, {
          method: 'POST',
          body: 'data=' + encodeURIComponent(queries[qi]),
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (!json.elements) throw new Error('Réponse vide');
        elements.push(...json.elements);
        ok = true;
        break;
      } catch (err) {
        lastErr = err;
        console.warn(`Overpass ${endpoint} échoué :`, err);
      }
    }
    if (!ok) throw new Error(
      'Impossible de télécharger les données OpenStreetMap (' + (lastErr && lastErr.message ? lastErr.message : 'réseau') + '). Vérifiez votre connexion internet puis rechargez la page.'
    );
  }
  if (!elements.length) throw new Error('Données OpenStreetMap vides');
  if (db) {
    try {
      const tx = db.transaction('data', 'readwrite');
      tx.objectStore('data').put({ zone: ZONE, elements }, CACHE_VERSION);
    } catch { /* cache plein : on continue sans cache */ }
  }
  return elements;
}

// Requêtes découpées : chaque lot reste léger pour les serveurs publics Overpass.
function buildQueries() {
  const b = `${ZONE.south},${ZONE.west},${ZONE.north},${ZONE.east}`;
  const q = (inner) => `[out:json][timeout:120];\n(\n${inner}\n);\nout geom;`;
  return [
    q(`  way["building"](${b});`),
    q(`  way["highway"](${b});`),
    q(`  way["railway"~"^(rail|tram|light_rail|narrow_gauge)$"](${b});\n  way["natural"="water"](${b});\n  way["waterway"](${b});`),
    q(`  way["leisure"~"^(park|garden|playground|pitch)$"](${b});\n  way["landuse"~"^(grass|forest|meadow|recreation_ground|cemetery)$"](${b});`),
    q(`  node["highway"="bus_stop"](${b});\n  node["railway"="tram_stop"](${b});\n  node["highway"="traffic_signals"](${b});\n  relation["route"~"^(bus|tram|trolleybus)$"](${b});`),
  ];
}

const CAR_TYPES = new Set([
  'motorway', 'motorway_link', 'trunk', 'primary', 'secondary', 'tertiary',
  'unclassified', 'residential', 'living_street', 'busway', 'service',
]);

const ROAD_WIDTHS = {
  motorway: 22, motorway_link: 10, trunk: 18, primary: 14, secondary: 12,
  tertiary: 10, unclassified: 8, residential: 8, living_street: 7,
  busway: 8, service: 5, pedestrian: 6, footway: 2.4, path: 2, steps: 2, cycleway: 2.4,
};

const BUILDING_KINDS = {
  house: [5.5, 8], detached: [5.5, 8], bungalow: [4, 6], hut: [3, 4],
  apartments: [13, 26], residential: [10, 20], dormitory: [14, 22],
  retail: [7, 11], commercial: [9, 16], office: [14, 30],
  hotel: [14, 24], industrial: [8, 12], warehouse: [8, 12],
  garage: [3, 3.5], garages: [3, 3.5], shed: [3, 4], roof: [3.5, 5],
  church: [12, 20], public: [12, 20], school: [9, 14], university: [12, 20],
  hospital: [12, 22], train_station: [10, 18], civic: [12, 22],
};

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function parseOSM(elements) {
  const data = {
    roads: [], rails: [], waterPolys: [], riverLines: [], greens: [],
    buildings: [], busStops: [], tramStops: [], signals: [],
    routes: { bus: [], tram: [], trolley: [] },
  };

  const junctionCount = new Map();
  for (const el of elements) {
    if (el.type !== 'way' || !el.geometry) continue;
    const hw = el.tags && el.tags.highway;
    if (!hw || !CAR_TYPES.has(hw)) continue;
    for (const p of el.geometry) {
      if (!p) continue;
      const k = p.lat.toFixed(6) + ',' + p.lon.toFixed(6);
      junctionCount.set(k, (junctionCount.get(k) || 0) + 1);
    }
  }

  for (const el of elements) {
    if (el.type === 'node') {
      const [x, z] = latLonToWorld(el.lat, el.lon);
      const t = el.tags || {};
      if (t.highway === 'bus_stop') {
        data.busStops.push({ id: el.id, name: t.name || 'Arrêt', x, z });
      } else if (t.railway === 'tram_stop') {
        data.tramStops.push({ id: el.id, name: t.name || 'Arrêt tram', x, z });
      } else if (t.highway === 'traffic_signals') {
        data.signals.push({ id: el.id, x, z });
      }
      continue;
    }

    if (el.type === 'relation') {
      parseRelation(el, data);
      continue;
    }

    if (el.type !== 'way' || !el.geometry) continue;
    const t = el.tags || {};
    const pts = el.geometry.filter(Boolean).map(p => latLonToWorld(p.lat, p.lon));
    if (pts.length < 2) continue;

    if (t.highway) {
      const hw = t.highway;
      const width = t.width ? parseFloat(t.width) || ROAD_WIDTHS[hw] || 6 : ROAD_WIDTHS[hw] || 6;
      data.roads.push({
        id: el.id, kind: hw, width,
        speed: hw === 'motorway' ? 90 : hw === 'trunk' ? 70 : hw === 'primary' || hw === 'secondary' || hw === 'tertiary' ? 50 : 30,
        oneway: t.oneway === 'yes' || t.junction === 'roundabout',
        sidewalk: ['primary', 'secondary', 'tertiary', 'residential', 'living_street', 'unclassified'].includes(hw),
        car: CAR_TYPES.has(hw),
        points: pts,
      });
    }

    if (t.railway === 'rail' || t.railway === 'narrow_gauge' || t.railway === 'light_rail') {
      data.rails.push({ kind: 'rail', points: pts, id: el.id });
    } else if (t.railway === 'tram') {
      data.rails.push({ kind: 'tram', points: pts, id: el.id });
    }

    if (t.natural === 'water' && isClosed(pts)) {
      pushClippedPoly(data.waterPolys, pts);
    }
    if (t.waterway) {
      if (t.waterway === 'riverbank' && isClosed(pts)) {
        pushClippedPoly(data.waterPolys, pts);
      } else if (['river', 'canal', 'stream'].includes(t.waterway)) {
        data.riverLines.push({ width: t.waterway === 'river' ? 30 : t.waterway === 'canal' ? 14 : 5, points: pts });
      }
    }

    if ((t.leisure && ['park', 'garden', 'playground', 'pitch'].includes(t.leisure)) ||
        (t.landuse && ['grass', 'forest', 'meadow', 'recreation_ground', 'cemetery'].includes(t.landuse))) {
      if (isClosed(pts)) data.greens.push(pts);
    }

    if (t.building && isClosed(pts) && pts.length >= 4) {
      const area = Math.abs(ringArea(pts));
      if (area < 0.5) continue;
      let height;
      if (t.height) {
        height = parseFloat(String(t.height).replace(',', '.').replace(/m.*/, '')) || 0;
      }
      if (!height && t['building:levels']) {
        height = (parseFloat(t['building:levels']) || 3) * 3.1 + 1.4;
      }
      if (!height) {
        const rand = seededRandom(el.id);
        const range = BUILDING_KINDS[t.building] || [7, 15];
        height = range[0] + rand() * (range[1] - range[0]);
      }
      height = Math.max(3, Math.min(height, 60));
      data.buildings.push({ points: pts, height, kind: t.building, area });
    }
  }

  for (const key of ['bus', 'tram', 'trolley']) {
    data.routes[key] = data.routes[key].filter(r => r.paths.length > 0 && r.ref);
  }
  return data;
}

function isClosed(pts) {
  if (pts.length < 4) return false;
  const a = pts[0], b = pts[pts.length - 1];
  return Math.abs(a[0] - b[0]) < 0.5 && Math.abs(a[1] - b[1]) < 0.5;
}

function pushClippedPoly(list, pts) {
  const clipped = clipPolygonToRect(pts, worldMinX(), worldMaxX(), worldMinZ(), worldMaxZ());
  if (clipped.length >= 3 && Math.abs(ringArea(clipped)) > 20) list.push(clipped);
}

const M_LAT = 111320;
const M_LON = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
function worldMinX() { return (ZONE.west - ORIGIN.lon) * M_LON - 30; }
function worldMaxX() { return (ZONE.east - ORIGIN.lon) * M_LON + 30; }
function worldMinZ() { return (ZONE.south - ORIGIN.lat) * M_LAT - 30; }
function worldMaxZ() { return (ZONE.north - ORIGIN.lat) * M_LAT + 30; }

function parseRelation(el, data) {
  const t = el.tags || {};
  const routeType = (t.route || '').match(/^(bus|tram|trolleybus)$/) ? t.route : null;
  if (!routeType) return;
  const key = routeType === 'trolleybus' ? 'trolley' : routeType;

  const wayGeoms = [];
  const stops = [];
  for (const m of (el.members || [])) {
    if (m.type === 'way' && m.geometry) {
      const pts = m.geometry.filter(Boolean).map(p => latLonToWorld(p.lat, p.lon));
      if (pts.length >= 2) wayGeoms.push(pts);
    } else if (m.type === 'node' && m.lat && ['stop_position', 'platform'].includes(m.role || '')) {
      const [x, z] = latLonToWorld(m.lat, m.lon);
      stops.push({ name: (m.tags && m.tags.name) || '', x, z });
    }
  }
  const paths = stitchChains(wayGeoms);
  if (!paths.length) return;
  data.routes[key].push({
    id: el.id, ref: t.ref || '?', from: t.from || '', to: t.to || '',
    operator: t.operator || '', colour: t.colour || '', paths, stops,
  });
}

function stitchChains(wayGeoms) {
  const used = new Array(wayGeoms.length).fill(false);
  const chains = [];
  const near = (a, b, tol = 6) => Math.hypot(a[0] - b[0], a[1] - b[1]) < tol;

  for (let i = 0; i < wayGeoms.length; i++) {
    if (used[i]) continue;
    used[i] = true;
    let chain = wayGeoms[i].slice();
    let extended = true;
    while (extended) {
      extended = false;
      const head = chain[0], tail = chain[chain.length - 1];
      for (let j = 0; j < wayGeoms.length; j++) {
        if (used[j]) continue;
        const w = wayGeoms[j];
        const ws = w[0], we = w[w.length - 1];
        if (near(tail, ws)) { chain = chain.concat(w.slice(1)); used[j] = true; extended = true; break; }
        if (near(tail, we)) { chain = chain.concat(w.slice(0, -1).reverse()); used[j] = true; extended = true; break; }
        if (near(head, we)) { chain = w.slice(0, -1).concat(chain); used[j] = true; extended = true; break; }
        if (near(head, ws)) { chain = w.slice(1).reverse().concat(chain); used[j] = true; extended = true; break; }
      }
    }
    if (chain.length >= 2) chains.push(chain);
  }
  chains.sort((a, b) => polyLen(b) - polyLen(a));
  return chains.slice(0, 4);
}

function polyLen(pts) {
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i-1][0], pts[i][1] - pts[i-1][1]);
  return l;
}

export function normalizeName(s) {
  return (s || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/^[a-z0-9 '-]+,\s*/, '')
    .replace(/[^a-z0-9]/g, '');
}
