// Cows, peacocks, horses, chariot and the serpent Kaliya — all procedural.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat, goldMat } from './characters.js';
import { canvasTex } from './util.js';

const S = new THREE.SphereGeometry(1, 16, 12), C = new THREE.CylinderGeometry(1, 1, 1, 10), B = new THREE.BoxGeometry(1, 1, 1), K = new THREE.ConeGeometry(1, 1, 10);
function add(p, g, m, sx, sy, sz, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const o = new THREE.Mesh(g, m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; p.add(o); return o;
}

const COW_COLORS = [0xf6f1e6, 0xeadcc2, 0xf8f4ec, 0xcfa57a, 0xf1e6d4];
export function makeCow(i = 0, decorated = true) {
  const root = new THREE.Group();
  const coat = mat(COW_COLORS[i % COW_COLORS.length], { r: 0.8 });
  const dark = mat(0x3a2a22), hornM = mat(0xd8c9a8), gold = goldMat();
  add(root, S, coat, 0.55, 0.5, 1.0, 0, 1.05, 0);
  add(root, S, coat, 0.26, 0.22, 0.28, 0, 1.45, 0.55);
  add(root, S, coat, 0.25, 0.32, 0.35, 0, 1.12, 0.95);
  const head = new THREE.Group(); head.position.set(0, 1.25, 1.25); root.add(head);
  add(head, B, coat, 0.32, 0.34, 0.55, 0, 0, 0.15);
  add(head, B, mat(0xc89a8a), 0.3, 0.2, 0.14, 0, -0.08, 0.44);
  for (const sx of [-1, 1]) {
    add(head, K, hornM, 0.05, 0.36, 0.05, sx * 0.14, 0.26, 0, 0, 0, -sx * 0.5);
    add(head, S, coat, 0.12, 0.05, 0.08, sx * 0.22, 0.05, 0, 0, 0, sx * 0.3);
    add(head, S, dark, 0.03, 0.03, 0.02, sx * 0.15, 0.06, 0.38);
  }
  add(head, S, gold, 0.07, 0.07, 0.07, 0, -0.36, -0.15);
  if (decorated) {
    const cloth = mat([0xc4202e, 0x1c7a64, 0x6a2a9a, 0xe8742a][i % 4], { r: 0.7 });
    add(root, B, cloth, 1.12, 0.04, 0.9, 0, 1.52, -0.05);
    for (const sx of [-1, 1]) add(root, B, cloth, 0.03, 0.42, 0.9, sx * 0.56, 1.32, -0.05);
    add(root, B, gold, 1.14, 0.03, 0.06, 0, 1.12, 0.4);
    add(root, B, gold, 1.14, 0.03, 0.06, 0, 1.12, -0.5);
  }
  const legs = [];
  for (const [x, z] of [[0.3, 0.6], [-0.3, 0.6], [0.3, -0.6], [-0.3, -0.6]]) {
    const L = new THREE.Group(); L.position.set(x, 0.78, z); root.add(L);
    add(L, C, coat, 0.08, 0.78, 0.08, 0, -0.39, 0);
    add(L, C, dark, 0.09, 0.08, 0.09, 0, -0.76, 0);
    legs.push(L);
  }
  const tail = new THREE.Group(); tail.position.set(0, 1.25, -1.0); root.add(tail);
  add(tail, C, coat, 0.03, 0.8, 0.03, 0, -0.4, -0.05, 0.15);
  add(tail, S, dark, 0.06, 0.12, 0.06, 0, -0.82, -0.1);
  let ph = Math.random() * 6;
  return {
    root, head,
    update(dt, speed, t) {
      ph += dt * speed * 2.4;
      const a = Math.min(1, speed / 3) * 0.55, s = Math.sin(ph);
      legs[0].rotation.x = s * a; legs[3].rotation.x = s * a; legs[1].rotation.x = -s * a; legs[2].rotation.x = -s * a;
      tail.rotation.z = Math.sin(t * 2.2 + ph) * 0.3;
      head.rotation.x = speed < 0.3 ? 0.35 + Math.sin(t * 0.7) * 0.15 : Math.sin(ph * 2) * 0.05;
    },
  };
}

let fanTex;
function peacockFan() {
  if (fanTex) return fanTex;
  fanTex = canvasTex(256, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let r = 128; r > 10; r -= 3) { g.fillStyle = r % 2 ? '#1d6b4a' : '#2f8f4f'; g.beginPath(); g.arc(128, 128, r, Math.PI, 0); g.fill(); }
    for (let ring = 0; ring < 3; ring++) {
      const R = 40 + ring * 30, n = 7 + ring * 4;
      for (let i = 0; i < n; i++) {
        const a = Math.PI + (i + 0.5) / n * Math.PI, x = 128 + Math.cos(a) * R, y = 128 + Math.sin(a) * R;
        for (const [c, rr] of [['#d6b23e', 9], ['#139087', 7], ['#2148b0', 5], ['#140a36', 2.5]]) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rr, rr * 1.3, a + Math.PI / 2, 0, Math.PI * 2); g.fill(); }
      }
    }
  });
  return fanTex;
}
export function makePeacock() {
  const root = new THREE.Group();
  const blue = mat(0x1a4fc0, { r: 0.35, m: 0.2, env: 1 }), green = mat(0x1f7a52, { r: 0.4 });
  add(root, S, blue, 0.18, 0.22, 0.32, 0, 0.62, 0);
  add(root, C, blue, 0.05, 0.42, 0.05, 0, 0.92, 0.18, 0.35);
  add(root, S, blue, 0.08, 0.08, 0.1, 0, 1.13, 0.27);
  add(root, K, mat(0xe6c45a), 0.02, 0.07, 0.02, 0, 1.13, 0.38, Math.PI / 2);
  for (let i = -1; i <= 1; i++) add(root, S, blue, 0.012, 0.06, 0.012, i * 0.025, 1.24, 0.25);
  add(root, S, green, 0.14, 0.08, 0.6, 0, 0.55, -0.55, -0.15);
  for (const sx of [-1, 1]) add(root, C, mat(0x8a7a6a), 0.015, 0.45, 0.015, sx * 0.07, 0.22, 0);
  const fan = new THREE.Mesh(new THREE.CircleGeometry(1.25, 28, 0, Math.PI), mat(0xffffff, { map: peacockFan(), side: THREE.DoubleSide, r: 0.4, at: 0.1 }));
  fan.position.set(0, 0.6, -0.25); fan.rotation.x = -0.25; root.add(fan);
  let t0 = Math.random() * 10;
  return {
    root,
    update(dt, t) { const o = Math.max(0, Math.sin((t + t0) * 0.25)); fan.scale.set(0.2 + o * 0.8, 0.15 + o * 0.85, 1); fan.visible = o > 0.05; },
  };
}

