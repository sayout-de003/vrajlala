// PBR texture sets (CC0, Poly Haven) — loaded once, shared, with progress.
import * as THREE from 'three';

const loader = new THREE.TextureLoader();
const cache = {};
let maxAniso = 8;
export function setAniso(n) { maxAniso = n; }

function load(url, srgb) {
  if (cache[url]) return cache[url];
  const p = new Promise((res) => {
    loader.load(url, (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      res(t);
    }, undefined, () => { console.warn('texture failed', url); res(null); });
  });
  cache[url] = p; return p;
}

export const SETS = ['leafy_grass', 'dirt_floor', 'rock_face', 'coast_sand_01', 'clay_plaster', 'thatch_roof_angled', 'red_sandstone_wall', 'red_sandstone_pavement', 'white_sandstone_bricks', 'bark_brown_02', 'rough_wood'];
export const TEX = {};

export async function loadAll(onStep = () => {}) {
  let n = 0; const total = SETS.length * 3 + 1;
  const step = (p) => p.then((t) => { n++; onStep(n / total); return t; });
  await Promise.all(SETS.map(async (s) => {
    const [map, normal, arm] = await Promise.all([
      step(load(`assets/tex/${s}_diff.jpg`, true)), step(load(`assets/tex/${s}_nor.jpg`)), step(load(`assets/tex/${s}_arm.jpg`)),
    ]);
    TEX[s] = { map, normal, arm };
  }));
  TEX.water = await step(load('assets/tex/waternormals.jpg'));
  return TEX;
}

// A MeshStandardMaterial from a set; textures are cloned so each material can have its own repeat.
export function pbr(set, o = {}) {
  const T = TEX[set] || {};
  const rep = o.repeat ?? [1, 1];
  const c = (t) => { if (!t) return null; const k = t.clone(); k.repeat.set(rep[0], rep[1]); k.needsUpdate = true; return k; };
  const m = new THREE.MeshStandardMaterial({
    color: o.color ?? 0xffffff, map: c(T.map), normalMap: c(T.normal), roughnessMap: c(T.arm), aoMap: o.ao === false ? null : c(T.arm),
    roughness: o.roughness ?? 1, metalness: 0, envMapIntensity: o.env ?? 0.8, side: o.side ?? THREE.FrontSide,
  });
  m.normalScale.set(o.normal ?? 1, o.normal ?? 1);
  return m;
}

// Scale a BoxGeometry's UVs so textures tile at a constant world size.
export function boxGeo(w, h, d, tile = 3) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0] / tile, uv.getY(k) * dims[f][1] / tile); }
  return g;
}
