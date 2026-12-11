import { latLonToWorld } from '../geo.js?v=7';
import { ZONE } from '../config.js?v=7';

// Hauteurs réelles des bâtiments — SITG (Système d'information du territoire à Genève)
// Couche CAD_BATIMENT_HORSOL, open data République et canton de Genève.
// https://sitg.ge.ch/donnees/cad-batiment-horsol
const SITG_QUERY = 'https://vector.sitg.ge.ch/arcgis/rest/services/CAD_BATIMENT_HORSOL/FeatureServer/0/query';
const CACHE_KEY = 'tpg-sitg-v1';
const PAGE = 2000;

async function openCacheDB() {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open('tpg-sim-cache', 1);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readSitgCache() {
  const db = await openCacheDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction('data', 'readonly').objectStore('data').get(CACHE_KEY);
      tx.onsuccess = () => {
        const c = tx.result;
        const sameZone = c && c.zone &&
          c.zone.south === ZONE.south && c.zone.north === ZONE.north &&
          c.zone.west === ZONE.west && c.zone.east === ZONE.east;
        resolve(sameZone && c.list ? c.list : null);
      };
      tx.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeSitgCache(list) {
  const db = await openCacheDB();
  if (!db) return;
  try {
    const tx = db.transaction('data', 'readwrite');
    tx.objectStore('data').put({ zone: ZONE, list }, CACHE_KEY);
  } catch { /* cache plein : on continue sans cache */ }
}

// Récupère les centroïdes + hauteurs réelles des bâtiments du canton dans la zone.
// Retour : [lon, lat, hauteurMetres][]
export async function fetchSitgHeights(onStatus = () => {}) {
  const cached = await readSitgCache();
  if (cached) {
    onStatus('Hauteurs réelles chargées depuis le cache local');
    return cached;
  }

  const env = `${ZONE.west},${ZONE.south},${ZONE.east},${ZONE.north}`;
  const list = [];
  let offset = 0;

  while (true) {
    const url = SITG_QUERY +
      `?where=1%3D1&outFields=HAUTEUR&geometry=${encodeURIComponent(env)}` +
      '&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects' +
      `&outSR=4326&returnGeometry=true&f=geojson&resultOffset=${offset}&resultRecordCount=${PAGE}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`SITG HTTP ${res.status}`);
    const json = await res.json();
    const feats = (json && json.features) || [];

    for (const f of feats) {
      const h = f.properties && f.properties.HAUTEUR;
      const ring = f.geometry && f.geometry.coordinates && f.geometry.coordinates[0];
      if (!h || h < 2.5 || !ring || ring.length < 4) continue;
      let sx = 0, sy = 0;
      const pts = ring.slice(0, -1);
      for (const c of pts) { sx += c[0]; sy += c[1]; }
      const n = Math.max(1, pts.length);
      list.push([sx / n, sy / n, Math.min(h, 120)]);
    }

    if (feats.length < PAGE || offset > 80000) break;
    offset += PAGE;
    onStatus(`Hauteurs réelles des bâtiments (SITG)… ${list.length} récupérés`);
  }

  if (list.length) await writeSitgCache(list);
  return list;
}

// Applique les hauteurs SITG aux bâtiments OSM (appariement par centroïde le plus proche).
// Pure : utile pour les tests unitaires. Retourne le nombre de bâtiments mis à jour.
export function applySitgHeights(osm, sitgList, maxDist = 12) {
  if (!osm || !Array.isArray(osm.buildings) || !Array.isArray(sitgList)) return 0;

  const CELL = 16;
  const grid = new Map();
  osm.buildings.forEach((b, i) => {
    let sx = 0, sz = 0;
    for (const p of b.points) { sx += p[0]; sz += p[1]; }
    const n = Math.max(1, b.points.length);
    const cx = sx / n, cz = sz / n;
    const k = `${Math.round(cx / CELL)}:${Math.round(cz / CELL)}`;
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push({ i, cx, cz });
  });

  let updated = 0;
  for (const [lon, lat, h] of sitgList) {
    const [wx, wz] = latLonToWorld(lat, lon);
    const gx = Math.round(wx / CELL), gz = Math.round(wz / CELL);
    let best = null, bestD = maxDist * maxDist;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const cell = grid.get(`${gx + dx}:${gz + dz}`);
        if (!cell) continue;
        for (const c of cell) {
          const d = (c.cx - wx) * (c.cx - wx) + (c.cz - wz) * (c.cz - wz);
          if (d < bestD) { bestD = d; best = c; }
        }
      }
    }
    if (best) {
      osm.buildings[best.i].height = Math.max(3, h);
      updated++;
    }
  }
  return updated;
}

// Point d'entrée avec repli : si le SITG est indisponible, on garde les hauteurs estimées.
export async function updateBuildingHeights(osm, onStatus = () => {}) {
  try {
    const list = await fetchSitgHeights((s) => onStatus(s, '', 0.3));
    onStatus('Appariement des hauteurs réelles…', '', 0.8);
    const n = applySitgHeights(osm, list);
    onStatus(`${n} bâtiments avec leur hauteur réelle (SITG)`, '', 1);
    return n;
  } catch (err) {
    console.warn('SITG indisponible, hauteurs estimées conservées :', err);
    onStatus('Hauteurs réelles indisponibles — estimation locale utilisée', '', 1);
    return 0;
  }
}
