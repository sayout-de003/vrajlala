// Procedural rigged humanoids + a blended pose animator.
import * as THREE from 'three';
import { canvasTex, damp } from './util.js';

const G = {
  sph: new THREE.SphereGeometry(1, 32, 24),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 24),
  taper: new THREE.CylinderGeometry(1.15, 0.85, 1, 28, 4),
  limb: new THREE.CylinderGeometry(1, 0.8, 1, 20, 3),
  skirt: new THREE.CylinderGeometry(0.8, 1.25, 1, 32, 2, true),
  lehenga: new THREE.CylinderGeometry(0.75, 1.9, 1, 22, 1, true),
  cone: new THREE.ConeGeometry(1, 1, 14),
  torus: new THREE.TorusGeometry(1, 0.12, 10, 36),
  hairCap: new THREE.SphereGeometry(1, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
  box: new THREE.BoxGeometry(1, 1, 1),
  plane: new THREE.PlaneGeometry(1, 1),
};

// skin / silk use physical shading (sheen = soft cloth & skin highlights)
export function skinMat(color) {
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.52, metalness: 0, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color(0x8fb0ff), clearcoat: 0.08, clearcoatRoughness: 0.6, envMapIntensity: 0.7 });
}
export function silkMat(color, o = {}) {
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.45, metalness: 0, sheen: 1, sheenRoughness: 0.35, sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.5), envMapIntensity: 0.8, side: o.side ?? THREE.FrontSide, transparent: !!o.t, opacity: o.op ?? 1 });
}
export function mat(color, o = {}) {
  return new THREE.MeshStandardMaterial({
    color, roughness: o.r ?? 0.72, metalness: o.m ?? 0, emissive: o.e ?? 0, emissiveIntensity: o.ei ?? 1,
    envMapIntensity: o.env ?? 0.55, transparent: !!o.t, opacity: o.op ?? 1, side: o.side ?? THREE.FrontSide,
    map: o.map ?? null, alphaTest: o.at ?? 0,
  });
}
export const goldMat = () => mat(0xe8b04a, { m: 0.85, r: 0.3, e: 0x3a2200, ei: 0.4, env: 1 });

function add(p, g, m, sx, sy, sz, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const o = new THREE.Mesh(g, m);
  o.scale.set(sx, sy, sz); o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
  o.castShadow = true; p.add(o); return o;
}

let _feather;
export function featherTex() {
  if (_feather) return _feather;
  _feather = canvasTex(64, 192, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = '#d9c27a'; g.lineWidth = 2; g.beginPath(); g.moveTo(32, h); g.lineTo(32, 20); g.stroke();
    for (let i = 0; i < 60; i++) {
      const y = 30 + i * 2.4, s = Math.sin((i / 60) * Math.PI) * 26;
      g.strokeStyle = i % 2 ? 'rgba(80,160,70,0.9)' : 'rgba(190,170,60,0.9)';
      g.beginPath(); g.moveTo(32, y); g.lineTo(32 - s, y - 8); g.moveTo(32, y); g.lineTo(32 + s, y - 8); g.stroke();
    }
    const eye = [['#2f9a5a', 22, 30], ['#d8b640', 17, 24], ['#13807f', 13, 19], ['#1f3fa8', 9, 13], ['#170c3a', 5, 7]];
    for (const [c, rx, ry] of eye) { g.fillStyle = c; g.beginPath(); g.ellipse(32, 52, rx, ry, 0, 0, Math.PI * 2); g.fill(); }
  });
  return _feather;
}

/**
 * o: { skin, lower, upper, hair, crown:'peacock'|'turban'|'kamsa'|null, turban, female, scale,
 *      flute, mala, dupatta, sash, mustache, longHair, extraArms, glow, sleeves, opacity }
 */
