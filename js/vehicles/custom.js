import * as THREE from 'three';

const manifestCache = { loaded: false, manifest: null, models: new Map() };

export async function loadCustomModels() {
  if (manifestCache.loaded) return manifestCache;
  manifestCache.loaded = true;
  try {
    const res = await fetch('assets/models/manifest.json');
    if (!res.ok) return manifestCache;
    const manifest = await res.json();
    manifestCache.manifest = manifest;

    const entries = [
      ...(manifest.vehicles || []),
      ...(manifest.furniture || []),
      ...(manifest.stations || []),
    ];
    for (const entry of entries) {
      if (!entry.file || !entry.id) continue;
      try {
        const model = await loadModelFile('assets/models/' + entry.file);
        if (model) {
          applyTransform(model, entry);
          manifestCache.models.set(entry.id, model);
        }
      } catch (err) {
        console.warn(`Modèle personnalisé « ${entry.file} » non chargé :`, err);
      }
    }
  } catch {
    // Pas de manifest : les modèles procéduraux sont utilisés.
  }
  return manifestCache;
}

async function loadModelFile(url) {
  const ext = url.split('.').pop().toLowerCase();
  if (ext === 'glb' || ext === 'gltf') {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(url);
    const scene = gltf.scene || (gltf.scenes && gltf.scenes[0]);
    if (scene) scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return scene;
  }
  if (ext === 'obj') {
    const { OBJLoader } = await import('three/addons/loaders/OBJLoader.js');
    const loader = new OBJLoader();
    const obj = await loader.loadAsync(url);
    obj.traverse(o => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        if (!o.material || o.material.isMeshPhongMaterial === false) {
          o.material = new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: 0.6 });
        }
      }
    });
    return obj;
  }
  console.warn(`Format non pris en charge : ${ext} (${url})`);
  return null;
}

function applyTransform(model, entry) {
  if (entry.scale !== undefined) model.scale.setScalar(entry.scale);
  if (entry.yOffset !== undefined) model.position.y += entry.yOffset;
  if (entry.yaw !== undefined) model.rotation.y += (entry.yaw * Math.PI) / 180;
  model.userData.customId = entry.id;
  if (entry.category) model.userData.customCategory = entry.category;
}

export function getCustomModel(id) {
  return manifestCache.models.get(id) || null;
}

export function getCustomByCategory(category) {
  for (const model of manifestCache.models.values()) {
    if (model.userData.customCategory === category) return model;
  }
  return null;
}

export function hasCustomModels() {
  return manifestCache.models.size > 0;
}