export function makeHorse(color = 0xf4f0ea) {
  const root = new THREE.Group();
  const c = mat(color, { r: 0.6 }), dark = mat(0x2a2020), gold = goldMat();
  add(root, S, c, 0.38, 0.42, 0.95, 0, 1.3, 0);
  add(root, C, c, 0.17, 0.75, 0.22, 0, 1.75, 0.75, 0.6);
  const head = new THREE.Group(); head.position.set(0, 2.05, 1.05); root.add(head);
  add(head, B, c, 0.22, 0.24, 0.55, 0, 0, 0.18, 0.4);
  add(head, B, dark, 0.06, 0.25, 0.5, 0, 0.12, -0.15, 0.6);
  add(head, B, gold, 0.24, 0.04, 0.04, 0, -0.03, 0.2, 0.4);
  for (const sx of [-1, 1]) add(head, K, c, 0.04, 0.12, 0.04, sx * 0.07, 0.17, 0.02);
  for (const [x, z] of [[0.2, 0.6], [-0.2, 0.6], [0.2, -0.6], [-0.2, -0.6]]) {
    add(root, C, c, 0.07, 1.05, 0.07, x, 0.55, z);
    add(root, C, dark, 0.08, 0.08, 0.08, x, 0.04, z);
  }
  add(root, C, dark, 0.06, 0.8, 0.06, 0, 1.0, -1.0, -0.4);
  add(root, B, mat(0xc4202e), 0.82, 0.03, 0.9, 0, 1.7, -0.1);
  return { root, head };
}

