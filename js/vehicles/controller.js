import * as THREE from 'three';
import { pointAtDistance, projectOnPath } from '../geo.js?v=7';

export class Vehicle {
  constructor(scene, spec, model, opts = {}) {
    this.scene = scene;
    this.spec = spec;
    this.model = model;
    this.isPlayer = !!opts.isPlayer;
    this.railPath = opts.railPath || null;
    this.collision = opts.collision || null;

    this.x = 0; this.z = 0;
    this.heading = 0;
    this.speed = 0;
    this.steer = 0;
    this.trailerAngle = 0;
    this.s = 0;
    this.pathIndex = 1;
    this.direction = 1;

    this.input = { throttle: 0, brake: 0, steerLeft: 0, steerRight: 0 };
    this.doors = { state: 'closed', progress: 0 };
    this.doorsOpen = false;
    this.lightsOn = false;

    scene.add(model);
    this.syncModel();
  }

  setPosition(x, z, heading) {
    this.x = x; this.z = z; this.heading = heading;
    if (this.railPath) {
      const proj = projectOnPath(this.railPath, x, z, this.pathIndex);
      this.s = proj.s;
      this.pathIndex = proj.index;
    }
    this.syncModel();
  }

  setLineDisplay(line, destination) {
    const d = this.model.userData.display;
    if (d && d.userData.updateText) d.userData.updateText(line, destination);
    const sd = this.model.userData.sideDisplay;
    if (sd && sd.userData.updateText) sd.userData.updateText(line, destination);
  }

  toggleDoors() {
    if (this.doors.state === 'closed' || this.doors.state === 'closing') {
      this.doors.state = 'opening';
    } else {
      this.doors.state = 'closing';
    }
  }

  update(dt) {
    const spec = this.spec;

    if (this.doors.state === 'opening') {
      this.doors.progress = Math.min(1, this.doors.progress + dt / 1.1);
      if (this.doors.progress >= 1) { this.doors.state = 'open'; this.doorsOpen = true; }
    } else if (this.doors.state === 'closing') {
      this.doors.progress = Math.max(0, this.doors.progress - dt / 1.1);
      if (this.doors.progress <= 0) { this.doors.state = 'closed'; this.doorsOpen = false; }
    }

    let steerInput = this.input.steerLeft - this.input.steerRight;

    if (this.railPath) {
      const accel = this.input.throttle * spec.accel - this.input.brake * spec.brake;
      this.speed = Math.max(-spec.maxReverse, Math.min(spec.maxSpeed, this.speed + accel * dt));
      this.s += this.speed * this.direction * dt;
      const len = pathLength(this.railPath);
      if (this.s >= len) { this.s = len; this.reverse(); }
      if (this.s <= 0) { this.s = 0; this.reverse(); }
      const p = pointAtDistance(this.railPath, this.direction > 0 ? this.s : this.s);
      this.x = p.x; this.z = p.z;
      this.heading = p.heading + (this.direction > 0 ? 0 : Math.PI);
      this.pathIndex = p.index;
    } else {
      const steerTarget = steerInput * spec.steerMax;
      const steerRate = 1.6 - Math.min(1.1, Math.abs(this.speed) * 0.05);
      this.steer += Math.max(-steerRate * dt, Math.min(steerRate * dt, steerTarget - this.steer));

      if (this.doorsOpen && Math.abs(this.speed) > 0.5) {
        this.input.brake = Math.max(this.input.brake, 0.35);
      }
      const accel = this.input.throttle * spec.accel
        - this.input.brake * spec.brake
        - Math.sign(this.speed) * 0.25;
      this.speed += accel * dt;
      if (Math.abs(this.speed) < 0.05 && this.input.throttle === 0) this.speed = 0;
      this.speed = Math.max(-spec.maxReverse, Math.min(spec.maxSpeed, this.speed));

      if (Math.abs(this.speed) > 0.01 && spec.steerMax > 0) {
        const turnRate = (this.speed / spec.wheelbase) * Math.tan(this.steer);
        this.heading += turnRate * dt;
        const nx = this.x + Math.sin(this.heading) * this.speed * dt;
        const nz = this.z + Math.cos(this.heading) * this.speed * dt;
        if (this.collision && this.collision.collides(nx, nz, Math.max(1.0, spec.width / 2 + 0.2))) {
          this.speed = 0;
        } else {
          this.x = nx; this.z = nz;
        }
      } else {
        this.x += Math.sin(this.heading) * this.speed * dt;
        this.z += Math.cos(this.heading) * this.speed * dt;
      }

      if (spec.articulated) {
        const target = -this.steer * Math.min(1, Math.abs(this.speed) / 4) * 1.2;
        this.trailerAngle += (target - this.trailerAngle) * Math.min(1, dt * 2.5);
      }
    }

    const lightsAuto = this.lightsOn || this.nightHint || false;
    if (this.model.userData.headlightMat) {
      this.model.userData.headlightMat.emissiveIntensity = lightsAuto ? 1.6 : 0;
    }
    if (this.model.userData.taillightMat) {
      this.model.userData.taillightMat.emissiveIntensity =
        (lightsAuto ? 0.8 : 0) + (this.input.brake > 0 ? 1.4 : 0);
    }

    this.syncModel();
  }

  reverse() {
    this.direction *= -1;
    this.speed = 0;
  }

  syncModel() {
    this.model.position.set(this.x, 0, this.z);
    this.model.rotation.y = this.heading;
    const sec = this.model.userData.sections;
    if (sec && sec.rear) {
      sec.rear.rotation.y = this.trailerAngle;
    }
    this.model.traverse((o) => {
      if (o.name === 'door') {
        const open = this.doors.progress;
        o.position.x = (o.userData.baseX || 0) + open * 0.5;
        if (o.userData.baseX === undefined) o.userData.baseX = o.position.x;
        o.position.x = o.userData.baseX + this.doors.progress * 0.45;
      }
    });
  }
}

const lengthCache = new WeakMap();
export function pathLength(path) {
  if (lengthCache.has(path)) return lengthCache.get(path);
  let len = 0;
  for (let i = 1; i < path.length; i++) {
    len += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  }
  lengthCache.set(path, len);
  return len;
}
