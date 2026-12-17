// Realistic instanced trees.
//  • Deciduous (kadamba / neem): curved, tapered TubeGeometry trunk + recursive branching
//    (technique inspired by a "procedural deciduous tree" pen), leaf-card clusters at every twig tip.
//  • Pine: tiered drooping branches with needle-spray cards (inspired by an "ultra realistic pine" pen).
//  • Two levels of detail for the wood (near: full recursion, far: trunk + primaries); canopies are shared
//    so nothing pops. Vertex-shader wind on all foliage.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTex } from './util.js';
import { pbr } from './textures.js';

function leafTexture(hue = 'kadamba') {
  return canvasTex(512, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const R = (a, b) => a + Math.random() * (b - a);
    for (let i = 0; i < 170; i++) {
      const x = R(40, w - 40), y = R(40, h - 40), a = R(0, Math.PI * 2), L = R(26, 46), W = L * R(0.38, 0.5);
      const gr = Math.floor(R(70, 125)), rr = Math.floor(gr * R(0.35, 0.6)), bb = Math.floor(gr * R(0.15, 0.35));
      g.save(); g.translate(x, y); g.rotate(a);
      const grad = g.createLinearGradient(-L / 2, 0, L / 2, 0);
      grad.addColorStop(0, `rgb(${rr * 0.7 | 0},${gr * 0.7 | 0},${bb * 0.7 | 0})`); grad.addColorStop(1, `rgb(${rr + 30},${gr + 35},${bb + 10})`);
      g.fillStyle = grad; g.beginPath(); g.moveTo(-L / 2, 0); g.quadraticCurveTo(0, -W, L / 2, 0); g.quadraticCurveTo(0, W, -L / 2, 0); g.fill();
      g.strokeStyle = 'rgba(20,40,10,0.5)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-L / 2, 0); g.lineTo(L / 2, 0); g.stroke();
      g.restore();
    }
    if (hue === 'kadamba') for (let i = 0; i < 14; i++) {
      const x = R(60, w - 60), y = R(60, h - 60), r = R(9, 14);
      const gd = g.createRadialGradient(x - 3, y - 3, 1, x, y, r); gd.addColorStop(0, '#ffe07a'); gd.addColorStop(0.7, '#f0a830'); gd.addColorStop(1, 'rgba(200,120,20,0)');
      g.fillStyle = gd; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
  });
}

function needleTexture() {
  return canvasTex(512, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const R = (a, b) => a + Math.random() * (b - a);
    g.strokeStyle = '#3a2a1a'; g.lineWidth = 3; g.beginPath(); g.moveTo(10, h / 2); g.lineTo(w - 20, h / 2); g.stroke();
    for (let i = 0; i < 900; i++) {
      const t = R(0.03, 0.97), x = 10 + t * (w - 30), side = Math.random() < 0.5 ? -1 : 1, L = R(30, 95) * (1 - t * 0.45), a = R(0.35, 1.1);
      const gr = Math.floor(R(55, 110));
      g.strokeStyle = `rgba(${gr * 0.35 | 0},${gr},${gr * 0.45 | 0},${R(0.7, 1)})`; g.lineWidth = R(1, 2.2);
      g.beginPath(); g.moveTo(x, h / 2); g.lineTo(x + Math.cos(a) * L * 0.5, h / 2 + side * Math.sin(a) * L); g.stroke();
    }
  });
}

const RNG = (seed) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// tapered tube along a Catmull-Rom curve
function tube(points, r0, r1, tub, rad) {
  const curve = new THREE.CatmullRomCurve3(points);
  const g = new THREE.TubeGeometry(curve, tub, 1, rad, false);
  const p = g.attributes.position, n = rad + 1, c = V(), v = V();
  for (let i = 0; i <= tub; i++) {
    curve.getPointAt(i / tub, c); const r = r0 + (r1 - r0) * (i / tub);
    for (let j = 0; j < n; j++) { const k = i * n + j; v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c); p.setXYZ(k, v.x, v.y, v.z); }
  }
  g.computeVertexNormals();
  return g.toNonIndexed();
}

