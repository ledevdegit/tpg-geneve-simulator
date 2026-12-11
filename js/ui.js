import { VEHICLE_SPECS } from './vehicles/specs.js?v=7';
import { ZONE } from './config.js?v=7';
import { latLonToWorld } from './geo.js?v=7';

const $ = (id) => document.getElementById(id);

const SCREENS = ['loading', 'menu', 'garage', 'lines', 'map', 'settings', 'help', 'pause'];

export class UI {
  constructor(game) {
    this.game = game;
    this.selectedVehicle = 'bus';
    this.selectedLineKey = null;
    this.direction = 1;
    this.bindButtons();
    this.bindSettings();
    this.loadSettings();
  }

  showScreen(name) {
    for (const s of SCREENS) {
      $(`screen-${s}`).classList.toggle('visible', s === name);
    }
  }

  hideScreens() {
    this.showScreen('__none__');
  }

  bindButtons() {
    $('btn-play').onclick = () => { this.game.audio.blip(660, 0.08); this.showScreen('lines'); this.renderLines(); };
    $('btn-garage').onclick = () => { this.game.audio.blip(660, 0.08); this.showScreen('garage'); this.renderGarage(); };
    $('btn-lines').onclick = () => { this.game.audio.blip(660, 0.08); this.showScreen('lines'); this.renderLines(); };
    $('btn-map').onclick = () => { this.game.audio.blip(660, 0.08); this.showScreen('map'); this.drawMap(); };
    $('btn-settings').onclick = () => { this.showScreen('settings'); };
    $('btn-help').onclick = () => { this.showScreen('help'); };
    $('btn-resume').onclick = () => this.game.resume();
    $('btn-pause-map').onclick = () => { this.showScreen('map'); this.drawMap(); };
    $('btn-pause-settings').onclick = () => this.showScreen('settings');
    $('btn-quit').onclick = () => this.game.quitToMenu();
    $('btn-pause').onclick = () => this.game.pause();
    $('btn-schedule').onclick = () => this.toggleSchedule();
    $('settings-apply').onclick = () => this.applySettings();

    document.querySelectorAll('.close-btn').forEach(btn => {
      btn.onclick = () => {
        const target = btn.dataset.close;
        if (target === 'map' && this.game.state === 'paused') this.showScreen('pause');
        else if (target === 'settings' && this.game.state === 'paused') this.showScreen('pause');
        else if (this.game.state === 'paused') this.showScreen('pause');
        else this.showScreen('menu');
      };
    });
  }

