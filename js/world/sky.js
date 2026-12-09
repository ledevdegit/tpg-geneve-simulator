import * as THREE from 'three';

const DAY_SKY_TOP = new THREE.Color(0x3d7edb);
const DAY_SKY_BOTTOM = new THREE.Color(0xbfd6e8);
const NIGHT_SKY_TOP = new THREE.Color(0x05070f);
const NIGHT_SKY_BOTTOM = new THREE.Color(0x101528);
const DUSK_SKY_TOP = new THREE.Color(0x2a3a6e);
const DUSK_SKY_BOTTOM = new THREE.Color(0xe8955e);

const WEATHER = {
  clear:  { fogDensity: 0.0004, sun: 1.0,  cloud: 0.0,  rain: 0, fogColorDay: 0xbfd6e8, fogColorNight: 0x0a0e18 },
  cloudy: { fogDensity: 0.0009, sun: 0.55, cloud: 0.6,  rain: 0, fogColorDay: 0x9aa5ae, fogColorNight: 0x0c1016 },
  rain:   { fogDensity: 0.0016, sun: 0.32, cloud: 0.9,  rain: 1, fogColorDay: 0x7e8890, fogColorNight: 0x090c12 },
  fog:    { fogDensity: 0.006,  sun: 0.25, cloud: 0.4,  rain: 0, fogColorDay: 0xaeb6bb, fogColorNight: 0x0e1219 },
};