function cards(centers, centre, per, size, R, flat = false) {
  const parts = [];
  for (const p of centers) for (let i = 0; i < per; i++) {
    const s = size * (0.75 + R() * 0.5);
    const q = new THREE.PlaneGeometry(s * (flat ? 1.8 : 1), s);
    if (flat) { q.rotateX(-Math.PI / 2 + (R() - 0.5) * 0.6); q.rotateY(p.ang + (R() - 0.5) * 0.5); }
    else { q.rotateX(R() * Math.PI); q.rotateY(R() * Math.PI * 2); q.rotateZ((R() - 0.5) * 1.2); }
    const o = flat ? V() : V((R() - 0.5) * size * 0.9, (R() - 0.5) * size * 0.6, (R() - 0.5) * size * 0.9);
    q.translate(p.x + o.x, p.y + o.y, p.z + o.z);
    const nn = q.attributes.normal, pp = q.attributes.position, t = V();
    for (let k = 0; k < pp.count; k++) { t.set(pp.getX(k), pp.getY(k), pp.getZ(k)).sub(centre); t.y *= 1.4; if (flat) t.y += 2.5; t.normalize(); nn.setXYZ(k, t.x, t.y, t.z); }
    parts.push(q.toNonIndexed());
  }
  return mergeGeometries(parts);
}

function deciduous(seed, H) {
  const R = RNG(seed), near = [], far = [], tips = [];
  const trunkPts = [];
  for (let i = 0; i <= 6; i++) trunkPts.push(V((R() - 0.5) * 0.35 * (i > 0), i / 6 * H, (R() - 0.5) * 0.3 * (i > 0)));
  const trunk = tube(trunkPts, 0.42, 0.14, 10, 8); near.push(trunk); far.push(trunk);
  for (let i = 0; i < 6; i++) { // root flare
    const a = i / 6 * Math.PI * 2 + R(), d = V(Math.cos(a), 0, Math.sin(a));
    const g = tube([d.clone().multiplyScalar(0.1).setY(0.6), d.clone().multiplyScalar(0.55).setY(0.15), d.clone().multiplyScalar(1.0).setY(-0.05)], 0.16, 0.04, 3, 5);
    near.push(g); far.push(g);
  }
  const trunkAt = (y) => { const c = new THREE.CatmullRomCurve3(trunkPts); return c.getPointAt(Math.min(1, y / H)); };
  function branch(start, dir, len, r, depth, list) {
    const bend = V((R() - 0.5) * len * 0.35, len * 0.14, (R() - 0.5) * len * 0.35);
    const end = start.clone().addScaledVector(dir, len), mid = start.clone().addScaledVector(dir, len * 0.5).add(bend);
    const seg = depth >= 2 ? [6, 6] : depth === 1 ? [4, 5] : [3, 4];
    const g = tube([start, mid, end], r, r * 0.55, seg[0], seg[1]);
    list.forEach((l) => l.push(g));
    if (depth <= 0) { tips.push(end); return; }
    const n = depth === 2 ? 3 : 3;
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2;
      const cd = V(Math.cos(a) * 0.8, 0.35 + R() * 0.7, Math.sin(a) * 0.8).addScaledVector(dir, 0.45).normalize();
      branch(end.clone(), cd, len * (0.55 + R() * 0.12), r * 0.62, depth - 1, depth - 1 >= 1 ? list : [near]);
    }
  }
  const nb = 6 + Math.floor(R() * 2);
  for (let i = 0; i < nb; i++) {
    const a = i / nb * Math.PI * 2 + R() * 0.6, y = H * (0.5 + i / nb * 0.38);
    const dir = V(Math.cos(a), 0.55 + R() * 0.4, Math.sin(a)).normalize();
    branch(trunkAt(y), dir, H * (0.32 + R() * 0.12), 0.17, 2, [near, far]);
  }
  const centre = tips.reduce((a, b) => a.add(b), V()).multiplyScalar(1 / tips.length);
  return { near: mergeGeometries(near), far: mergeGeometries(far), leaves: cards(tips, centre, 5, 1.9, R), leavesFar: cards(tips.filter((_, i) => i % 3 === 0), centre, 4, 3.1, R) };
}