  bindSettings() {
    const s = this.game.settings;
    $('set-quality').value = s.quality;
    $('set-shadows').checked = s.shadows;
    $('set-draw').value = String(s.drawDistance);
    $('set-traffic').value = String(s.trafficCount);
    $('set-peds').value = String(s.pedCount);
    $('set-weather').value = s.weather;
    $('set-timescale').value = String(s.timeScale);
    $('set-sound').checked = s.sound;
    const h = Math.floor(s.timeOfDay), m = Math.round((s.timeOfDay - h) * 60);
    $('set-time').value = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  applySettings() {
    const s = this.game.settings;
    s.quality = $('set-quality').value;
    s.shadows = $('set-shadows').checked;
    s.drawDistance = parseInt($('set-draw').value, 10);
    s.trafficCount = parseInt($('set-traffic').value, 10);
    s.pedCount = parseInt($('set-peds').value, 10);
    s.weather = $('set-weather').value;
    s.timeScale = parseInt($('set-timescale').value, 10);
    s.sound = $('set-sound').checked;
    const [h, m] = $('set-time').value.split(':').map(Number);
    if (Number.isFinite(h)) s.timeOfDay = h + (m || 0) / 60;
    this.saveSettings();
    this.game.applySettings();
    this.flash('Réglages appliqués');
    if (this.game.state === 'paused') this.showScreen('pause');
    else this.showScreen('menu');
  }

  saveSettings() {
    try { localStorage.setItem('tpg-settings', JSON.stringify(this.game.settings)); } catch { /* */ }
  }

  loadSettings() {
    try {
      const raw = localStorage.getItem('tpg-settings');
      if (raw) Object.assign(this.game.settings, JSON.parse(raw));
    } catch { /* */ }
  }

  setLoading(status, detail = '', pct = null) {
    $('loading-status').textContent = status;
    $('loading-detail').textContent = detail;
    if (pct !== null) $('loading-bar').style.width = `${Math.round(pct * 100)}%`;
    window.__bootLastActivity = Date.now();
  }

  renderGarage() {
    const list = $('garage-list');
    list.innerHTML = '';
    const tramAvailable = this.game.lines.linesFor('tram').length > 0;
    for (const spec of Object.values(VEHICLE_SPECS)) {
      const available = spec.id !== 'tram' || tramAvailable;
      const card = document.createElement('div');
      card.className = 'vcard' + (this.selectedVehicle === spec.id ? ' selected' : '');
      if (!available) card.style.opacity = '0.45';
      card.innerHTML = `
        <div class="vswatch ${spec.id === 'tram' ? 'tram' : spec.id === 'trolleybus' ? 'trolley' : spec.id === 'minibus' ? 'mini' : ''}">
          ${spec.id === 'tram' ? '<span class="vbadge">TRAM</span>' : ''}
        </div>
        <h3>${spec.label}</h3>
        <div class="vtype">${spec.motorisation}</div>
        <div class="vspec">
          Longueur : ${spec.length} m<br>
          Vitesse max : ${Math.round(spec.maxSpeed * 3.6)} km/h<br>
          Capacité : ${spec.capacity} voyageurs
          ${!available ? '<br><em>Aucune ligne de tram dans la zone</em>' : ''}
        </div>`;
      card.onclick = () => {
        if (!available) return;
        this.selectedVehicle = spec.id;
        this.renderGarage();
        $('garage-detail').textContent = `${spec.label} sélectionné — cliquez « Conduire » puis choisissez une ligne.`;
        this.game.audio.blip(720, 0.08);
      };
      list.appendChild(card);
    }
    $('garage-detail').textContent = 'Choisissez le véhicule à conduire.';
  }

  renderLines() {
    const list = $('lines-list');
    list.innerHTML = '';
    const lines = this.game.lines.lines.slice().sort((a, b) => {
      const order = { tram: 0, trolley: 1, bus: 2 };
      return order[a.vehicle] - order[b.vehicle] || String(a.ref).localeCompare(String(b.ref), 'fr', { numeric: true });
    });

    for (const line of lines) {
      const d = this.game.lines.describeLine(line);
      const key = `${line.vehicle}:${line.ref}:${line.id}`;
      const card = document.createElement('div');
      card.className = 'vcard' + (this.selectedLineKey === key ? ' selected' : '');
      card.innerHTML = `
        <h3>Ligne ${line.ref}</h3>
        <div class="vtype">${line.vehicle === 'tram' ? 'Tramway' : line.vehicle === 'trolley' ? 'Trolleybus' : 'Bus'}${line.operator && !/TPG/i.test(line.operator) ? ' · ' + line.operator : ''}</div>
        <div class="vspec">
          ${d.origin} → ${d.terminus}<br>
          ${d.stopCount} arrêts · ${d.lengthKm} km dans la zone<br>
          Fréquence : ~${line.frequency} min
        </div>`;
      card.onclick = () => {
        this.selectedLineKey = key;
        this.renderLines();
        this.game.audio.blip(720, 0.08);
      };
      list.appendChild(card);
    }

    const freeCard = document.createElement('div');
    freeCard.className = 'vcard' + (this.selectedLineKey === 'free' ? ' selected' : '');
    freeCard.innerHTML = `
      <h3>Conduite libre</h3>
      <div class="vtype">Hors ligne</div>
      <div class="vspec">Circulez librement dans Genève<br>sans service régulier.</div>`;
    freeCard.onclick = () => {
      this.selectedLineKey = 'free';
      this.renderLines();
    };
    list.appendChild(freeCard);

    $('lines-foot').innerHTML = '';
    const startBtn = document.createElement('button');
    startBtn.className = 'menu-btn primary small';
    startBtn.textContent = 'Prendre le service';
    startBtn.onclick = () => this.game.startService();
    const dirBtn = document.createElement('button');
    dirBtn.className = 'menu-btn small';
    dirBtn.textContent = 'Inverser la direction';
    dirBtn.onclick = () => {
      this.direction *= -1;
      this.flash(`Direction : ${this.direction > 0 ? 'aller' : 'retour'}`);
    };
    $('lines-foot').append(dirBtn, startBtn);
  }

  resolveSelectedLine() {
    if (!this.selectedLineKey || this.selectedLineKey === 'free') return null;
    const [vehicle, ref, id] = this.selectedLineKey.split(':');
    const line = this.game.lines.lines.find(l => l.vehicle === vehicle && String(l.ref) === ref && String(l.id) === id);
    return line || null;
  }

  toggleSchedule() {
    const el = $('hud-schedule');
    if (el.classList.contains('hidden')) {
      this.renderSchedule();
      el.classList.remove('hidden');
    } else {
      el.classList.add('hidden');
    }
  }

  renderSchedule() {
    const game = this.game;
    const line = game.activeLine;
    const table = $('sched-table');
    if (!line) {
      $('sched-title').textContent = 'Hors ligne — pas de service';
      table.innerHTML = '';
      return;
    }
    $('sched-title').textContent = `Ligne ${line.ref} — passages à ${line.stops[0] ? line.stops[0].name : 'départ'} (simulés)`;
    const now = game.sky.timeOfDay;
    const times = line.timetable(5.5, 24.5, line.frequency)
      .filter(h => h >= now)
      .slice(0, 8);
    table.innerHTML = times.map(h => {
      const hh = Math.floor(h), mm = Math.round((h - hh) * 60);
      return `<tr><td>vers ${line.stops[line.stops.length - 1] ? line.stops[line.stops.length - 1].name : 'terminus'}</td><td>${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}</td></tr>`;
    }).join('') || '<tr><td>Service terminé</td><td>—</td></tr>';
  }

  drawMap() {
    const canvas = $('map-canvas');
    const ctx = canvas.getContext('2d');
    const game = this.game;
    const W = canvas.width, H = canvas.height;
    const osm = game.osm;

    const [minX, minZ] = latLonToWorld(ZONE.south, ZONE.west);
    const [maxX, maxZ] = latLonToWorld(ZONE.north, ZONE.east);
    const tx = (x) => ((x - minX) / (maxX - minX)) * W;
    const tz = (z) => H - ((z - minZ) / (maxZ - minZ)) * H;
    const scale = W / (maxX - minX);

    ctx.fillStyle = '#d9d5c9';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#b8d0a0';
    for (const poly of osm.greens) {
      ctx.beginPath();
      poly.forEach((p, i) => i ? ctx.lineTo(tx(p[0]), tz(p[1])) : ctx.moveTo(tx(p[0]), tz(p[1])));
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = '#7fb2d8';
    ctx.beginPath();
    for (const poly of osm.waterPolys) {
      ctx.beginPath();
      poly.forEach((p, i) => i ? ctx.lineTo(tx(p[0]), tz(p[1])) : ctx.moveTo(tx(p[0]), tz(p[1])));
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = '#7fb2d8';
    ctx.lineCap = 'round';
    for (const river of osm.riverLines) {
      ctx.lineWidth = Math.max(1.5, river.width * scale);
      ctx.beginPath();
      river.points.forEach((p, i) => i ? ctx.lineTo(tx(p[0]), tz(p[1])) : ctx.moveTo(tx(p[0]), tz(p[1])));
      ctx.stroke();
    }

    const roadWidths = { motorway: 5, trunk: 4.5, primary: 4, secondary: 3.5, tertiary: 3, residential: 2, unclassified: 2, living_street: 1.6, service: 1, busway: 2.5 };
    for (const road of osm.roads) {
      ctx.strokeStyle = road.kind === 'pedestrian' || road.kind === 'footway' ? '#c9c4b8' : '#6e6e6e';
      ctx.lineWidth = roadWidths[road.kind] || 1.5;
      ctx.beginPath();
      road.points.forEach((p, i) => i ? ctx.lineTo(tx(p[0]), tz(p[1])) : ctx.moveTo(tx(p[0]), tz(p[1])));
      ctx.stroke();
    }

    ctx.strokeStyle = '#8a5a30';
    ctx.lineWidth = 1.5;
    for (const rail of osm.rails) {
      ctx.beginPath();
      rail.points.forEach((p, i) => i ? ctx.lineTo(tx(p[0]), tz(p[1])) : ctx.moveTo(tx(p[0]), tz(p[1])));
      ctx.stroke();
    }

    const line = this.resolveSelectedLine() || game.activeLine;
    if (line) {
      ctx.strokeStyle = '#8f1854';
      ctx.lineWidth = 3.5;
      ctx.setLineDash([]);
      ctx.beginPath();
      line.path.forEach((p, i) => i ? ctx.lineTo(tx(p[0]), tz(p[1])) : ctx.moveTo(tx(p[0]), tz(p[1])));
      ctx.stroke();
      ctx.fillStyle = '#8f1854';
      for (const stop of line.stops) {
        ctx.beginPath();
        ctx.arc(tx(stop.x), tz(stop.z), 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.fillStyle = '#5e3d8f';
    for (const stop of osm.busStops) {
      ctx.beginPath();
      ctx.arc(tx(stop.x), tz(stop.z), 2, 0, Math.PI * 2);
      ctx.fill();
    }

    const player = game.player;
    if (player) {
      const px = tx(player.x), pz = tz(player.z);
      ctx.save();
      ctx.translate(px, pz);
      ctx.rotate(-player.heading + Math.PI);
      ctx.fillStyle = '#d80000';
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(6, 7);
      ctx.lineTo(-6, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  updateHUD() {
    const game = this.game;
    const p = game.player;
    if (!p) return;
    $('hud-speed').textContent = Math.round(Math.abs(p.speed) * 3.6);
    const doorsEl = $('hud-doors');
    if (p.doors.state === 'open') { doorsEl.textContent = 'PORTES OUVERTES'; doorsEl.className = 'doors-open'; }
    else if (p.doors.state === 'closed') { doorsEl.textContent = 'PORTES FERMÉES'; doorsEl.className = 'doors-closed'; }
    else { doorsEl.textContent = p.doors.state === 'opening' ? 'OUVERTURE…' : 'FERMETURE…'; doorsEl.className = 'doors-closing'; }

    const h = Math.floor(game.sky.timeOfDay);
    const m = Math.floor((game.sky.timeOfDay - h) * 60);
    $('hud-clock').textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    const weatherLabels = { clear: '☀ Dégagé', cloudy: '☁ Nuageux', rain: '🌧 Pluie', fog: '🌫 Brouillard' };
    $('hud-weather').textContent = weatherLabels[game.sky.weather] || '';

    if (game.activeLine) {
      const next = game.activeLine.nextStopAfter(p.s);
      $('hud-next-stop').textContent = `Prochain arrêt : ${next ? next.name : 'terminus'}`;
    } else {
      $('hud-next-stop').textContent = 'Conduite libre';
    }
    $('hud-passengers').textContent = `Passagers : ${game.passengers.onboard} / ${p.spec.capacity}`;
  }

  flash(msg, duration = 4000) {
    const el = $('hud-message');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(this._flashTimer);
    this._flashTimer = setTimeout(() => el.classList.remove('show'), duration);
  }

  setHUDVisible(on) {
    $('hud').classList.toggle('hidden', !on);
  }

  setLineDisplay(ref, destination) {
    $('hud-line-number').textContent = ref || '—';
    $('hud-destination').textContent = destination || 'Hors service';
  }
}