export function makeHumanoid(o = {}) {
  const s = o.scale ?? 1;
  const tr = o.opacity != null ? { t: true, op: o.opacity } : {};
  const skin = o.glow || o.opacity != null ? mat(o.skin ?? 0xc98a5e, { r: 0.55, e: o.glow ?? 0, ei: o.glow ? 1.2 : 1, ...tr }) : skinMat(o.skin ?? 0xc98a5e);
  const low = o.glowCloth || o.opacity != null ? mat(o.lower ?? 0xf2c230, { r: 0.6, side: THREE.DoubleSide, e: o.glowCloth ?? 0, ...tr }) : silkMat(o.lower ?? 0xf2c230, { side: THREE.DoubleSide });
  const up = o.upper != null ? mat(o.upper, { r: 0.65, ...tr }) : null;
  const hair = mat(o.hair ?? 0x14111a, { r: 0.45, ...tr });
  const gold = goldMat();
  const white = mat(0xffffff, { r: 0.3 }), dark = mat(0x0a0606, { r: 0.3 });

  const root = new THREE.Group();
  const body = new THREE.Group(); body.scale.setScalar(s); root.add(body);
  const hips = new THREE.Group(); hips.position.y = 0.92; body.add(hips);
  const spine = new THREE.Group(); hips.add(spine);
  const torsoM = up || skin;
  add(spine, G.taper, torsoM, o.female ? 0.19 : 0.23, 0.5, o.female ? 0.15 : 0.165, 0, 0.27, 0);
  add(spine, G.sph, torsoM, o.female ? 0.21 : 0.24, 0.15, 0.16, 0, 0.47, 0);
  add(hips, G.sph, o.female ? low : skin, 0.2, 0.14, 0.15, 0, 0.02, 0);
  // waist band
  add(hips, G.torus, gold, 0.215, 0.18, 0.4, 0, 0.06, 0, Math.PI / 2);
  if (o.mala !== false && !o.female) add(spine, G.torus, mat(o.malaColor ?? 0xe0405a, { r: 0.5 }), 0.15, 0.22, 0.4, 0, 0.3, 0.175, 0.35);
  if (o.dupatta) add(spine, G.box, silkMat(o.dupatta), 0.06, 0.62, 0.02, 0, 0.32, 0.165, 0, 0, 0.62);
  if (o.necklace !== false) add(spine, G.torus, gold, 0.11, 0.1, 0.5, 0, 0.56, 0.05, 1.35);

  const neck = new THREE.Group(); neck.position.y = 0.58; spine.add(neck);
  add(neck, G.cyl, skin, 0.055, 0.1, 0.055, 0, 0.04, 0);
  const head = new THREE.Group(); head.position.y = 0.1; neck.add(head);
  add(head, G.sph, skin, 0.12, 0.145, 0.13, 0, 0.13, 0);
  for (const sx of [-1, 1]) {
    add(head, G.sph, white, 0.03, 0.019, 0.012, sx * 0.046, 0.15, 0.113);
    add(head, G.sph, dark, 0.015, 0.015, 0.008, sx * 0.046, 0.15, 0.123);
    add(head, G.box, dark, 0.045, 0.006, 0.01, sx * 0.046, 0.175, 0.12, 0, 0, sx * -0.15);
  }
  add(head, G.sph, mat(0xb8364a), 0.026, 0.008, 0.01, 0, 0.075, 0.122);
  add(head, G.box, mat(o.female ? 0xd8202a : 0xf4e3a0, { e: 0x221100 }), 0.008, 0.03, 0.005, 0, 0.21, 0.126);
  if (o.mustache) add(head, G.box, dark, 0.09, 0.016, 0.02, 0, 0.095, 0.126);
  add(head, G.hairCap, hair, 0.135, 0.15, 0.14, 0, 0.14, -0.005, -0.35);
  if (o.longHair || o.female) add(head, G.sph, hair, 0.12, o.female ? 0.26 : 0.2, 0.06, 0, o.female ? -0.04 : 0.02, -0.1);
  if (o.female) add(head, G.sph, hair, 0.07, 0.07, 0.07, 0, 0.13, -0.15);
  // ear rings
  for (const sx of [-1, 1]) add(head, G.torus, gold, 0.025, 0.035, 0.03, sx * 0.12, 0.09, 0, 0, Math.PI / 2);

  if (o.crown === 'peacock') {
    add(head, G.cyl, gold, 0.115, 0.1, 0.115, 0, 0.27, 0);
    add(head, G.cone, gold, 0.06, 0.12, 0.06, 0, 0.37, 0.02);
    add(head, G.sph, mat(0xc4132a, { r: 0.2, e: 0x400000 }), 0.025, 0.025, 0.02, 0, 0.28, 0.11);
    const fm = mat(0xffffff, { map: featherTex(), at: 0.35, side: THREE.DoubleSide, r: 0.5 });
    const f = new THREE.Group(); f.position.set(0.05, 0.43, -0.04); f.rotation.set(-0.25, 0, -0.25); head.add(f);
    add(f, G.plane, fm, 0.14, 0.4, 1); add(f, G.plane, fm, 0.14, 0.4, 1, 0, 0, 0, 0, Math.PI / 2);
  } else if (o.crown === 'turban') {
    add(head, G.sph, mat(o.turban ?? 0xe8742a, { r: 0.7 }), 0.155, 0.1, 0.155, 0, 0.25, 0);
    add(head, G.torus, mat(o.turban ?? 0xe8742a, { r: 0.7 }), 0.14, 0.14, 0.4, 0, 0.22, 0, Math.PI / 2);
  } else if (o.crown === 'kamsa') {
    add(head, G.cyl, gold, 0.13, 0.12, 0.13, 0, 0.28, 0);
    add(head, G.cone, gold, 0.11, 0.36, 0.11, 0, 0.5, 0);
    for (const sx of [-1, 0, 1]) add(head, G.sph, mat(0xd0102a, { e: 0x500000 }), 0.025, 0.025, 0.02, sx * 0.06, 0.29, 0.12);
  } else if (o.crown === 'veil') {
    add(head, G.sph, mat(o.veil ?? 0xe0804a, { r: 0.7, side: THREE.DoubleSide, t: true, op: 0.92 }), 0.16, 0.2, 0.16, 0, 0.12, -0.03);
  }

  const sh = [], el = [];
  for (const sx of [1, -1]) {
    const S = new THREE.Group(); S.position.set(sx * 0.27, 0.5, 0); spine.add(S);
    add(S, G.limb, o.sleeves && up ? up : skin, 0.058, 0.3, 0.058, 0, -0.15, 0);
    add(S, G.torus, gold, 0.068, 0.068, 0.25, 0, -0.07, 0, Math.PI / 2);
    const E = new THREE.Group(); E.position.y = -0.3; S.add(E);
    add(E, G.limb, skin, 0.048, 0.27, 0.048, 0, -0.135, 0);
    add(E, G.torus, gold, 0.055, 0.055, 0.25, 0, -0.24, 0, Math.PI / 2);
    add(E, G.sph, skin, 0.045, 0.065, 0.035, 0, -0.3, 0);
    sh.push(S); el.push(E);
  }
  const hip = [], kn = [];
  for (const sx of [1, -1]) {
    const H = new THREE.Group(); H.position.set(sx * 0.11, -0.03, 0); hips.add(H);
    add(H, G.limb, o.pants ? low : skin, 0.08, 0.42, 0.08, 0, -0.21, 0);
    const K = new THREE.Group(); K.position.y = -0.42; H.add(K);
    add(K, G.limb, o.pants ? low : skin, 0.06, 0.42, 0.06, 0, -0.21, 0);
    add(K, G.sph, skin, 0.052, 0.04, 0.11, 0, -0.44, 0.05);
    add(K, G.torus, gold, 0.06, 0.06, 0.25, 0, -0.39, 0, Math.PI / 2);
    hip.push(H); kn.push(K);
  }
  if (o.female) add(hips, G.lehenga, low, 0.2, 0.82, 0.2, 0, -0.4, 0);
  else if (!o.pants) add(hips, G.skirt, low, 0.225, 0.44, 0.2, 0, -0.2, 0);
  if (o.sash) add(hips, G.box, mat(o.sash, { r: 0.6 }), 0.07, 0.32, 0.01, 0, -0.24, 0.2);

  // flute: one at the lips (shown while playing), one tucked in the waist
  let flute = null, waistFlute = null;
  if (o.flute) {
    const fm = mat(0x6a3b1c, { r: 0.5 });
    flute = new THREE.Group(); flute.position.set(-0.24, 0.035, 0.15); flute.rotation.z = Math.PI / 2 + 0.25; head.add(flute);
    add(flute, G.cyl, fm, 0.012, 0.52, 0.012);
    add(flute, G.torus, gold, 0.016, 0.016, 0.3, 0, 0.2, 0, Math.PI / 2);
    add(flute, G.torus, gold, 0.016, 0.016, 0.3, 0, -0.2, 0, Math.PI / 2);
    flute.visible = false;
    waistFlute = add(hips, G.cyl, fm, 0.012, 0.5, 0.012, 0.1, 0.02, 0.19, 0, 0, 0.9);
  }

  const extra = [];
  for (let k = 1; k <= (o.extraArms ?? 0); k++) {
    for (const sx of [1, -1]) {
      const S = new THREE.Group(); S.position.set(sx * 0.25, 0.48 - k * 0.03, -0.03 * k); spine.add(S);
      add(S, G.limb, skin, 0.05, 0.3, 0.05, 0, -0.15, 0);
      add(S, G.torus, gold, 0.06, 0.06, 0.25, 0, -0.07, 0, Math.PI / 2);
      const E = new THREE.Group(); E.position.y = -0.3; S.add(E);
      add(E, G.limb, skin, 0.042, 0.27, 0.042, 0, -0.135, 0);
      add(E, G.sph, skin, 0.04, 0.06, 0.03, 0, -0.3, 0);
      extra.push({ S, E, sx, k });
    }
  }

  root.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return { root, body, hips, spine, neck, head, sh, el, hip, kn, flute, waistFlute, extra, cur: {}, throwT: 0, skin, low };
}

