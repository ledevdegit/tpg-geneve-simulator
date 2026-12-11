import { ZONE, GENEVA_ALTITUDE } from '../config.js?v=7';
import { worldToLatLon } from '../geo.js?v=7';

function wgs84ToLv95(lat, lon) {
  const phi = (lat * 3600 - 169028.66) / 10000;
  const lam = (lon * 3600 - 26782.5) / 10000;
  const easting = 2600072.37
    + 211455.93 * lam - 18538.37 * lam * lam
    - 8.11 * lam * lam * lam - 17.45 * phi * phi
    - 104.34 * phi * phi * lam + 3.3 * phi * lam * lam * lam;
  const northing = 1200147.19
    + 308807.95 * phi + 3745.25 * lam * lam
    + 76.63 * phi * phi - 194.56 * phi * phi * lam
    + 119.79 * lam * lam * lam;
  return [easting, northing];
}

export class TerrainSampler {
  constructor() {
    this.samples = null;
    this.source = 'flat';
  }

  async init(onStatus = () => {}) {
    try {
      onStatus('Consultation du relief Swisstopo…');
      const n = 5;
      const grid = [];
      for (let i = 0; i < n; i++) {
        const row = [];
        for (let j = 0; j < n; j++) {
          const lat = ZONE.south + ((ZONE.north - ZONE.south) * i) / (n - 1);
          const lon = ZONE.west + ((ZONE.east - ZONE.west) * j) / (n - 1);
          const [e, nn] = wgs84ToLv95(lat, lon);
          const res = await fetch(
            `https://api3.geo.admin.ch/rest/services/altitude/altitude?easting=${e.toFixed(1)}&northing=${nn.toFixed(1)}`,
            { signal: AbortSignal.timeout(8000) }
          );
          if (!res.ok) throw new Error(`alti HTTP ${res.status}`);
          const json = await res.json();
          const h = parseFloat(json.altitude);
          if (!Number.isFinite(h)) throw new Error('alti invalide');
          row.push(h);
        }
        grid.push(row);
      }
      this.samples = { grid, n };
      this.source = 'swisstopo';
    } catch (err) {
      console.warn('Swisstopo indisponible, terrain plat (375 m) :', err);
      this.samples = null;
      this.source = 'flat';
    }
  }

  heightAtWorld(x, z) {
    if (!this.samples) return GENEVA_ALTITUDE;
    const [lat, lon] = worldToLatLon(x, z);
    const fx = ((lon - ZONE.west) / (ZONE.east - ZONE.west)) * (this.samples.n - 1);
    const fy = ((lat - ZONE.south) / (ZONE.north - ZONE.south)) * (this.samples.n - 1);
    const i = Math.min(this.samples.n - 2, Math.max(0, Math.floor(fy)));
    const j = Math.min(this.samples.n - 2, Math.max(0, Math.floor(fx)));
    const tx = fx - j, ty = fy - i;
    const g = this.samples.grid;
    const h = g[i][j] * (1 - tx) * (1 - ty) + g[i][j + 1] * tx * (1 - ty)
      + g[i + 1][j] * (1 - tx) * ty + g[i + 1][j + 1] * tx * ty;
    return h;
  }

  baseY() {
    if (this.samples) return this.heightAtWorld(0, 0);
    return GENEVA_ALTITUDE;
  }

  offset() {
    return -this.baseY();
  }
}