function pine(seed, H) {
  const R = RNG(seed), near = [], far = [], sprays = [];
  const trunk = tube([V(0, -0.2, 0), V(0.05, H * 0.5, 0), V(0, H, 0)], 0.36, 0.04, 10, 8); near.push(trunk); far.push(trunk);
  const tiers = 10;
  for (let t = 0; t < tiers; t++) {
    const k = t / (tiers - 1), y = H * (0.22 + k * 0.72), rad = 2.9 * Math.pow(1 - k, 0.85) + 0.35, nb = 7 - Math.floor(k * 3);
    for (let b = 0; b < nb; b++) {
      const ang = b / nb * Math.PI * 2 + t * 0.5 + (R() - 0.5) * 0.3, d = V(Math.cos(ang), 0, Math.sin(ang));
      const s = V(0, y, 0), m = s.clone().addScaledVector(d, rad * 0.55); m.y += 0.12;
      const e = s.clone().addScaledVector(d, rad); e.y -= 0.45 + R() * 0.3;
      near.push(tube([s, m, e], 0.07 * (1 - k * 0.7), 0.02, 3, 4));
      for (let j = 0; j < 3; j++) { const p = s.clone().lerp(e, 0.4 + j * 0.25); p.y += 0.1; p.ang = -ang; sprays.push(p); }
    }
  }
  for (let i = 0; i < 4; i++) { const p = V(0, H * (0.93 + i * 0.03), 0); p.ang = i; sprays.push(p); }
  return { near: mergeGeometries(near), far: mergeGeometries(far), leaves: cards(sprays, V(0, H * 0.55, 0), 2, 1.5, R, true), leavesFar: cards(sprays.filter((_, i) => i % 3 === 0), V(0, H * 0.55, 0), 2, 2.4, R, true) };
}

