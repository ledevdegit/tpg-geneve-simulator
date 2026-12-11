import * as THREE from 'three';

export const CAM_CAB = 'cab';
export const CAM_CHASE = 'chase';
export const CAM_EXTERIOR = 'exterior';
export const CAM_FREE = 'free';

export class CameraManager {
  constructor(camera, domElement) {
    this.camera = camera;
    this.mode = CAM_CHASE;
    this.previousMode = CAM_EXTERIOR;
    this.target = null;
    this.orbitYaw = 0.6;
    this.orbitPitch = 0.35;
    this.orbitDist = 18;
    this.freePos = new THREE.Vector3(0, 80, 120);
    this.lookTarget = new THREE.Vector3();
    this.inCab = false;

    this.dragging = false;
    this.lastX = 0;
    this.lastY = 0;
    domElement.addEventListener('mousedown', (e) => {
      this.dragging = true;
      this.lastX = e.clientX; this.lastY = e.clientY;
    });
    window.addEventListener('mouseup', () => { this.dragging = false; });
    window.addEventListener('mousemove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX, dy = e.clientY - this.lastY;
      this.lastX = e.clientX; this.lastY = e.clientY;
      if (this.mode === CAM_FREE) {
        this.freeYaw = (this.freeYaw ?? 0) - dx * 0.004;
        this.freePitch = Math.max(-1.4, Math.min(1.4, (this.freePitch ?? -0.5) - dy * 0.004));
      } else if (this.mode === CAM_EXTERIOR || this.mode === CAM_CHASE) {
        this.orbitYaw -= dx * 0.005;
        this.orbitPitch = Math.max(0.05, Math.min(1.3, this.orbitPitch + dy * 0.004));
      } else if (this.mode === CAM_CAB) {
        if (this.target) {
          this.target.heading -= dx * 0.002;
        }
      }
    });
    domElement.addEventListener('wheel', (e) => {
      if (this.mode === CAM_EXTERIOR || this.mode === CAM_CHASE) {
        this.orbitDist = Math.max(6, Math.min(120, this.orbitDist + e.deltaY * 0.03));
      } else if (this.mode === CAM_FREE) {
        const dir = new THREE.Vector3(
          Math.sin(this.freeYaw ?? 0) * Math.cos(this.freePitch ?? 0),
          Math.sin(this.freePitch ?? 0),
          Math.cos(this.freeYaw ?? 0) * Math.cos(this.freePitch ?? 0)
        );
        this.freePos.addScaledVector(dir, -e.deltaY * 0.06);
      }
    }, { passive: true });
  }

  cycle() {
    const order = [CAM_CAB, CAM_CHASE, CAM_EXTERIOR, CAM_FREE];
    const idx = order.indexOf(this.mode);
    this.setMode(order[(idx + 1) % order.length]);
  }

  setMode(mode) {
    if (mode === this.mode) return;
    if (mode === CAM_CAB) this.inCab = true;
    else this.inCab = false;
    this.previousMode = this.mode;
    this.mode = mode;
    if (mode === CAM_FREE) {
      if (this.target) {
        this.freePos.set(this.target.x + 60, 90, this.target.z + 80);
      }
      this.freeYaw = -2.4;
      this.freePitch = -0.5;
    }
  }

  toggleCab() {
    this.setMode(this.mode === CAM_CAB ? this.previousMode : CAM_CAB);
  }

  update(dt) {
    const t = this.target;
    if (!t) return;

    if (this.mode === CAM_CAB) {
      const cam = t.model.userData.driverCam || new THREE.Vector3(0, 2, 2);
      const local = cam.clone();
      t.model.updateMatrixWorld();
      const world = local.applyMatrix4(t.model.matrixWorld);
      this.camera.position.lerp(world, Math.min(1, dt * 12));
      const look = new THREE.Vector3(
        Math.sin(t.heading) * 30 + t.x, 2.2, Math.cos(t.heading) * 30 + t.z
      );
      this.camera.lookAt(look);
    } else if (this.mode === CAM_CHASE) {
      // suivi amorti : la caméra "rattrape" le véhicule, la visée glisse en douceur
      if (!this._look) this._look = new THREE.Vector3(t.x, 1.8, t.z);
      const back = 10 + t.spec.length * 0.45 + (this.orbitDist - 18) * 0.4;
      const speed = Math.abs(t.speed || 0);
      const desired = new THREE.Vector3(
        t.x - Math.sin(t.heading) * (back + speed * 0.35),
        4.5 + t.spec.height * 0.6 + speed * 0.04,
        t.z - Math.cos(t.heading) * (back + speed * 0.35)
      );
      this.camera.position.lerp(desired, Math.min(1, dt * 3.2));
      this._look.lerp(new THREE.Vector3(t.x, 1.8, t.z), Math.min(1, dt * 5));
      this.camera.lookAt(this._look);
    } else if (this.mode === CAM_EXTERIOR) {
      const cx = t.x + Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
      const cz = t.z + Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
      const cy = 1 + Math.sin(this.orbitPitch) * this.orbitDist;
      this.camera.position.lerp(new THREE.Vector3(cx, cy, cz), Math.min(1, dt * 8));
      this.camera.lookAt(t.x, 1.5, t.z);
    } else if (this.mode === CAM_FREE) {
      this.camera.position.lerp(this.freePos, Math.min(1, dt * 6));
      const dir = new THREE.Vector3(
        Math.sin(this.freeYaw ?? 0) * Math.cos(this.freePitch ?? 0),
        Math.sin(this.freePitch ?? 0),
        Math.cos(this.freeYaw ?? 0) * Math.cos(this.freePitch ?? 0)
      );
      this.camera.lookAt(this.camera.position.clone().add(dir));
    }
  }
}