export function makeChariot() {
  const root = new THREE.Group();
  const red = mat(0xb8322a, { r: 0.6 }), gold = goldMat(), wood = mat(0x6b3f22);
  add(root, B, red, 1.8, 0.7, 1.5, 0, 1.25, 0);
  add(root, B, gold, 1.9, 0.08, 1.6, 0, 1.62, 0);
  for (const sx of [-1, 1]) {
    const w = new THREE.Group(); w.position.set(sx * 1.05, 0.95, 0); root.add(w);
    add(w, new THREE.TorusGeometry(0.9, 0.07, 6, 24), gold, 1, 1, 1, 0, 0, 0, 0, Math.PI / 2);
    for (let i = 0; i < 6; i++) add(w, B, wood, 0.05, 1.7, 0.05, 0, 0, 0, i * Math.PI / 6);
  }
  for (const [x, z] of [[0.8, 0.65], [-0.8, 0.65], [0.8, -0.65], [-0.8, -0.65]]) add(root, C, gold, 0.04, 1.8, 0.04, x, 2.5, z);
  add(root, new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), red, 1.05, 0.7, 0.9, 0, 3.35, 0);
  add(root, C, wood, 0.03, 1.4, 0.03, 0, 4.4, 0);
  add(root, B, mat(0xe8742a, { side: THREE.DoubleSide }), 0.01, 0.4, 0.6, 0, 4.8, 0.3);
  add(root, C, wood, 0.06, 3.2, 0.06, 0, 1.2, 2.2, Math.PI / 2);
  for (const sx of [-1, 1]) { const h = makeHorse(sx > 0 ? 0xf6f2ec : 0xe9e0d0); h.root.position.set(sx * 0.65, 0, 3.4); root.add(h.root); }
  return root;
}

let kTex;
function kaliyaSkin() {
  if (kTex) return kTex;
  kTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#122a2a'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < w; x += 16) {
      g.fillStyle = (x * 7 + y * 3) % 5 ? '#1d3f3c' : '#2a5a4a'; g.beginPath(); g.moveTo(x + 8, y); g.lineTo(x + 16, y + 8); g.lineTo(x + 8, y + 16); g.lineTo(x, y + 8); g.fill();
    }
    for (let i = 0; i < 40; i++) { g.fillStyle = '#c8a23a'; g.beginPath(); g.arc((i * 53) % w, (i * 97) % h, 3, 0, Math.PI * 2); g.fill(); }
  });
  kTex.wrapS = kTex.wrapT = THREE.RepeatWrapping; kTex.repeat.set(3, 2);
  return kTex;
}
export function makeKaliya() {
  const root = new THREE.Group();
  const skin = mat(0xffffff, { map: kaliyaSkin(), r: 0.35, m: 0.15, env: 0.9 });
  const belly = mat(0xd8c486, { r: 0.5 });
  const coils = [];
  for (const [R, x, z] of [[7, 0, 0], [10, -3, 4], [13, 2, -2]]) {
    const t = add(root, new THREE.TorusGeometry(R, 1.4, 10, 48), skin, 1, 1, 1, x, -0.9, z, Math.PI / 2);
    coils.push(t);
  }
  const neck = [];
  for (let i = 0; i < 20; i++) neck.push(add(root, S, i % 3 === 0 ? belly : skin, 1, 1, 1));
  const hoods = [];
  const angles = [-0.9, -0.45, 0, 0.45, 0.9];
  const top = new THREE.Group(); root.add(top);
  for (let i = 0; i < 5; i++) {
    const a = angles[i];
    const h = new THREE.Group(); top.add(h);
    h.userData.base = new THREE.Vector3(Math.sin(a) * 2.8, 1.0 + Math.cos(a) * 1.3 - Math.abs(a) * 0.6, 0);
    h.userData.rz = -a * 0.6;
    add(h, S, skin, 1.25, 1.7, 0.4, 0, 0, -0.1);
    add(h, S, belly, 0.8, 1.25, 0.2, 0, -0.1, 0.18);
    const head = new THREE.Group(); head.position.set(0, 0.6, 0.5); h.add(head);
    add(head, S, skin, 0.6, 0.42, 0.95, 0, 0, 0.3);
    for (const sx of [-1, 1]) add(head, S, mat(0xff2a1a, { e: 0xff2010, ei: 3 }), 0.1, 0.08, 0.08, sx * 0.35, 0.18, 0.75);
    add(head, B, mat(0xc0102a), 0.04, 0.02, 0.6, 0, -0.2, 1.4);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.12, 8, 32), new THREE.MeshBasicMaterial({ color: 0xffd36a }));
    ring.position.set(0, 1.5, 0); ring.rotation.x = Math.PI / 2; ring.visible = false; h.add(ring);
    h.userData.ring = ring;
    hoods.push(h);
  }
  const tmp = new THREE.Vector3();
  return {
    root, hoods, coils,
    glow: -1,
    hoodTop(i, out) { hoods[i < 0 ? 2 : i].localToWorld(out.set(0, 1.6, 0)); return out; },
    update(t, k = 1, bow = 0) {
      const H = 8.5 * (1 - bow * 0.55);
      let px = 0, pz = 0;
      for (let i = 0; i < neck.length; i++) {
        const u = i / (neck.length - 1);
        px = Math.sin(t * 0.9 * k + u * 3) * u * 1.6; pz = Math.cos(t * 0.7 * k + u * 2) * u * 1.0 + bow * u * 3;
        const r = 1.9 - u * 0.6;
        neck[i].position.set(px, -2.5 + u * (H + 2.5), pz); neck[i].scale.setScalar(r);
      }
      top.position.set(px, H, pz);
      top.rotation.x = bow * 0.7;
      for (let i = 0; i < 5; i++) {
        const h = hoods[i], b = h.userData.base;
        h.position.set(b.x + Math.sin(t * (1.1 + i * 0.17) * k + i) * 0.7 * k, b.y + Math.sin(t * (1.4 + i * 0.23) * k + i * 2) * 1.1 * k, b.z + Math.cos(t * 1.2 * k + i) * 0.5);
        h.rotation.z = b.rz ?? h.userData.rz; h.rotation.z = h.userData.rz + Math.sin(t * 1.3 + i) * 0.15;
        h.userData.ring.visible = this.glow === i;
        if (this.glow === i) h.userData.ring.rotation.z = t * 3;
      }
      for (let j = 0; j < coils.length; j++) coils[j].rotation.z = t * 0.05 * (j % 2 ? 1 : -1);
      root.updateMatrixWorld(true);
      return tmp;
    },
  };
}