function foliageMat(map, color, time) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.78, envMapIntensity: 0.65, color });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '').replace('normal = normal * faceDirection;', ''))
      .replace('#include <opaque_fragment>', `
        // cosmo_tree_gen-inspired sunlit canopy translucency
        vec3 leafGlow = diffuseColor.rgb * vec3(0.22, 0.28, 0.08) * max(0.0, normal.y * 0.5 + 0.5);
        outgoingLight += leafGlow;
        #include <opaque_fragment>`);
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      float sw = sin(uTime * 1.3 + ip.x * .07 + position.y * .4) * .5 + sin(uTime * 2.7 + ip.z * .11 + position.x) * .25;
      float flutter = sin(uTime * 5.2 + position.x * 3.1 + position.z * 2.7 + ip.x) * 0.06;
      float hk = max(position.y - 2., 0.) * .048;
      transformed.x += sw * hk + flutter; transformed.z += sw * hk * .7 + flutter * 0.7;`);
  };
  return m;
}

let _leaf = null;
// Standalone leaf-card canopy (for hero trees like the banyan)
export function leafCanopy(rx, ry, n, size, seed = 7) {
  if (!_leaf) _leaf = new THREE.MeshStandardMaterial({ map: leafTexture('plain'), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8, envMapIntensity: 0.6, color: 0xc8dcb0 });
  const R = RNG(seed), pts = [];
  for (let i = 0; i < n; i++) { const u = R() * 2 - 1, th = R() * 6.283, rr = Math.pow(R(), 0.35), s = Math.sqrt(1 - u * u); pts.push(V(s * Math.cos(th) * rx * rr, u * 0.8 * ry * rr, s * Math.sin(th) * rx * rr)); }
  const m = new THREE.Mesh(cards(pts, V(), 1, size, R), _leaf); m.castShadow = true; m.receiveShadow = true; return m;
}

export function createTrees(scene, list, groundAt, opts = {}) {
  const bark = pbr('bark_brown_02', { repeat: [1, 4], color: 0xb8a898, normal: 1.3 });
  const pineBark = pbr('bark_brown_02', { repeat: [1, 6], color: 0x9a8070, normal: 1.5 });
  const kad = foliageMat(leafTexture('kadamba'), 0xd8e8c8, opts.time), neem = foliageMat(leafTexture('plain'), 0xc8dcb0, opts.time), ndl = foliageMat(needleTexture(), 0xb8d0a8, opts.time);
  const variants = [
    { ...deciduous(11, 7.5), bark, leaf: kad, list: [] },
    { ...deciduous(29, 8.5), bark, leaf: neem, list: [] },
    { ...deciduous(47, 6.5), bark, leaf: kad, list: [] },
    { ...pine(5, 10), bark: pineBark, leaf: ndl, list: [] },
    { ...pine(17, 12), bark: pineBark, leaf: ndl, list: [] },
  ];
  list.forEach((t, i) => variants[i % 3].list.push(t));
  (opts.pines || []).forEach((t, i) => variants[3 + (i % 2)].list.push(t));
  // Per frame: trees within NEAR get full wood + full canopy and cast shadows (all of them, so shadows
  // from behind the camera stay correct); farther trees are frustum-culled on the CPU and drawn with
  // cheap wood + a sparse canopy, without shadows.
  const NEAR = 70, dm = new THREE.Object3D(), col = new THREE.Color(), meshes = [];
  for (const v of variants) {
    const n = v.list.length; if (!n) continue;
    v.mats = v.list.map(([x, z, s]) => { dm.position.set(x, groundAt(x, z) - 0.1, z); dm.rotation.set(0, (x * 13.1 + z * 7.7) % 6.28, 0); dm.scale.setScalar(s); dm.updateMatrix(); return dm.matrix.clone(); });
    v.pos = v.list.map(([x, z]) => [x, z]);
    v.sph = v.list.map(([x, z, s]) => new THREE.Sphere(new THREE.Vector3(x, groundAt(x, z) + 5 * s, z), 8 * s));
    v.cols = v.list.map(([x, z]) => new THREE.Color().setHSL(0.24 + ((x * 0.37 + z * 0.11) % 0.06), 0.35, 0.8 + ((Math.abs(x + z) * 0.37) % 0.18)));
    v.nearM = new THREE.InstancedMesh(v.near, v.bark, n); v.farM = new THREE.InstancedMesh(v.far, v.bark, n);
    v.leafM = new THREE.InstancedMesh(v.leaves, v.leaf, n); v.leafFarM = new THREE.InstancedMesh(v.leavesFar, v.leaf, n);
    v.leafM.setColorAt(0, col); v.leafFarM.setColorAt(0, col);
    for (const m of [v.nearM, v.farM, v.leafM, v.leafFarM]) { m.count = 0; m.frustumCulled = false; scene.add(m); meshes.push(m); }
    v.nearM.castShadow = v.leafM.castShadow = true; v.nearM.receiveShadow = v.leafM.receiveShadow = true;
    v.farM.castShadow = v.leafFarM.castShadow = false; v.farM.receiveShadow = v.leafFarM.receiveShadow = false;
  }
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), lastPos = new THREE.Vector3(1e9), lastQ = new THREE.Quaternion();
  return {
    meshes, far: variants.filter((v) => v.mats).flatMap((v) => [v.farM, v.leafFarM]),
    update(dt, cam, camera) {
      if (!camera) return;
      if (camera.position.distanceToSquared(lastPos) < 0.04 && Math.abs(camera.quaternion.dot(lastQ)) > 0.99999) return;
      lastPos.copy(camera.position); lastQ.copy(camera.quaternion);
      camera.updateMatrixWorld(); pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pm);
      const cx = camera.position.x, cz = camera.position.z;
      for (const v of variants) {
        if (!v.mats) continue;
        let a = 0, b = 0;
        for (let i = 0; i < v.mats.length; i++) {
          const d = Math.hypot(v.pos[i][0] - cx, v.pos[i][1] - cz);
          if (d < NEAR) { v.nearM.setMatrixAt(a, v.mats[i]); v.leafM.setMatrixAt(a, v.mats[i]); v.leafM.setColorAt(a, v.cols[i]); a++; }
          else if (d < 420 && frustum.intersectsSphere(v.sph[i])) { v.farM.setMatrixAt(b, v.mats[i]); v.leafFarM.setMatrixAt(b, v.mats[i]); v.leafFarM.setColorAt(b, v.cols[i]); b++; }
        }
        v.nearM.count = v.leafM.count = a; v.farM.count = v.leafFarM.count = b;
        for (const m of [v.nearM, v.farM, v.leafM, v.leafFarM]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
      }
    },
  };
}
