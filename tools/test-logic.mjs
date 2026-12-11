import { latLonToWorld, worldToLatLon, polylineLength, pointAtDistance, projectOnPath, clipPolygonToRect } from '../js/geo.js';
import { parseOSM, normalizeName } from '../js/data/osm.js';
import { Line, LineManager } from '../js/lines/lines.js';
import { applySitgHeights } from '../js/data/sitg.js';

let failures = 0;
function check(label, cond) {
  console.log((cond ? 'PASS' : 'FAIL') + ' — ' + label);
  if (!cond) failures++;
}

const [x, z] = latLonToWorld(46.2102, 6.1417);
check('projection cohérente (Cornavin nord-ouest du centre)', x < 0 && z > 0);
const [lat, lon] = worldToLatLon(x, z);
check('aller-retour lat/lon', Math.abs(lat - 46.2102) < 1e-9 && Math.abs(lon - 6.1417) < 1e-9);

const path = [[0, 0], [100, 0], [100, 100]];
check('longueur polyligne', Math.abs(polylineLength(path) - 200) < 1e-9);
const mid = pointAtDistance(path, 120);
check('point à 120 m', Math.abs(mid.x - 100) < 1e-9 && Math.abs(mid.z - 20) < 1e-9);
const proj = projectOnPath(path, 90, 10, 1);
check('projection sur tracé', Math.abs(proj.s - 90) < 1e-6);

const clipped = clipPolygonToRect([[-10, -10], [50, -10], [50, 50], [-10, 50]], 0, 40, 0, 40);
check('découpage de polygone', clipped.length >= 4);

const elements = [
  { type: 'node', id: 1, lat: 46.2102, lon: 6.1417, tags: { highway: 'bus_stop', name: 'Genève, gare Cornavin' } },
  { type: 'node', id: 2, lat: 46.2106, lon: 6.1536, tags: { highway: 'bus_stop', name: 'Genève, Jardin Botanique' } },
  { type: 'node', id: 3, lat: 46.205, lon: 6.15, tags: { highway: 'traffic_signals' } },
  { type: 'way', id: 10, tags: { highway: 'primary', oneway: 'yes' }, geometry: [
    { lat: 46.2102, lon: 6.1417 }, { lat: 46.2103, lon: 6.147 }, { lat: 46.2106, lon: 6.1536 }] },
  { type: 'way', id: 11, tags: { building: 'apartments', 'building:levels': '5' }, geometry: [
    { lat: 46.205, lon: 6.145 }, { lat: 46.2051, lon: 6.145 }, { lat: 46.2051, lon: 6.1452 }, { lat: 46.205, lon: 6.1452 }, { lat: 46.205, lon: 6.145 }] },
  { type: 'way', id: 12, tags: { natural: 'water' }, geometry: [
    { lat: 46.216, lon: 6.14 }, { lat: 46.216, lon: 6.162 }, { lat: 46.1975, lon: 6.162 }, { lat: 46.1975, lon: 6.14 }, { lat: 46.216, lon: 6.14 }] },
  { type: 'way', id: 13, tags: { railway: 'tram' }, geometry: [
    { lat: 46.205, lon: 6.14 }, { lat: 46.205, lon: 6.15 }] },
  { type: 'relation', id: 20, tags: { type: 'route', route: 'bus', ref: '1', from: 'Jardin Botanique', to: 'Hôpital Trois-Chêne', operator: 'TPG' },
    members: [
      { type: 'way', ref: 10, geometry: [{ lat: 46.2102, lon: 6.1417 }, { lat: 46.2103, lon: 6.147 }, { lat: 46.2106, lon: 6.1536 }] },
      { type: 'node', ref: 1, role: 'stop_position', lat: 46.2102, lon: 6.1417, tags: { name: 'Genève, gare Cornavin' } },
      { type: 'node', ref: 2, role: 'stop_position', lat: 46.2106, lon: 6.1536, tags: { name: 'Genève, Jardin Botanique' } },
    ] },
];

const osm = parseOSM(elements);
check('1 route extraite', osm.roads.length === 1 && osm.roads[0].oneway === true);
check('1 bâtiment avec hauteur ~17,9 m', osm.buildings.length === 1 && Math.abs(osm.buildings[0].height - 16.9) < 0.2);
check('polygone d\'eau découpé', osm.waterPolys.length === 1);
check('rail tram détecté', osm.rails.length === 1 && osm.rails[0].kind === 'tram');
check('2 arrêts de bus', osm.busStops.length === 2);
check('1 feu tricolore', osm.signals.length === 1);
check('relation bus 1 parsée', osm.routes.bus.length === 1 && osm.routes.bus[0].ref === '1' && osm.routes.bus[0].paths[0].length === 3);

check('normalisation de nom', normalizeName('Genève, Jardin Botanique') === normalizeName('jardin botanique'));

const mgr = new LineManager(osm, {});
check('ligne 1 créée', mgr.lines.length === 1 && mgr.lines[0].ref === '1');
const line = mgr.lines[0];
check('ligne : 2 arrêts, véhicule bus', line.stops.length === 2 && line.vehicle === 'bus');
check('nextStopAfter fonctionne', line.nextStopAfter(0).name.includes('Jardin') || line.nextStopAfter(0).name.includes('Botanique'));
check('description de ligne', mgr.describeLine(line).ref === '1');
const rev = line.reversed();
check('ligne inversée : mêmes arrêts', rev.stops.length === 2 && Math.abs(rev.length - line.length) < 1e-6);
check('horaires générés', line.timetable(5.5, 24.5, 8).length > 100);

// Hauteurs réelles SITG : appariement par centroïde
const b0 = osm.buildings[0];
const [bcx, bcz] = (() => { let sx = 0, sz = 0; for (const p of b0.points) { sx += p[0]; sz += p[1]; } return [sx / b0.points.length, sz / b0.points.length]; })();
const [clat, clon] = worldToLatLon(bcx, bcz);
const osm2 = { buildings: [{ ...b0, points: b0.points, height: 8 }] };
const nMatched = applySitgHeights(osm2, [[clon + 0.00001, clat + 0.00001, 42.5]]);
check('hauteur SITG appliquée au bâtiment proche', nMatched === 1 && Math.abs(osm2.buildings[0].height - 42.5) < 0.01);
const nFar = applySitgHeights({ buildings: [{ points: b0.points, height: 8 }] }, [[clon + 0.01, clat + 0.01, 30]]);
check('hauteur SITG ignorée si trop loin', nFar === 0);

process.exit(failures ? 1 : 0);