/* ---------- Shadow wraith (after "The Hollow Wraith" pen): robe-lathe body, featureless head,
   branching tendril crown, long skeletal arms. Fibres are merged per group for performance. ---------- */
const _wr = {};
function wraithGeos() {
  if (_wr.body) return _wr;
  let s = 99; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const fib = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 8, r, 4, false);
  const prof = [[.035, 0], [.12, .3], [.19, .8], [.27, 1.5], [.34, 2.3], [.43, 3.2], [.54, 4.1], [.65, 4.8], [.48, 5.15], [.29, 5.5], [.2, 6], [.15, 6.5], [.08, 6.8]].map(([x, y]) => new THREE.Vector2(x, y));
  _wr.body = new THREE.LatheGeometry(prof, 24); _wr.body.translate(0, 0.1, 0);
  const strands = [];
  for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, x = Math.cos(a) * .17, z = Math.sin(a) * .17; strands.push(fib([[x, 6.45, z], [x * 1.4, 6.85, z * 1.4], [x * .8, 7.25, z * .8]], .014)); }
  for (let i = 0; i < 60; i++) { const a = R() * 6.283, y = .5 + R() * 5.8, rr = .1 + y * .085, x = Math.cos(a) * rr, z = Math.sin(a) * rr * .7, L = .4 + R() * 1.2, sw = (R() - .5) * .2; strands.push(fib([[x, y, z], [x + sw, y - L * .4, z + .04], [x + sw * 1.5, y - L, z + .08]], .012 + R() * .012)); }
  for (let i = 0; i < 28; i++) { const a = R() * 6.283, x = Math.cos(a), z = Math.sin(a), re = .4 + R() * 1.7; strands.push(fib([[x * .1, .5, z * .1], [x * .35, .25, z * .35], [x * re, .04, z * re]], .015 + R() * .02)); }
  _wr.strands = mergeGeometries(strands);
  const crown = [];
  for (let i = 0; i < 26; i++) { const a = R() * 6.283, L = .7 + R() * 1.5, x = Math.cos(a), z = Math.sin(a); crown.push(fib([[x * .15, 7.4, z * .15], [x * .4, 7.8, z * .4], [x * L, 8.05 + R() * .5, z * L], [x * (L + .25), 7.8 + R() * .7, z * (L + .25)]], .02 + R() * .022)); }
  _wr.crown = mergeGeometries(crown);
  const tend = [];
  for (let i = 0; i < 34; i++) { const sg = R() < .5 ? -1 : 1, x = sg * (.35 + R() * .7), y = 4.8 + R() * 1.5, L = .7 + R() * 2.5, z = -.2 - R() * .2; tend.push(fib([[x, y, z], [x + sg * .35, y + .2, z - .2], [x + sg * .55, y - L * .5, z - .1], [x + sg * .3, y - L, z]], .012 + R() * .016)); }
  _wr.tend = mergeGeometries(tend);
  _wr.arm = [-1, 1].map((sg) => {
    const p = [fib([[0, 0, 0], [sg * .4, -.35, 0], [sg * .8, -1.1, .05], [sg * 1, -1.8, .1]], .15), fib([[sg * 1, -1.8, .1], [sg * 1.3, -2.5, .15], [sg * 1.55, -3.15, .2]], .095)];
    const e = new THREE.SphereGeometry(1, 10, 8); e.scale(.18, .23, .16); e.translate(sg * 1, -1.8, .1); p.push(e);
    for (let f = 0; f < 5; f++) { const o = (f - 2) * .09, x = sg * 1.55 + o; p.push(fib([[x, -3.05, .2], [x + sg * .08, -3.48, .25], [x + sg * .12, -3.92, .3], [x + sg * .18, -4.12, .32]], .035)); }
    for (let i = 0; i < 12; i++) { const x = sg * (.4 + R() * .9), y = -.4 - R() * 2.4, L = .3 + R(); p.push(fib([[x, y, 0], [x + sg * .08, y - L * .5, .08], [x + sg * .12, y - L, .1]], .012)); }
    return mergeGeometries(p.map((g) => (g.index ? g.toNonIndexed() : g)));
  });
  const head = [new THREE.SphereGeometry(1, 20, 14).scale(.32, .52, .3).translate(0, 7.12, 0), new THREE.SphereGeometry(1, 16, 12).scale(.24, .38, .12).translate(0, 7.08, .22), new THREE.SphereGeometry(1, 16, 12).scale(.2, .36, .22).translate(0, 6.65, 0),
    new THREE.SphereGeometry(1, 14, 10).scale(.4, .35, .35).translate(-.43, 5.65, 0), new THREE.SphereGeometry(1, 14, 10).scale(.4, .35, .35).translate(.43, 5.65, 0)];
  _wr.head = mergeGeometries(head.map((g) => g.toNonIndexed()));
  return _wr;
}
export function makeWraith(scale = 0.32, boss = false) {
  const G = wraithGeos();
  const black = new THREE.MeshStandardMaterial({ color: 0x080a0b, roughness: 0.28, metalness: 0.25, emissive: 0x000000 });
  const wet = new THREE.MeshPhysicalMaterial({ color: 0x111516, roughness: 0.12, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.04, emissive: boss ? 0x12041a : 0x08020c });
  const root = new THREE.Group(), body = new THREE.Group(); body.scale.setScalar(scale); root.add(body);
  const m = (g, mt) => { const o = new THREE.Mesh(g, mt); o.castShadow = true; return o; };
  body.add(m(G.body, black), m(G.strands, wet), m(G.head, black));
  const crown = m(G.crown, wet), tend = m(G.tend, wet); body.add(crown, tend);
  const arms = [-1, 1].map((sg, i) => { const a = new THREE.Group(); a.position.set(sg * .65, 5.65, 0); a.add(m(G.arm[i], black)); body.add(a); return a; });
  // faint violet eye-slits + aura so they read at dusk
  const eyeM = new THREE.MeshBasicMaterial({ color: boss ? 0xff3060 : 0xb060ff });
  for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), eyeM); e.scale.set(.07, .025, .02); e.position.set(sx * .1, 7.12, .33); body.add(e); }
  const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: auraTex(), color: boss ? 0x8a2050 : 0x5a2a90, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.55 }));
  aura.position.y = 4; aura.scale.set(7, 10, 1); body.add(aura);
  return {
    root, body, arms, skin: black, eyeM, height: 8.2 * scale,
    update(t, attack = 0) {
      body.position.y = Math.sin(t * .8) * .05 / scale;
      arms.forEach((a, i) => { const sg = i ? 1 : -1; a.rotation.z = sg * (.03 + .03 * Math.sin(t * .8 + i)) - sg * attack * 0.9; a.rotation.x = -attack * 1.1; });
      crown.rotation.x = .03 * Math.sin(t * .8); crown.rotation.z = .03 * Math.cos(t * .7);
      tend.rotation.x = .025 * Math.sin(t * 1.1); tend.rotation.z = .03 * Math.cos(t * .8);
    },
  };
}
let _aura = null;
function auraTex() {
  if (_aura) return _aura;
  _aura = canvasTex(128, 128, (g, w, h) => { const r = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2); r.addColorStop(0, 'rgba(255,255,255,.8)'); r.addColorStop(.5, 'rgba(255,255,255,.18)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
  return _aura;
}