const KEYS = ['shLx', 'shLz', 'elL', 'shRx', 'shRz', 'elR', 'hipL', 'hipLz', 'knL', 'hipR', 'hipRz', 'knR', 'spX', 'spY', 'spZ', 'hdX', 'hdY', 'hdZ', 'bob', 'pitch', 'hipShift', 'roll'];

const POSES = {
  idle: (t) => { const b = Math.sin(t * 1.7); return { shLz: 0.12, shRz: 0.12, shLx: 0.05, shRx: 0.05, elL: 0.25, elR: 0.3, spX: 0.02 + b * 0.012, spZ: 0.03, hipShift: 0.02, hdX: -0.02, hdY: Math.sin(t * 0.4) * 0.2, hipLz: 0.03, hipRz: 0.03, knR: 0.08, bob: b * 0.004 }; },
  walk: (t, ph) => { const s = Math.sin(ph), c = Math.cos(ph); return { hipL: s * 0.55, hipR: -s * 0.55, knL: 0.12 + Math.max(0, c) * 0.95, knR: 0.12 + Math.max(0, -c) * 0.95, shLx: -s * 0.45, shRx: s * 0.45, elL: 0.35, elR: 0.35, shLz: 0.08, shRz: 0.08, spX: 0.06, spY: s * 0.08, bob: Math.abs(c) * 0.035 - 0.01, hdX: -0.04 }; },
  run: (t, ph) => { const s = Math.sin(ph), c = Math.cos(ph); return { hipL: s * 0.95, hipR: -s * 0.95, knL: 0.3 + Math.max(0, c) * 1.5, knR: 0.3 + Math.max(0, -c) * 1.5, shLx: -s * 0.9, shRx: s * 0.9, elL: 1.3, elR: 1.3, shLz: 0.12, shRz: 0.12, spX: 0.28, spY: s * 0.12, bob: Math.abs(c) * 0.08 - 0.03, hdX: -0.2 }; },
  jump: () => ({ hipL: 0.9, knL: 1.4, hipR: -0.15, knR: 0.5, shLx: 0.7, shRx: 0.7, shLz: 0.6, shRz: 0.6, elL: 0.7, elR: 0.7, spX: 0.08, hdX: -0.1 }),
  fall: (t) => ({ hipL: 0.35, knL: 0.7, hipR: 0.1, knR: 0.35, shLz: 1.1 + Math.sin(t * 9) * 0.08, shRz: 1.1 - Math.sin(t * 9) * 0.08, shLx: 0.3, shRx: 0.3, elL: 0.3, elR: 0.3, spX: -0.05 }),
  fly: (t) => { const w = Math.sin(t * 3); return { pitch: 1.3, shLx: 2.9, shLz: 0.15, elL: 0.05, shRx: 0.4, shRz: 0.5 + w * 0.05, elR: 0.3, hipL: -0.05, hipR: -0.2, knL: 0.15, knR: 0.55 + w * 0.1, hdX: -1.05, spX: -0.1 }; },
  flute: (t) => { const w = Math.sin(t * 2.2) * 0.04; return { shLx: 1.25, shLz: 0.62, elL: 2.05, shRx: 1.15, shRz: -0.2, elR: 1.75, hdZ: 0.2 + w, hdY: 0.12, hdX: 0.05, spZ: -0.08 + w * 0.5, spY: 0.1, hipShift: 0.05, hipR: 0.15, hipRz: -0.3, knR: 0.3, hipLz: 0.05, knL: 0.06 }; },
  lift: (t) => ({ shLx: 3.05, shLz: 0.12, elL: 0.04, shRx: 0.15, shRz: 0.6, elR: 1.5, spZ: -0.07, hdX: -0.38, hipShift: 0.04, hipLz: 0.12, hipRz: 0.12, knL: 0.1, knR: 0.1, bob: Math.sin(t * 2) * 0.01 }),
  dance: (t) => { const s = Math.sin(t * 6); return { shLx: 1.5, shLz: 1.0, elL: 1.6, shRx: 0.5, shRz: 1.4 + s * 0.2, elR: 0.3, hipL: 0.9, knL: 1.6, hipR: 0.05, knR: 0.15, spZ: s * 0.12, spY: s * 0.3, hdZ: -s * 0.15 }; },
  cower: (t) => ({ spX: 0.55, shLx: 2.5, shRx: 2.5, elL: 2.0, elR: 2.0, shLz: 0.3, shRz: 0.3, hipL: 1.0, knL: 1.6, hipR: 1.0, knR: 1.6, bob: -0.26 + Math.sin(t * 20) * 0.006, hdX: 0.4 }),
  float: (t) => ({ shLz: 0.5, shRz: 0.5, shLx: 0.4 + Math.sin(t * 2) * 0.2, shRx: 0.4 - Math.sin(t * 2) * 0.2, elL: 0.9, elR: 0.9, hipL: 0.3, knL: 0.8, hipR: 0.2, knR: 0.7, spX: 0.2, hdX: 0.1 }),
};
POSES.talk = (t) => ({ ...POSES.idle(t), shRx: 0.55 + Math.sin(t * 2.6) * 0.18, elR: 1.1, shRz: 0.2, hdX: Math.sin(t * 3) * 0.04 });
POSES.wave = (t) => ({ ...POSES.idle(t), shRx: 0.3, shRz: 2.6, elR: 0.6 + Math.sin(t * 9) * 0.45 });
POSES.bow = (t) => ({ ...POSES.idle(t), spX: 0.75, hdX: 0.3, shLx: 0.6, shRx: 0.6, elL: 1.3, elR: 1.3 });
POSES.namaste = (t) => ({ ...POSES.idle(t), shLx: 0.55, shRx: 0.55, shLz: -0.3, shRz: -0.3, elL: 1.95, elR: 1.95 });
POSES.churn = (t) => { const s = Math.sin(t * 4); return { ...POSES.idle(t), shLx: 0.9 + s * 0.3, shRx: 0.9 - s * 0.3, elL: 1.2, elR: 1.2, spX: 0.25, spY: s * 0.15 }; };

