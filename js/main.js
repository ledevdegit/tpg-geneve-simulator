import * as THREE from 'three';
import { ZONE, QUALITY_PRESETS, DEFAULT_SETTINGS } from './config.js?v=7';
import { fetchOSM, parseOSM } from './data/osm.js?v=7';
import { updateBuildingHeights } from './data/sitg.js?v=7';
import { TerrainSampler } from './data/swisstopo.js?v=7';
import { createMaterials } from './world/materials.js?v=7';
import { buildTerrain, zoneSizeMeters } from './world/terrain.js?v=7';
import { buildRoads } from './world/roads.js?v=7';
import { buildBuildings } from './world/buildings.js?v=7';
import { buildWater, updateWater } from './world/water.js?v=7';
import { buildRails, buildCatenary } from './world/rail.js?v=7';
import { buildStopFurniture, buildStreetLamps, buildCrosswalks, TrafficSignalVisuals } from './world/furniture.js?v=7';
import { SkySystem } from './world/sky.js?v=7';
import { LaneGraph, TrafficManager, attachSignalsToGraph } from './traffic/traffic.js?v=7';
import { PedestrianManager } from './traffic/pedestrians.js?v=7';
import { LineManager, spawnTransformForLine } from './lines/lines.js?v=7';
import { PassengerManager } from './lines/passengers.js?v=7';
import { VEHICLE_SPECS } from './vehicles/specs.js?v=7';
import { buildVehicleModel } from './vehicles/models.js?v=7';
import { Vehicle } from './vehicles/controller.js?v=7';
import { loadCustomModels, getCustomByCategory, getCustomModel } from './vehicles/custom.js?v=7';
import { CameraManager } from './cameras.js?v=7';
import { InputManager } from './input.js?v=7';
import { AudioManager } from './audio.js?v=7';
import { UI } from './ui.js?v=7';
import { dist2D, projectOnPath } from './geo.js?v=7';

const frame = () => new Promise(r => requestAnimationFrame(r));

class Game {
  constructor() {
    this.state = 'loading';
    this.settings = { ...DEFAULT_SETTINGS };
    this.osm = null;
    this.player = null;
    this.aiBuses = [];
    this.activeLine = null;
    this.lineDirection = 1;
    this.currentStop = null;
    this.stopServed = false;
    this.boardTimer = 0;
    this.collisionGrid = null;
    this.nightHint = 0;
  }