export class SkySystem {
  constructor(scene, renderer) {
    this.scene = scene;
    this.timeOfDay = 9.5;
    this.timeScale = 60;
    this.weather = 'clear';
    this.nightFactor = 0;

    this.hemi = new THREE.HemisphereLight(0xbfd6e8, 0x59544a, 0.6);
    scene.add(this.hemi);
    this.ambient = new THREE.AmbientLight(0xffffff, 0.25);
    scene.add(this.ambient);
    this.sun = new THREE.DirectionalLight(0xffffff, 1.4);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 10;
    this.sun.shadow.camera.far = 400;
    this.sun.shadow.camera.left = -110;
    this.sun.shadow.camera.right = 110;
    this.sun.shadow.camera.top = 110;
    this.sun.shadow.camera.bottom = -110;
    this.sun.shadow.bias = -0.0006;
    scene.add(this.sun);
    scene.add(this.sun.target);

    const skyGeo = new THREE.SphereGeometry(2000, 24, 16);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x3d7edb) },
        bottomColor: { value: new THREE.Color(0xbfd6e8) },
        sunDir: { value: new THREE.Vector3(0, 1, 0) },
        sunGlow: { value: 0.25 },
        cloudiness: { value: 0 },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        uniform vec3 sunDir;
        uniform float sunGlow;
        uniform float cloudiness;
        varying vec3 vDir;
        float hash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        void main() {
          float h = max(vDir.y, 0.0);
          vec3 col = mix(bottomColor, topColor, pow(h, 0.55));
          float sunDot = max(dot(vDir, sunDir), 0.0);
          col += vec3(1.0, 0.85, 0.6) * pow(sunDot, 40.0) * sunGlow;
          col += vec3(1.0, 0.9, 0.75) * pow(sunDot, 350.0) * 2.0 * (1.0 - cloudiness);
          float cloud = hash(floor(vDir * 24.0)) * 0.5 + hash(floor(vDir * 60.0)) * 0.5;
          col = mix(col, mix(col, vec3(0.75, 0.77, 0.8), 0.55), cloudiness * smoothstep(0.05, 0.4, h) * step(0.55, cloud + 0.25));
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    this.skyDome.frustumCulled = false;
    scene.add(this.skyDome);

    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 0.9);
      starPos[i * 3] = 1800 * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = 1800 * Math.cos(phi);
      starPos[i * 3 + 2] = 1800 * Math.sin(phi) * Math.sin(theta);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
      color: 0xcfd8ff, size: 3.5, sizeAttenuation: false, transparent: true, opacity: 0,
    }));
    this.stars.frustumCulled = false;
    scene.add(this.stars);

    this.rain = this.makeRain(2600);
    scene.add(this.rain);

    scene.fog = new THREE.FogExp2(0xbfd6e8, 0.0004);
    this.applyWeather();
  }

  makeRain(count) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 140;
      pos[i * 3 + 1] = Math.random() * 50;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 140;
      vel[i] = 22 + Math.random() * 12;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('vel', new THREE.BufferAttribute(vel, 1));
    const mat = new THREE.PointsMaterial({
      color: 0xaec4d4, size: 0.09, transparent: true, opacity: 0.5, sizeAttenuation: true,
    });
    const points = new THREE.Points(geo, mat);
    points.visible = false;
    points.frustumCulled = false;
    return points;
  }

  setWeather(w) {
    if (!WEATHER[w]) return;
    this.weather = w;
    this.applyWeather();
  }

  applyWeather() {
    const cfg = WEATHER[this.weather];
    this.rain.visible = cfg.rain > 0;
    this.hemi.intensity = 0.6 * cfg.sun + 0.12;
    this.currentWeatherCfg = cfg;
  }

  update(dt, cameraPos) {
    this.timeOfDay = (this.timeOfDay + (dt * this.timeScale) / 3600) % 24;

    const h = this.timeOfDay;
    const sunAngle = ((h - 6) / 12) * Math.PI;
    const elev = Math.sin(sunAngle);
    const azim = Math.cos(sunAngle);
    const sunDir = new THREE.Vector3(azim * 0.8, Math.max(elev, -0.4), azim * 0.35 + 0.25).normalize();
    const day = Math.max(0, Math.min(1, (elev + 0.08) * 4));
    const dusk = Math.max(0, 1 - Math.abs(elev) * 5) * day;

    this.nightFactor = 1 - day;
    const cfg = this.currentWeatherCfg || WEATHER.clear;

    this.sun.position.set(cameraPos.x + sunDir.x * 220, sunDir.y * 220 + 30, cameraPos.z + sunDir.z * 220);
    this.sun.target.position.set(cameraPos.x, 0, cameraPos.z);
    this.sun.target.updateMatrixWorld();
    this.sun.intensity = (0.25 + 1.25 * day) * cfg.sun;
    this.sun.color.setHSL(0.1, 0.35 * (1 - day) + 0.05, 0.5 + day * 0.28);
    this.ambient.intensity = 0.12 + 0.2 * day + 0.1 * (1 - day);

    const top = NIGHT_SKY_TOP.clone().lerp(DAY_SKY_TOP, day).lerp(DUSK_SKY_TOP, dusk * 0.6);
    const bottom = NIGHT_SKY_BOTTOM.clone().lerp(DAY_SKY_BOTTOM, day).lerp(DUSK_SKY_BOTTOM, dusk * 0.7);
    top.multiplyScalar(1 - cfg.cloud * 0.35);
    bottom.multiplyScalar(1 - cfg.cloud * 0.3);
    this.skyMat.uniforms.topColor.value.copy(top);
    this.skyMat.uniforms.bottomColor.value.copy(bottom);
    this.skyMat.uniforms.sunDir.value.copy(sunDir);
    this.skyMat.uniforms.cloudiness.value = cfg.cloud;
    this.skyMat.uniforms.sunGlow.value = 0.25 * day * (1 - cfg.cloud * 0.7);
    this.skyDome.position.set(cameraPos.x, 0, cameraPos.z);

    this.stars.material.opacity = Math.max(0, this.nightFactor - 0.35) * (1 - cfg.cloud) * 1.4;
    this.stars.position.set(cameraPos.x, 0, cameraPos.z);

    const fogColor = new THREE.Color(cfg.fogColorNight).lerp(new THREE.Color(cfg.fogColorDay), day);
    this.scene.fog.color.copy(fogColor);
    this.scene.fog.density = cfg.fogDensity;

    if (this.rain.visible) {
      const pos = this.rain.geometry.attributes.position;
      const vel = this.rain.geometry.attributes.vel;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - vel.getX(i) * dt;
        if (y < 0) {
          y = 45 + Math.random() * 8;
          pos.setX(i, (Math.random() - 0.5) * 140);
          pos.setZ(i, (Math.random() - 0.5) * 140);
        }
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
      this.rain.position.set(cameraPos.x, 0, cameraPos.z);
    }

    return { nightFactor: this.nightFactor, day, timeOfDay: this.timeOfDay };
  }

  setTimeOfDay(h) {
    this.timeOfDay = h;
  }
}