export function animate(rig, state, t, dt, ph = 0) {
  const target = (POSES[state] || POSES.idle)(t, ph);
  if (rig.throwT > 0) { rig.throwT -= dt; Object.assign(target, { shRx: 1.5, shRz: 1.3, elR: 0.15, spY: -0.4 }); }
  const c = rig.cur, k = damp(12, dt);
  for (const key of KEYS) { const v = target[key] ?? 0; c[key] = c[key] == null ? v : c[key] + (v - c[key]) * k; }
  rig.sh[0].rotation.set(-c.shLx, 0, c.shLz);
  rig.sh[1].rotation.set(-c.shRx, 0, -c.shRz);
  rig.el[0].rotation.x = -c.elL; rig.el[1].rotation.x = -c.elR;
  rig.hip[0].rotation.set(-c.hipL, 0, c.hipLz);
  rig.hip[1].rotation.set(-c.hipR, 0, -c.hipRz);
  rig.kn[0].rotation.x = c.knL; rig.kn[1].rotation.x = c.knR;
  rig.spine.rotation.set(c.spX, c.spY, c.spZ);
  rig.head.rotation.set(c.hdX, c.hdY, c.hdZ);
  rig.hips.rotation.set(c.pitch, 0, c.roll);
  rig.hips.position.set(c.hipShift, 0.92 + c.bob, 0);
  if (rig.flute) { const on = state === 'flute'; rig.flute.visible = on; rig.waistFlute.visible = !on; }
  for (const a of rig.extra) {
    a.S.rotation.set(-0.6 - Math.sin(t * 0.8 + a.k) * 0.3, 0, a.sx * (0.55 + a.k * 0.42 + Math.sin(t + a.k * 1.3) * 0.08));
    a.E.rotation.x = -0.9 - Math.sin(t * 0.7 + a.k) * 0.3;
  }
}
