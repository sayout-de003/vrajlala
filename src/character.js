// Realistic character pipeline: drop a rigged, animated model at assets/krishna.glb
// (e.g. generated with Meshy / Tripo / Hunyuan3D, auto-rigged + animated in Mixamo, exported as GLB)
// and it replaces the procedural figure. Clip names are matched loosely:
//   idle, walk, run, jump, fall, fly, flute, dance, lift, talk, wave, bow, namaste ...
// Missing clips fall back to the closest available one.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const FALLBACK = { fall: 'jump', fly: 'fall', flute: 'idle', dance: 'idle', lift: 'idle', talk: 'idle', wave: 'idle', bow: 'idle', namaste: 'idle', cower: 'idle', float: 'fly', churn: 'idle', run: 'walk', walk: 'idle', jump: 'idle' };

export async function loadCharacter(url, height = 1.75) {
  try {
    const head = await fetch(url, { method: 'HEAD' });
    if (!head.ok) return null;
  } catch { return null; }
  const gltf = await new GLTFLoader().loadAsync(url);
  const model = gltf.scene;
  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; if (o.material) o.material.envMapIntensity = 0.9; } });
  const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3());
  const s = height / (size.y || 1); model.scale.setScalar(s);
  model.position.y = -box.min.y * s;
  const holder = new THREE.Group(); holder.add(model);
  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const clip of gltf.animations) {
    const n = clip.name.toLowerCase().replace(/^.*\|/, '');
    const key = ['idle', 'walk', 'run', 'jump', 'fall', 'fly', 'flute', 'dance', 'lift', 'talk', 'wave', 'bow', 'namaste'].find((k) => n.includes(k)) || n;
    if (!actions[key]) actions[key] = mixer.clipAction(clip);
  }
  const resolve = (st) => { let k = st, g = 0; while (!actions[k] && g++ < 6) k = FALLBACK[k] || 'idle'; return actions[k] || Object.values(actions)[0]; };
  let cur = null;
  return {
    root: holder, clips: Object.keys(actions),
    update(state, dt, speed = 1) {
      const a = resolve(state);
      if (a && a !== cur) { a.reset().fadeIn(0.25).play(); cur?.fadeOut(0.25); cur = a; }
      if (cur && (state === 'walk' || state === 'run')) cur.timeScale = speed; else if (cur) cur.timeScale = 1;
      mixer.update(dt);
    },
  };
}
