export const ZONE = {
  south: 46.1885,
  north: 46.2255,
  west: 6.1030,
  east: 6.1800,
};

export const ORIGIN = {
  lat: (ZONE.south + ZONE.north) / 2,
  lon: (ZONE.west + ZONE.east) / 2,
};

export const GENEVA_ALTITUDE = 375;

export const TPG = {
  violet: 0x8f1854,
  violetDark: 0x5e0f38,
  white: 0xece9ee,
  grey: 0xb8b4bc,
  windowDark: 0x1c2026,
};

export const QUALITY_PRESETS = {
  low:    { shadows: false, shadowMapSize: 1024, pixelRatioCap: 1.0 },
  medium: { shadows: true,  shadowMapSize: 1024, pixelRatioCap: 1.0 },
  high:   { shadows: true,  shadowMapSize: 2048, pixelRatioCap: Math.min((typeof devicePixelRatio !== 'undefined' ? devicePixelRatio : 1) || 1, 1.5) },
};

export const ROAD_TYPES = {
  motorway:        { width: 22, lanes: 4, speed: 90, sidewalk: false },
  motorway_link:   { width: 10, lanes: 1, speed: 60, sidewalk: false },
  trunk:           { width: 18, lanes: 3, speed: 70, sidewalk: true },
  primary:         { width: 14, lanes: 2, speed: 50, sidewalk: true },
  secondary:       { width: 12, lanes: 2, speed: 50, sidewalk: true },
  tertiary:        { width: 10, lanes: 1, speed: 50, sidewalk: true },
  unclassified:    { width: 8,  lanes: 1, speed: 30, sidewalk: true },
  residential:     { width: 8,  lanes: 1, speed: 30, sidewalk: true },
  living_street:   { width: 7,  lanes: 1, speed: 20, sidewalk: true },
  busway:          { width: 8,  lanes: 1, speed: 40, sidewalk: false },
  service:         { width: 5,  lanes: 1, speed: 20, sidewalk: false },
  pedestrian:      { width: 6,  lanes: 0, speed: 0,  sidewalk: false },
  footway:         { width: 2.4, lanes: 0, speed: 0, sidewalk: false },
  path:            { width: 2,  lanes: 0, speed: 0,  sidewalk: false },
  steps:           { width: 2,  lanes: 0, speed: 0,  sidewalk: false },
};

export const CAR_ROAD_TYPES = new Set([
  'motorway', 'motorway_link', 'trunk', 'primary', 'secondary',
  'tertiary', 'unclassified', 'residential', 'living_street', 'busway', 'service',
]);

export const DEFAULT_SETTINGS = {
  quality: 'high',
  shadows: true,
  drawDistance: 700,
  trafficCount: 45,
  pedCount: 40,
  weather: 'clear',
  timeOfDay: 9.5,
  timeScale: 60,
  sound: true,
};

export const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
