import * as THREE from 'three';
import { TPG } from '../config.js?v=7';

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFacadeTextures() {
  const map = canvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = '#c9c4bd';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#b5b0a8';
    for (let i = 0; i < 30; i++) ctx.fillRect(Math.random() * 128, Math.random() * 128, 8, 4);
    ctx.fillStyle = '#2b3138';
    ctx.fillRect(26, 22, 76, 74);
    ctx.fillStyle = '#3d4a55';
    ctx.fillRect(30, 26, 68, 30);
    ctx.strokeStyle = '#8f8b84';
    ctx.lineWidth = 4;
    ctx.strokeRect(26, 22, 76, 74);
    ctx.fillStyle = '#d8d3cc';
    ctx.fillRect(0, 0, 128, 10);
    ctx.fillRect(0, 104, 128, 24);
  });
  const emissive = canvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 128, 128);
    const lit = Math.random() < 0.6;
    if (lit) {
      ctx.fillStyle = Math.random() < 0.5 ? '#ffd98a' : '#cfe4ff';
      ctx.globalAlpha = 0.75 + Math.random() * 0.25;
      ctx.fillRect(30, 26, 68, 30);
      ctx.globalAlpha = 1;
    }
    if (Math.random() < 0.35) {
      ctx.fillStyle = '#e8c46a';
      ctx.globalAlpha = 0.5;
      ctx.fillRect(30, 64, 68, 26);
      ctx.globalAlpha = 1;
    }
  });
  map.repeat.set(1 / 3, 1 / 3);
  emissive.repeat.set(1 / 3, 1 / 3);
  return { map, emissive };
}

export function createNoiseNormalMap() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(128, 128);
  for (let i = 0; i < 128 * 128; i++) {
    const nx = Math.random() * 2 - 1, ny = Math.random() * 2 - 1;
    img.data[i * 4] = 128 + nx * 40;
    img.data[i * 4 + 1] = 128 + ny * 40;
    img.data[i * 4 + 2] = 255;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createTextTexture(text, opts = {}) {
  const {
    bg = '#8f1854', fg = '#ffffff', font = 'bold 90px "Segoe UI", sans-serif',
    pad = 30, w = 512, h = 160, bgRadius = 0,
  } = opts;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  if (bgRadius > 0) {
    ctx.fillStyle = 'rgba(0,0,0,0)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = bg;
    roundRect(ctx, pad / 2, pad / 2, w - pad, h - pad, bgRadius);
    ctx.fill();
  } else {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.fillStyle = fg;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 4, w - pad * 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createMaterials() {
  const facade = createFacadeTextures();
  const asphalt = new THREE.MeshStandardMaterial({
    color: 0x3c3d40, roughness: 0.92, metalness: 0.02,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const sidewalk = new THREE.MeshStandardMaterial({
    color: 0x8e8d8a, roughness: 0.95,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const marking = new THREE.MeshBasicMaterial({
    color: 0xd8d5cf,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  });
  const buildingFacade = new THREE.MeshStandardMaterial({
    map: facade.map, emissiveMap: facade.emissive,
    emissive: 0xffffff, emissiveIntensity: 0,
    vertexColors: true, roughness: 0.85, metalness: 0.03,
  });
  const roof = new THREE.MeshStandardMaterial({ color: 0x6b6258, roughness: 0.9, vertexColors: true });
  const water = new THREE.MeshPhysicalMaterial({
    color: 0x1e5c86, roughness: 0.16, metalness: 0.05,
    transparent: true, opacity: 0.94,
  });
  const green = new THREE.MeshStandardMaterial({ color: 0x597f3f, roughness: 1 });
  const treeTrunk = new THREE.MeshStandardMaterial({ color: 0x5d4327, roughness: 1 });
  const treeLeaves = new THREE.MeshStandardMaterial({ color: 0x3f6d2e, roughness: 1 });
  const ballast = new THREE.MeshStandardMaterial({ color: 0x6f6a60, roughness: 1 });
  const rail = new THREE.MeshStandardMaterial({ color: 0x8b8d94, roughness: 0.4, metalness: 0.8 });
  const wire = new THREE.LineBasicMaterial({ color: 0x2a2a2e });
  const pole = new THREE.MeshStandardMaterial({ color: 0x4a4d52, roughness: 0.6, metalness: 0.5 });
  const shelter = new THREE.MeshStandardMaterial({ color: 0x3c4048, roughness: 0.5, metalness: 0.4 });
  const shelterGlass = new THREE.MeshStandardMaterial({
    color: 0xaac4cc, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.45,
  });
  const tpgViolet = new THREE.MeshStandardMaterial({ color: TPG.violet, roughness: 0.5 });
  return {
    asphalt, sidewalk, marking, buildingFacade, roof, water, green,
    treeTrunk, treeLeaves, ballast, rail, wire, pole, shelter, shelterGlass, tpgViolet,
  };
}