  async boot() {
    this.ui = new UI(this);
    this.audio = new AudioManager();
    this.audio.setEnabled(this.settings.sound);

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('game-canvas'), antialias: true });
    } catch (err) {
      this.ui.setLoading('WebGL indisponible', 'Votre navigateur ne prend pas en charge WebGL, requis pour ce jeu.', 1);
      return;
    }
    this.renderer = renderer;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.4, 3000);
    this.camera.position.set(0, 60, 120);

    this.input = new InputManager();
    this.cams = new CameraManager(this.camera, renderer.domElement);
    this.sky = new SkySystem(this.scene, renderer);
    this.sky.setTimeOfDay(this.settings.timeOfDay);
    this.sky.setWeather(this.settings.weather);
    this.materials = createMaterials();

    this.bindKeys();

    try {
      await this.loadWorld();
    } catch (err) {
      console.error(err);
      this.ui.setLoading('Échec du chargement', String(err.message || err), 1);
      return;
    }

    await loadCustomModels();
    this.applySettings();
    this.ui.showScreen('menu');
    this.state = 'menu';
    window.__gameBooted = true;

    this.clock = new THREE.Clock();
    this.loop();
  }

  async loadWorld() {
    const ui = this.ui;
    ui.setLoading('Connexion aux serveurs de données…', 'OpenStreetMap · Swisstopo', 0.02);
    await frame();

    const sampler = new TerrainSampler();
    const elements = await fetchOSM((s, d) => ui.setLoading(s, d || '', 0.1));
    ui.setLoading('Analyse des données géographiques…', 'Extraction des routes, bâtiments, cours d\'eau', 0.35);
    await frame();
    this.osm = parseOSM(elements);
    await sampler.init((s) => ui.setLoading(s, '', 0.4));

    ui.setLoading('Hauteurs réelles des bâtiments (SITG)…', 'Open data République et canton de Genève', 0.43);
    await frame();
    await updateBuildingHeights(this.osm, (s, d, p) => ui.setLoading(s, d, 0.43 + (p || 0) * 0.02));

    const size = zoneSizeMeters();
    ui.setLoading('Modélisation du terrain et des parcs…', '', 0.45);
    await frame();
    buildTerrain(this.scene, this.osm, sampler, this.materials, size);

    ui.setLoading('Construction du réseau routier…', `${this.osm.roads.length} routes`, 0.52);
    await frame();
    buildRoads(this.scene, this.osm, this.materials);

    ui.setLoading('Élévation des bâtiments…', `${this.osm.buildings.length} bâtiments`, 0.58);
    await frame();
    await new Promise(r => setTimeout(r, 30));
    const built = buildBuildings(this.scene, this.osm, this.materials, (done, total) => {
      ui.setLoading('Élévation des bâtiments…', `${done} / ${total}`, 0.58 + 0.17 * (done / total));
    });
    this.collisionGrid = built.collision;

    ui.setLoading('Mise en eau du Léman, du Rhône et de l\'Arve…', '', 0.78);
    await frame();
    this.waterGroup = buildWater(this.scene, this.osm, this.materials);

    ui.setLoading('Pose des rails et lignes aériennes…', '', 0.82);
    await frame();
    buildRails(this.scene, this.osm, this.materials);
    const tramWays = this.osm.rails.filter(r => r.kind === 'tram').map(r => r.points);
    if (tramWays.length) {
      buildCatenary(this.scene, tramWays, this.materials, {
        height: 5.8, poles: true, poleEvery: 32, wireOffsets: [0],
      });
    }
    const trolleyPaths = [];
    for (const r of this.osm.routes.trolley) trolleyPaths.push(...r.paths.slice(0, 2));
    if (trolleyPaths.length) {
      buildCatenary(this.scene, trolleyPaths, this.materials, {
        height: 5.6, poles: true, poleEvery: 34, wireOffsets: [-0.7, 0.7],
      });
    }

    ui.setLoading('Analyse du réseau de circulation…', '', 0.87);
    await frame();
    this.graph = new LaneGraph(this.osm);
    attachSignalsToGraph(this.graph, this.osm.signals);
    buildCrosswalks(this.scene, this.graph, this.materials);
    this.traffic = new TrafficManager(this.scene, this.osm, this.graph, this.osm.signals);
    this.traffic.setCount(this.settings.trafficCount);
    this.pedestrians = new PedestrianManager(this.scene, this.osm);
    this.pedestrians.setCount(this.settings.pedCount);
    this.signalVisuals = new TrafficSignalVisuals(this.scene, this.osm.signals, this.materials);

    ui.setLoading('Arrêts, abris et mobilier TPG…', `${this.osm.busStops.length} arrêts de bus`, 0.92);
    await frame();
    const customShelter = getCustomByCategory('stop-shelter');
    buildStopFurniture(this.scene, this.osm.busStops, this.materials, customShelter);
    const lampGroup = buildStreetLamps(this.scene, this.osm, this.materials);
    this.lampHeadMat = lampGroup.userData.headMat || null;

    ui.setLoading('Chargement des lignes TPG…', '', 0.96);
    await frame();
    this.lines = new LineManager(this.osm, this.graph);
    this.passengers = new PassengerManager(this.scene);

    ui.setLoading('Genève est prête !', `${this.lines.lines.length} lignes disponibles`, 1);
    await frame();
  }

  bindKeys() {
    this.input.onPressKey('KeyE', () => {
      if (this.state === 'driving' && this.player) {
        this.player.toggleDoors();
        this.audio.doorHiss();
      }
    });
    this.input.onPressKey('KeyF', () => {
      if (this.state === 'driving') this.cams.cycle();
    });
    this.input.onPressKey('KeyC', () => {
      if (this.state === 'driving') this.cams.toggleCab();
    });
    this.input.onPressKey('KeyH', () => {
      if (this.state === 'driving') this.audio.horn();
    });
    this.input.onPressKey('KeyT', () => {
      if (this.state === 'driving') this.ui.toggleSchedule();
    });
    this.input.onPressKey('KeyM', () => {
      if (this.state === 'driving') { this.pause(); this.ui.showScreen('map'); this.ui.drawMap(); }
    });
    this.input.onPressKey('Escape', () => {
      if (this.state === 'driving') this.pause();
      else if (this.state === 'paused') this.resume();
    });
  }

  applySettings() {
    const s = this.settings;
    const preset = QUALITY_PRESETS[s.quality] || QUALITY_PRESETS.high;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap));
    this.renderer.setSize(innerWidth, innerHeight);
    this.camera.far = Math.max(1500, s.drawDistance * 2.2);
    this.camera.updateProjectionMatrix();
    if (this.sky.sun) {
      this.sky.sun.castShadow = s.shadows && preset.shadows;
      this.sky.sun.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
      if (this.sky.sun.shadow.map) {
        this.sky.sun.shadow.map.dispose();
        this.sky.sun.shadow.map = null;
      }
    }
    this.sky.timeScale = s.timeScale;
    this.sky.setTimeOfDay(s.timeOfDay);
    this.sky.setWeather(s.weather);
    this.audio.setEnabled(s.sound);
    if (this.traffic) this.traffic.setCount(s.trafficCount);
    if (this.pedestrians) this.pedestrians.setCount(s.pedCount);
  }

  startService() {
    try {
      const line = this.ui.resolveSelectedLine();
      const wantsTram = this.ui.selectedVehicle === 'tram';
      let specId = this.ui.selectedVehicle;
      let activeLine = line;

      if (line && line.vehicle === 'tram') specId = 'tram';
      if (wantsTram && (!line || line.vehicle !== 'tram')) {
        activeLine = this.lines.linesFor('tram')[0] || null;
        specId = 'tram';
        if (!activeLine) {
          this.ui.flash('Aucune ligne de tram dans la zone — choisissez un autre véhicule.', 5000);
          return;
        }
      }
      if (line && ['bus', 'trolley'].includes(line.vehicle) && specId === 'tram') {
        specId = 'bus';
      }

      this.spawnPlayer(specId, activeLine);
      this.ui.hideScreens();
      this.ui.setHUDVisible(true);
      this.state = 'driving';
      this.cams.setMode('chase');
      this.audio.startEngine();
    } catch (err) {
      console.error('Impossible de lancer la conduite :', err);
      this.ui.showScreen('menu');
      if (window.__showFatalError) {
        window.__showFatalError('Impossible de lancer la conduite : ' + (err && err.message ? err.message : err) + '<br><small>Recopiez ce message pour le signaler.</small>');
      }
    }
  }

  spawnPlayer(specId, line) {
    this.removePlayer();
    const spec = VEHICLE_SPECS[specId] || VEHICLE_SPECS.bus;
    const custom = getCustomByCategory(`vehicle-${specId}`) || getCustomModel(specId);

    let model;
    if (custom) {
      model = custom.clone();
      model.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
    } else {
      model = buildVehicleModel(spec, line ? line.ref : '', line ? (line.stops[line.stops.length - 1]?.name || line.to) : 'Hors service');
    }

    const isRail = !!spec.rail;
    const railPath = (isRail && line) ? line.path : null;
    this.player = new Vehicle(this.scene, spec, model, {
      isPlayer: true, railPath, collision: this.collisionGrid,
    });

    if (line) {
      this.activeLine = this.lineDirection > 0 ? line : line.reversed();
      const t = spawnTransformForLine(this.activeLine, true);
      this.player.setPosition(t.x, t.z, t.heading);
      if (isRail) {
        this.player.direction = 1;
        this.player.s = 0.5;
      }
      const dest = this.activeLine.stops[this.activeLine.stops.length - 1];
      this.ui.setLineDisplay(this.activeLine.ref, dest ? dest.name : this.activeLine.to);
      this.passengers.setLine(this.activeLine);
      this.spawnAIBus(this.activeLine);
    } else {
      this.activeLine = null;
      const node = this.graph.nearestNode(0, 0, 100000);
      this.player.setPosition(node ? node.x : 0, node ? node.z : 0, 0);
      this.ui.setLineDisplay('', 'Hors service');
      this.passengers.setLine(null);
    }
    this.traffic.setPlayer(this.player);
    this.cams.target = this.player;
  }

  spawnAIBus(line) {
    for (const ab of this.aiBuses) {
      this.scene.remove(ab.model);
    }
    this.aiBuses = [];
    if (!line || line.vehicle === 'tram') return;
    const spec = line.vehicle === 'trolley' ? VEHICLE_SPECS.trolleybus : VEHICLE_SPECS.bus_articule;
    const model = buildVehicleModel(spec, line.ref, line.stops[line.stops.length - 1]?.name || '');
    const v = new Vehicle(this.scene, spec, model, { railPath: line.path });
    v.s = Math.min(line.length * 0.4, line.length - 30);
    v.doorsOpen = false;
    v.stopIdx = 0;
    v.waitTimer = 0;
    this.aiBuses.push(v);
  }

  removePlayer() {
    if (this.player) {
      this.scene.remove(this.player.model);
      this.player = null;
    }
  }

  pause() {
    if (this.state !== 'driving') return;
    this.state = 'paused';
    this.ui.showScreen('pause');
    this.audio.updateEngine(0, false);
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'driving';
    this.ui.hideScreens();
  }

  quitToMenu() {
    this.state = 'menu';
    this.removePlayer();
    for (const ab of this.aiBuses) this.scene.remove(ab.model);
    this.aiBuses = [];
    this.activeLine = null;
    this.passengers.setLine(null);
    this.ui.setHUDVisible(false);
    this.ui.showScreen('menu');
    this.audio.stopEngine();
    this.camera.position.set(0, 60, 120);
    this.camera.lookAt(0, 0, 0);
  }

  updateService(dt) {
    const p = this.player;
    const line = this.activeLine;
    if (!p || !line) return;

    const proj = projectOnPath(line.path, p.x, p.z, p.pathIndex || 1);
    p.s = proj.s;
    p.pathIndex = proj.index;

    const next = line.nextStopAfter(p.s);
    if (next) {
      const d = dist2D(p.x, p.z, next.x, next.z);
      if (d < 16) {
        if (!this.stopServed && p.speed < 0.3) {
          this.stopServed = true;
          this.currentStop = next;
          this.alightedThisStop = false;
          this.ui.flash(`Arrêt : ${next.name} — ${this.passengers.waitingAt(next)} voyageur(s) attendent`, 3000);
        }
        if (this.stopServed && p.doorsOpen && p.speed < 0.2) {
          if (!this.alightedThisStop && this.passengers.onboard > 0) {
            this.alightedThisStop = true;
            const alight = Math.min(this.passengers.onboard, 1 + Math.floor(Math.random() * Math.max(1, this.passengers.onboard * 0.6)));
            this.passengers.notifyStopServed(next, alight);
          }
          this.boardTimer -= dt;
          if (this.boardTimer <= 0) {
            this.boardTimer = 0.55;
            const right = { x: -Math.cos(p.heading), z: Math.sin(p.heading) };
            const doorPos = {
              x: p.x + right.x * (p.spec.width / 2 + 1.2),
              z: p.z + right.z * (p.spec.width / 2 + 1.2),
            };
            if (this.passengers.waitingAt(next) > 0) {
              this.passengers.requestBoarding(next);
              this.audio.chime();
            }
          }
        }
      } else if (d > 30 && this.stopServed && this.currentStop === next) {
        this.stopServed = false;
        this.currentStop = null;
      }
    }

    if (p.s > line.length - 25 && !this.terminusShown) {
      this.terminusShown = true;
      this.ui.flash('TERMINUS — Fin du parcours. Utilisez le menu pour changer de ligne.', 6000);
    }
    if (p.s < line.length - 100) this.terminusShown = false;

    for (const ab of this.aiBuses) {
      this.updateAIBus(ab, line, dt);
    }
  }

  updateAIBus(ab, line, dt) {
    const nextStop = line.stops[ab.stopIdx];
    let targetSpeed = 10;
    if (nextStop) {
      const distToStop = nextStop.s - ab.s;
      if (distToStop > 0 && distToStop < 40) {
        targetSpeed = Math.max(0, distToStop * 0.35);
      }
      if (Math.abs(distToStop) < 3.5 && ab.waitTimer <= 0) {
        ab.waitTimer = 7;
        ab.toggleDoors();
      }
      if (distToStop < -6) ab.stopIdx = Math.min(line.stops.length, ab.stopIdx + 1);
    }
    if (ab.waitTimer > 0) {
      ab.waitTimer -= dt;
      targetSpeed = 0;
      if (ab.waitTimer <= 0 && ab.doorsOpen) ab.toggleDoors();
      if (ab.waitTimer <= -0.5) {
        ab.waitTimer = 0;
        ab.stopIdx = Math.min(line.stops.length, ab.stopIdx + 1);
      }
    }
    ab.input.throttle = ab.speed < targetSpeed ? Math.min(1, (targetSpeed - ab.speed) * 0.5) : 0;
    ab.input.brake = ab.speed > targetSpeed + 0.5 ? Math.min(1, (ab.speed - targetSpeed) * 0.4) : 0;
    ab.nightHint = this.nightHint > 0.5;
    ab.update(dt);
  }

  loop() {
    requestAnimationFrame(() => this.loop());
    try {
      const dt = Math.min(0.05, this.clock.getDelta());
      const time = this.clock.elapsedTime;

    const driving = this.state === 'driving' && this.player;

    if (driving) {
      const p = this.player;
      p.input.throttle = this.input.actions.throttle ? 1 : 0;
      p.input.brake = this.input.actions.brake ? 1 : 0;
      p.input.steerLeft = this.input.actions.steerLeft ? 1 : 0;
      p.input.steerRight = this.input.actions.steerRight ? 1 : 0;
      p.nightHint = this.nightHint > 0.5;
      p.lightsOn = p.lightsOn || this.nightHint > 0.6;
      p.update(dt);
      // limite de la zone jouable : on ne sort pas de la carte
      const half = zoneSizeMeters() / 2 - 12;
      if (Math.abs(p.x) > half || Math.abs(p.z) > half) {
        p.x = Math.max(-half, Math.min(half, p.x));
        p.z = Math.max(-half, Math.min(half, p.z));
        p.speed = 0;
        if (this.state === 'driving') this.ui.flash('Limite de la zone simulée', 2000);
      }
      this.updateService(dt);
      this.traffic.update(dt);
      this.traffic.setNight(this.nightHint);
      this.pedestrians.update(dt, time);
      this.updatePassengers(dt);
      this.cams.update(dt);
      this.audio.updateEngine(Math.abs(p.speed) / p.spec.maxSpeed, true);
      this.ui.updateHUD();
    } else if (this.state === 'menu') {
      this.traffic.update(dt);
      this.pedestrians.update(dt, time);
      const a = time * 0.05;
      this.camera.position.set(Math.sin(a) * 350, 150, Math.cos(a) * 350);
      this.camera.lookAt(0, 0, 0);
    }

    const skyState = this.sky.update(this.state === 'paused' ? 0 : dt, this.camera.position);
    this.nightHint = skyState.nightFactor;
    this.materials.buildingFacade.emissiveIntensity = skyState.nightFactor * 0.9;
    if (this.lampHeadMat) this.lampHeadMat.emissiveIntensity = skyState.nightFactor * 1.6;
    updateWater(this.waterGroup, time);

    for (const node of this.graph.junctionsOfSignal) {
      const st = this.traffic.lightState(node.signal, node.signalOffset, 'ns');
      this.signalVisuals.setState(node.signal, st);
    }

    this.renderer.render(this.scene, this.camera);
    } catch (err) {
      console.error('Erreur dans la boucle de jeu :', err);
      if (window.__showFatalError && !window.__loopErrorShown) {
        window.__loopErrorShown = true;
        window.__showFatalError('Erreur pendant le jeu : ' + (err && err.message ? err.message : err) + '<br><small>Recopiez ce message pour le signaler.</small>');
      }
    }
  }

  updatePassengers(dt) {
    const p = this.player;
    const right = { x: -Math.cos(p.heading), z: Math.sin(p.heading) };
    this.passengers.update(
      dt, p.x, p.z, p.doorsOpen, p.speed, p.spec.capacity,
      { x: p.x + right.x * (p.spec.width / 2 + 1.2), z: p.z + right.z * (p.spec.width / 2 + 1.2) }
    );
  }
}

const game = new Game();
window.game = game;
game.boot();

window.addEventListener('resize', () => {
  if (!game.renderer) return;
  game.camera.aspect = innerWidth / innerHeight;
  game.camera.updateProjectionMatrix();
  game.renderer.setSize(innerWidth, innerHeight);
});
