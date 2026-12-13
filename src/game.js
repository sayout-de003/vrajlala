// Vraj Leela — main orchestration: boot, loop, interactions, orbs, combat, saving.
import * as THREE from 'three';
import { loadAll, setAniso } from './textures.js';
import { loadCharacter } from './character.js';
import { createWorld, P, groundAt, terrainH, WATER_Y } from './world.js';
import { createPost } from './painterly.js';
import { makeHumanoid, animate, mat } from './characters.js';
import { makeCow, makeWraith } from './creatures.js';
import { Player, CamRig } from './player.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { UI } from './ui.js';
import { FX } from './fx.js';
import { NPCs } from './npcs.js';
import { Story } from './story.js';
import { KRISHNA, LOOKS, ABILITIES } from './content/krishna.js';
import { glowTexture, damp, lerpAngle } from './util.js';

const SAVE_KEY = 'vrajleela.save.v1';
const loadSave = () => { try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { return null; } };
const writeSave = (o) => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(o)); } catch (e) {} };
const clearSave = () => { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} };
const $ = (id) => document.getElementById(id);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

const pack = KRISHNA;
const loadEl = $('loadmsg'), barEl = $('loadbar');
const progress = (p, msg) => { if (msg) loadEl.textContent = msg; barEl.style.width = Math.round(p * 100) + '%'; };

/* ---------- renderer / scene ---------- */
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
renderer.setSize(innerWidth, innerHeight);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 2600);
const post = createPost(renderer, scene, camera);

const input = new Input(canvas);
const audio = new Sound();
audio.useTracks({ title: 'audio/shyam.mp3', raas: 'audio/shyam.mp3', explore: 'audio/murari.mp3', finale: 'audio/murari2.mp3', storm: 'audio/ranchandi.mp3', battle: 'audio/ranchandi.mp3' });
const ui = new UI();
let saved = loadSave();
let quality = saved?.quality || (input.isTouch ? 'medium' : 'high');
$('quality').value = quality;

let style = saved?.style || 'realistic';
$('style').value = style;
setAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
progress(0.02, 'Gathering textures from the riverbank…');
await loadAll((f) => progress(0.02 + f * 0.3, 'Gathering textures from the riverbank…'));
const world = await createWorld(scene, renderer, (p, m) => progress(0.32 + p * 0.68, m), { quality });
scene.environment = world.envMap; world.camera = camera;
const fx = new FX(scene);
const npcs = new NPCs(scene);
const rig = makeHumanoid(LOOKS.krishna); scene.add(rig.root);
const player = new Player(rig, world);
// realistic model if provided (assets/krishna.glb), else the procedural figure
const hero = await loadCharacter('assets/krishna.glb').catch((e) => { console.warn('krishna.glb failed', e); return null; });
if (hero) { rig.body.visible = false; rig.root.add(hero.root); player.hero = hero; }
const cam = new CamRig(camera);
post.setQuality(quality); post.setStyle(style); world.painterly = style === 'painterly'; world.sun.castShadow = quality !== 'low';

/* ---------- runtime state ---------- */
let time = 0, mode = 'title', playStart = 0, playTime = saved?.playTime || 0;
const timers = [];
const interacts = [];
const enemies = [];
let miniT = 0, stuckT = 0, hintKey = '', lastRaas = false;
document.getElementById('hintkey').onclick = () => (ui.hintOpen ? ui.showHint(null) : ui.showHint(story.hint()));
const projectiles = [];
const cows = [];
const abilities = new Set(['flute']);
const orbs = [];
let carried = 0, delivered = 0;

const ctx = {
  THREE, scene, world, P, player, cam, ui, audio, fx, npcs, cows, enemies,
  get time() { return time; },
  delay: (s) => new Promise((r) => timers.push({ t: time + s, r })),
  after: (s, fn) => timers.push({ t: time + s, r: fn }),
  addInteract: (o) => { interacts.push(o); return o; },
  removeInteract: (o) => { const i = interacts.indexOf(o); if (i >= 0) interacts.splice(i, 1); },
  unlock(a) { if (abilities.has(a)) return; abilities.add(a); if (a === 'fly') player.canFly = true; if (a === 'chakra') player.hasChakra = true; refreshAbilities(); if (mode === 'play') ui.toast(`Ability unlocked: ${ABILITIES[a].name} (${ABILITIES[a].k})`); },
  spawnProjectile, spawnCow, spawnEnemy, spawnParents, offerLights,
  save: () => save(),
  onComplete: () => endGame(),
};
function refreshAbilities() { ui.setAbilities([...abilities].map((a) => ABILITIES[a])); }

/* ---------- jyoti orbs ---------- */
const glowTex = glowTexture();
const orbGeo = new THREE.SphereGeometry(0.32, 14, 10), orbMat = new THREE.MeshBasicMaterial({ color: 0xffe08a });
const petalGeo = new THREE.ConeGeometry(0.16, 0.5, 4);
pack.lights.forEach(([x, z, hOff], i) => {
  const g = new THREE.Group(); const y = groundAt(x, z) + hOff + 1.2; g.position.set(x, y, z);
  g.add(new THREE.Mesh(orbGeo, orbMat));
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc860, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); sp.scale.setScalar(2.6); g.add(sp);
  for (let k = 0; k < 6; k++) { const p = new THREE.Mesh(petalGeo, mat(0xf29bbf, { e: 0x401020 })); const a = k / 6 * Math.PI * 2; p.position.set(Math.cos(a) * 0.36, -0.3, Math.sin(a) * 0.36); p.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); g.add(p); }
  scene.add(g);
  orbs.push({ i, g, pos: g.position.clone(), base: y, taken: false });
});
ctx.addInteract({ pos: () => P.altar, r: 5, priority: 4, label: () => `Offer ${carried} light${carried > 1 ? 's' : ''} at the great diya`, enabled: () => carried > 0 && !story.current?.giverPoint, act: () => offerLights() });
function offerLights() {
  if (carried <= 0) return;
  delivered += carried; carried = 0; world.setLit(delivered); updateOrbHud();
  fx.burst(V(P.altar.x, groundAt(P.altar.x, P.altar.z) + 8, P.altar.z), 0xffd27a, 120, 9, 0.8, 4);
  audio.bell(277, 0.25); setTimeout(() => audio.bell(415, 0.18), 300); setTimeout(() => audio.bell(554, 0.15), 600);
  ui.toast(delivered >= orbs.length ? 'Every lamp of the temple is lit.' : `${delivered} of ${orbs.length} temple lamps now burn.`);
  save();
}
function updateOrbHud() { ui.setOrbs(carried, delivered, orbs.length); }

/* ---------- cows ---------- */
function spawnCow(x, z, i) {
  const c = makeCow(i, true); scene.add(c.root);
  const cow = { rig: c, pos: V(x, groundAt(x, z), z), yaw: Math.random() * 6, home: false, follow: false, goal: null, maxSpeed: 1.5, wt: 0, spawn: V(x, 0, z), saved: false };
  cows.push(cow); return cow;
}
function updateCows(dt) {
  for (const c of cows) {
    if (c.saved) { c.goal = null; }
    else if (!c.follow) {
      c.wt -= dt;
      if (c.wt <= 0) { c.wt = 3 + Math.random() * 5; const ctr = c.home ? P.goshala : c.spawn, rr = c.home ? 6 : 8; const a = Math.random() * 6.28; c.goal = Math.random() < 0.4 ? null : V(ctr.x + Math.cos(a) * rr * Math.random(), 0, ctr.z + Math.sin(a) * rr * Math.random()); c.maxSpeed = 1.4; }
    } else if (Math.hypot(c.pos.x - player.pos.x, c.pos.z - player.pos.z) > 45 && c.goal) { c.pos.set(c.goal.x, 0, c.goal.z); }
    let sp = 0;
    if (c.goal) {
      const dx = c.goal.x - c.pos.x, dz = c.goal.z - c.pos.z, d = Math.hypot(dx, dz);
      if (d > 0.5) { sp = Math.min(c.maxSpeed, d * 1.5); c.pos.x += dx / d * sp * dt; c.pos.z += dz / d * sp * dt; c.yaw = lerpAngle(c.yaw, Math.atan2(dx, dz), damp(4, dt)); }
      else if (!c.follow) c.goal = null;
    }
    if (!c.home) { c.pos.y = groundAt(c.pos.x, c.pos.z) + 0.1; world.collide(c.pos, 0.8, 0.5); } c.pos.y = groundAt(c.pos.x, c.pos.z);
    c.rig.root.position.copy(c.pos); c.rig.root.rotation.y = c.yaw; c.rig.update(dt, sp, time);
  }
}

/* ---------- parents (after Mathura) ---------- */
let parentsSpawned = false;
function spawnParents() {
  if (parentsSpawned) return; parentsSpawned = true;
  const y = groundAt(0, -292);
  npcs.spawn({ id: 'devaki', name: 'Devaki', x: -3, z: -292, look: LOOKS.devaki, talk: () => [['Devaki', 'Eleven years I waited in that cell, counting the days by the light through one small window. And now look at you.']] });
  npcs.spawn({ id: 'vasudeva', name: 'Vasudeva', x: 3, z: -292, look: LOOKS.vasudeva, talk: () => [['Vasudeva', 'The night you were born I carried you across the flooded Yamuna in a basket. The river parted for you even then.']] });
  addTalk(npcs.byId.devaki); addTalk(npcs.byId.vasudeva);
}

/* ---------- enemies ---------- */
const BOSSES = new Set(['kamsa', 'trinavarta']);
const PROG = { asura: 'asuras', kamsa: 'kamsa', wraith: 'wraiths', trinavarta: 'trinavarta' };
function spawnWraith(type, x, z) {
  const boss = type === 'trinavarta';
  const r = makeWraith(boss ? 0.78 : 0.32, boss); scene.add(r.root);
  const hp = boss ? 22 : 3;
  const e = { type, rig: r, wraith: true, boss, pos: V(x, groundAt(x, z) + 1, z), home: V(x, 0, z), hp, maxHp: hp, alive: true, r: boss ? 3.2 : 1.3, yaw: 0, atk: 1.5 + Math.random() * 2, vortexT: 7, vortex: 0, summoned: 0, flash: 0, ph: Math.random() * 6, dying: 0, attackT: 0 };
  e.chest = V();
  e.hit = (dmg) => {
    if (!e.alive || e.dying) return;
    e.hp -= dmg; e.flash = 0.25; audio.hit(); fx.burst(e.chest, 0x9a50ff, 30, 6, 0.5);
    if (boss) ui.bark('Trinavarta', ['Hsssss…', 'The forest is MINE!', 'You cannot cut the wind, cowherd!', 'Kamsa promised me Vraj…'][Math.floor(Math.random() * 4)], 1800);
    if (e.hp <= 0) { e.dying = 0.001; fx.burst(e.chest, 0xd8b0ff, boss ? 220 : 70, boss ? 14 : 7, 0.8, 4, 2); audio.bell(boss ? 200 : 520, 0.2); }
  };
  enemies.push(e); return e;
}
function updateWraith(e, i, dt) {
  const pp = player.pos, dx = pp.x - e.pos.x, dz = pp.z - e.pos.z, d = Math.hypot(dx, dz), boss = e.boss;
  e.ph += dt; e.attackT = Math.max(0, e.attackT - dt * 2);
  const want = Math.atan2(dx, dz);
  if (!boss) {
    let sp = 0;
    if (d < 40) { sp = d > 6 ? 6.6 : 3; e.yaw = lerpAngle(e.yaw, want, damp(5, dt)); }
    else { const hx = e.home.x - e.pos.x, hz = e.home.z - e.pos.z; if (Math.hypot(hx, hz) > 3) { sp = 2.5; e.yaw = lerpAngle(e.yaw, Math.atan2(hx, hz), damp(3, dt)); } }
    const strafe = Math.sin(e.ph * 1.3 + i) * (d < 20 ? 3.5 : 0);
    e.pos.x += (Math.sin(e.yaw) * sp + Math.cos(e.yaw) * strafe) * dt; e.pos.z += (Math.cos(e.yaw) * sp - Math.sin(e.yaw) * strafe) * dt;
    e.pos.y = 50; const g = world.collide(e.pos, 0.6, 99); e.pos.y = g + 0.4 + Math.sin(time * 1.6 + i) * 0.3;
    if (d < 1.8 && Math.abs(pp.y - e.pos.y - 1) < 2.4) player.damage(1, e.pos);
    e.atk -= dt;
    if (e.atk <= 0 && d < 26 && d > 4) {
      e.atk = 2.4 + Math.random() * 1.6; e.attackT = 1;
      const from = V(e.pos.x, e.pos.y + e.rig.height * 0.75, e.pos.z), dir = player.chest.clone().sub(from).normalize();
      spawnProjectile({ pos: from, vel: dir.multiplyScalar(12), color: 0x9a40ff, radius: 0.45, damage: 1, life: 4.5, homing: 1.4 });
      audio.whoosh();
    }
  } else {
    const L = P.lair, ang = Math.atan2(e.pos.x - L.x, e.pos.z - L.z) + dt * 0.25, rr = 9;
    const tx = L.x + Math.sin(ang) * rr, tz = L.z + Math.cos(ang) * rr;
    e.pos.x += (tx - e.pos.x) * damp(1.5, dt); e.pos.z += (tz - e.pos.z) * damp(1.5, dt);
    e.pos.y = world.lairY + 2.2 + Math.sin(time * 0.9) * 0.6;
    e.yaw = lerpAngle(e.yaw, want, damp(3, dt));
    const rage = 1 - e.hp / e.maxHp;
    e.atk -= dt; e.vortexT -= dt;
    if (e.atk <= 0 && d < 60) {
      e.atk = 3.4 - rage * 1.4; e.attackT = 1;
      const from = V(e.pos.x, e.pos.y + 4.5, e.pos.z), n = 10 + Math.floor(rage * 6), off = Math.random() * 6.28;
      for (let k = 0; k < n; k++) { const a = off + k / n * Math.PI * 2; spawnProjectile({ pos: from.clone(), vel: V(Math.sin(a) * 11, -1.2, Math.cos(a) * 11), color: 0x7a30d0, radius: 0.5, damage: 1, life: 4 }); }
      const dir = player.chest.clone().sub(from).normalize();
      spawnProjectile({ pos: from.clone(), vel: dir.multiplyScalar(15), color: 0xff3060, radius: 0.6, damage: 1, life: 4, homing: 1.8 });
      audio.whoosh();
    }
    if (e.vortexT <= 0 && !e.vortex) { e.vortex = 3.5; e.vortexT = 10 - rage * 3; ui.bark('Trinavarta', 'Come to me, little one…', 2200); audio.whoosh(); }
    if (e.vortex > 0) {
      e.vortex -= dt;
      if (d > 0.5 && !player.flying) { const pull = 7.5 * dt; player.pos.x -= dx / d * pull; player.pos.z -= dz / d * pull; }
      if (Math.random() < 0.6) fx.trail(V(e.pos.x + (Math.random() - 0.5) * 10, e.pos.y + Math.random() * 6, e.pos.z + (Math.random() - 0.5) * 10), 0x8a70a0, 0.9);
      if (e.vortex <= 0) e.vortex = 0;
    }
    if (d < 3.6 && Math.abs(pp.y - e.pos.y - 2) < 4) player.damage(2, e.pos);
    const thr = [0.66, 0.33];
    if (e.summoned < 2 && e.hp / e.maxHp < thr[e.summoned]) {
      e.summoned++; ui.bark('Trinavarta', 'Children of the dark, RISE!', 2500); world.flash(0.3);
      for (let k = 0; k < 2 + e.summoned; k++) { const a = Math.random() * 6.28; spawnWraith('wraith', L.x + Math.sin(a) * 12, L.z + Math.cos(a) * 12); }
    }
    ui.boss(e.hp / e.maxHp, 'Trinavarta');
  }
  e.chest.set(e.pos.x, e.pos.y + e.rig.height * 0.6, e.pos.z);
  e.flash = Math.max(0, e.flash - dt);
  e.rig.skin.emissive.setHex(e.flash > 0 ? 0xff3010 : 0x000000);
  e.rig.root.position.copy(e.pos); e.rig.root.rotation.y = e.yaw;
  e.rig.update(time + i, e.attackT);
}
function spawnEnemy(type, x, z) {
  if (type === 'wraith' || type === 'trinavarta') return spawnWraith(type, x, z);
  const k = type === 'kamsa';
  const r = makeHumanoid(k ? LOOKS.kamsa : LOOKS.asura); scene.add(r.root);
  if (!k) r.head.traverse((m) => { if (m.isMesh && m.material.color && m.material.color.getHex() === 0x0a0606) { m.material = new THREE.MeshBasicMaterial({ color: 0xff2020 }); } });
  const e = { type, rig: r, pos: V(x, groundAt(x, z), z), home: V(x, 0, z), hp: k ? 20 : 3, maxHp: k ? 20 : 3, summoned: 0, alive: true, r: k ? 2.2 : 1.2, yaw: 0, atk: 2.5, stomp: 4, flash: 0, shock: null, ph: 0, dying: 0 };
  e.chest = V();
  e.hit = (dmg) => {
    if (!e.alive || e.dying) return;
    e.hp -= dmg; e.flash = 0.25; audio.hit(); fx.burst(e.chest, k ? 0xff6a3a : 0xb070ff, 30, 6, 0.5);
    if (k) ui.bark('Kamsa', ['Aargh!', 'You cannot escape fate!', 'Guards! GUARDS!', 'This cannot be…'][Math.floor(Math.random() * 4)], 1800);
    if (e.hp <= 0) { e.dying = 0.001; fx.burst(e.chest, 0xffd27a, k ? 200 : 60, k ? 12 : 7, 0.8, 4, 2); audio.bell(k ? 220 : 660, 0.2); }
  };
  enemies.push(e); return e;
}
function updateEnemies(dt) {
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i], k = e.type === 'kamsa', pp = player.pos;
    if (!e.wraith) e.chest.set(e.pos.x, e.pos.y + (k ? 2.4 : 1.4), e.pos.z);
    if (e.dying) {
      e.dying += dt; const s = Math.max(0.01, 1 - e.dying); e.rig.root.scale.setScalar(s); e.rig.root.position.y += dt * 2;
      fx.trail(e.chest, 0xffd27a, 0.8);
      if (e.dying >= 1) { scene.remove(e.rig.root); e.alive = false; enemies.splice(i, 1); story.progress(PROG[e.type]); }
      continue;
    }
    if (e.wraith) { updateWraith(e, i, dt); continue; }
    const dx = pp.x - e.pos.x, dz = pp.z - e.pos.z, d = Math.hypot(dx, dz);
    let state = k ? 'idle' : 'float', sp = 0;
    if (!k) {
      e.atk -= dt;
      if (e.atk <= 0 && d > 7 && d < 28) { e.atk = 3 + Math.random() * 1.5; const from = V(e.pos.x, e.pos.y + 1.6, e.pos.z); spawnProjectile({ pos: from, vel: player.chest.clone().sub(from).normalize().multiplyScalar(13), color: 0xb060ff, radius: 0.4, damage: 1, life: 4 }); }
      if (d < 32) { sp = 6.2; e.yaw = lerpAngle(e.yaw, Math.atan2(dx, dz), damp(6, dt)); }
      else { const hx = e.home.x - e.pos.x, hz = e.home.z - e.pos.z, hd = Math.hypot(hx, hz); if (hd > 2) { sp = 2; e.yaw = lerpAngle(e.yaw, Math.atan2(hx, hz), damp(4, dt)); } }
      e.pos.x += Math.sin(e.yaw) * sp * dt; e.pos.z += Math.cos(e.yaw) * sp * dt;
      e.pos.y = 50; const g = world.collide(e.pos, 0.6, 99); e.pos.y = g + 0.5 + Math.sin(time * 2 + i) * 0.25;
      if (d < 1.6 && Math.abs(pp.y - e.pos.y) < 2.2) player.damage(1, e.pos);
    } else {
      e.yaw = lerpAngle(e.yaw, Math.atan2(dx, dz), damp(3, dt));
      const ad = Math.hypot(e.pos.x - P.arena.x, e.pos.z - P.arena.z);
      if (d > 9 && d < 60) { sp = 2.6; state = 'walk'; const nx = e.pos.x + Math.sin(e.yaw) * sp * dt, nz = e.pos.z + Math.cos(e.yaw) * sp * dt; if (Math.hypot(nx - P.arena.x, nz - P.arena.z) < 15 || ad > 15 && Math.hypot(nx - P.arena.x, nz - P.arena.z) < ad) { e.pos.x = nx; e.pos.z = nz; } }
      e.pos.y = 50; e.pos.y = world.collide(e.pos, 1.0, 99);
      e.atk -= dt; e.stomp -= dt;
      if (e.atk <= 0 && d < 55) {
        e.atk = Math.max(1.15, 2.5 - (e.maxHp - e.hp) * 0.08); e.rig.throwT = 0.5;
        const from = V(e.pos.x, e.pos.y + 3.2, e.pos.z), dir = player.chest.clone().sub(from).normalize();
        const spread = e.hp < e.maxHp / 2 ? [-0.4, -0.2, 0, 0.2, 0.4] : [-0.22, 0, 0.22];
        for (const a of spread) { const v = dir.clone().applyAxisAngle(V(0, 1, 0), a).multiplyScalar(22); spawnProjectile({ pos: from.clone(), vel: v, color: 0xff5a20, radius: 0.6, damage: 1, life: 4 }); }
        audio.whoosh();
      }
      if (e.stomp <= 0 && d < 9) {
        e.stomp = 4.5; e.shock = { r: 0, hit: false }; audio.thud(90, 30, 0.7, 0.8); world.flash(0.25);
        fx.ring(V(e.pos.x, e.pos.y + 0.3, e.pos.z), 0xff7a3a, 16, 1.15);
      }
      if (e.shock) {
        e.shock.r += dt * 14;
        if (!e.shock.hit && player.onGround && Math.abs(d - e.shock.r) < 1.1) { e.shock.hit = true; player.damage(1, e.pos); }
        if (e.shock.r > 16) e.shock = null;
      }
      if (!e.summoned && e.hp < e.maxHp / 2) { e.summoned = 1; ui.bark('Kamsa', 'Guards! Shadows! Protect your king!', 2500); for (const [ox, oz] of [[-10, 6], [10, 6], [0, 12]]) spawnEnemy('asura', P.arena.x + ox, P.arena.z + oz); }
      ui.boss(e.hp / e.maxHp, 'Kamsa');
    }
    e.flash = Math.max(0, e.flash - dt);
    e.rig.skin.emissive.setHex(e.flash > 0 ? 0xff3010 : k ? 0x000000 : 0x2a0a40);
    e.ph += dt * sp * 1.6;
    e.rig.root.position.copy(e.pos); e.rig.root.rotation.y = e.yaw;
    animate(e.rig, state, time + i, dt, e.ph);
  }
  if (!enemies.some((e) => BOSSES.has(e.type))) ui.boss(null);
}

/* ---------- projectiles ---------- */
const projGeo = new THREE.SphereGeometry(1, 12, 8);
function spawnProjectile(o) {
  const m = new THREE.Mesh(projGeo, new THREE.MeshBasicMaterial({ color: o.color })); m.scale.setScalar(o.radius); scene.add(m);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: o.color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); sp.scale.setScalar(5); m.add(sp);
  projectiles.push({ ...o, m, life: o.life ?? 4 });
}
function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i]; p.life -= dt;
    if (p.homing) { const sp = p.vel.length(), want = player.chest.clone().sub(p.pos).normalize().multiplyScalar(sp); p.vel.lerp(want, Math.min(1, dt * p.homing)).setLength(sp); }
    p.pos.addScaledVector(p.vel, dt); p.m.position.copy(p.pos);
    if (Math.random() < 0.5) fx.trail(p.pos, p.color, 0.5);
    let dead = p.life <= 0 || p.pos.y < groundAt(p.pos.x, p.pos.z);
    if (!dead && p.pos.distanceTo(player.chest) < p.radius + 0.6) { player.damage(p.damage, p.pos); dead = true; }
    if (dead) { fx.burst(p.pos, p.color, 16, 4, 0.4); scene.remove(p.m); projectiles.splice(i, 1); }
  }
}

/* ---------- Sudarshan chakra ---------- */
const chakra = (() => {
  const g = new THREE.Group(), gm = new THREE.MeshBasicMaterial({ color: 0xffd36a });
  g.add(new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.08, 6, 24), gm));
  g.add(new THREE.Mesh(new THREE.CircleGeometry(0.2, 12), gm));
  for (let i = 0; i < 12; i++) { const s = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.35, 4), gm); const a = i / 12 * Math.PI * 2; s.position.set(Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0); s.rotation.z = a - Math.PI / 2; g.add(s); }
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffb040, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); sp.scale.setScalar(3.5); g.add(sp);
  g.visible = false; scene.add(g);
  return { g, active: false, pos: V(), vel: V(), t: 0, back: false, hits: new Set(), target: null };
})();
function throwChakra() {
  if (!player.hasChakra || chakra.active) return;
  const fwd = V(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw));
  let best = null, bs = -1;
  for (const e of enemies) {
    if (!e.alive || e.dying) continue;
    const d = e.chest.clone().sub(player.chest); const dist = d.length(); if (dist > 45) continue;
    const dot = d.setY(0).normalize().dot(fwd); const score = dot - dist / 90; if (dot > 0.25 && score > bs) { bs = score; best = e; }
  }
  chakra.target = best; chakra.active = true; chakra.back = false; chakra.t = 0; chakra.hits.clear();
  chakra.pos.copy(player.chest); chakra.vel.copy(best ? best.chest.clone().sub(player.chest).normalize() : fwd).multiplyScalar(40);
  chakra.g.visible = true; rig.throwT = 0.35; audio.whoosh();
}
function updateChakra(dt) {
  if (!chakra.active) return;
  chakra.t += dt;
  if (chakra.target && !chakra.back && chakra.target.alive && !chakra.target.dying) chakra.vel.lerp(chakra.target.chest.clone().sub(chakra.pos).normalize().multiplyScalar(42), damp(8, dt));
  if (!chakra.back && chakra.t > 1.0) chakra.back = true;
  if (chakra.back) { const d = player.chest.clone().sub(chakra.pos); if (d.length() < 1.2) { chakra.active = false; chakra.g.visible = false; return; } chakra.vel.lerp(d.normalize().multiplyScalar(48), damp(6, dt)); }
  chakra.pos.addScaledVector(chakra.vel, dt);
  chakra.g.position.copy(chakra.pos); chakra.g.lookAt(camera.position); chakra.g.rotateZ(time * 25);
  fx.trail(chakra.pos, 0xffb040, 0.6);
  for (const e of enemies) if (e.alive && !e.dying && !chakra.hits.has(e) && chakra.pos.distanceTo(e.chest) < e.r + 0.6) { chakra.hits.add(e); e.hit(1); chakra.back = true; }
}

/* ---------- NPCs ---------- */
function addTalk(n) {
  ctx.addInteract({
    pos: () => n.pos, r: 4.6, priority: 1,
    label: () => (story.isGiver(n.id) ? `✦ Talk to ${n.name}` : `Talk to ${n.name}`),
    enabled: () => n.alive && !!n.talk,
    act: async () => {
      if (story.isGiver(n.id)) { story.begin(); return; }
      const p = n.pose; n.pose = 'talk'; await ui.dialogue(n.talk(ctx)); n.pose = p === 'talk' ? 'idle' : p;
    },
  });
}
for (const d of pack.npcs) addTalk(npcs.spawn(d));

/* ---------- Raas Leela (an optional scene) ---------- */
let raas = null;
function startRaas() {
  const R0 = npcs.byId.radha.pos, cx = R0.x, cz = R0.z + 7;
  ui.toast('Raas Leela: beneath the full moon, every gopi dances with her own Krishna.');
  audio.fanfare(); world.setCosmic(0.25);
  const list = [];
  for (let i = 0; i < 10; i++) {
    const isK = i % 2 === 0;
    const n = npcs.spawn({ name: '', x: cx, z: cz, look: isK ? LOOKS.krishna : LOOKS.gopi(i), faces: false });
    n.custom = (m, dt, t) => { const a = (i / 10) * Math.PI * 2 + t * 0.5; m.pos.set(cx + Math.cos(a) * 6, groundAt(cx, cz), cz + Math.sin(a) * 6); m.yaw = -a; m.pose = isK ? 'flute' : 'dance'; m.hs = 0; };
    list.push(n);
  }
  raas = { list, t: 18 };
}
function updateRaas(dt) {
  if (!raas) return;
  raas.t -= dt;
  if (Math.random() < 0.3) { const n = raas.list[Math.floor(Math.random() * raas.list.length)]; fx.trail(V(n.pos.x, n.pos.y + 2, n.pos.z), [0xff8ac0, 0xffd36a, 0x9ab0ff][Math.floor(Math.random() * 3)], 0.8); }
  if (raas.t <= 0) { raas.list.forEach((n) => { fx.burst(V(n.pos.x, n.pos.y + 1, n.pos.z), 0xffd36a, 20, 3, 0.5); npcs.remove(n); }); raas = null; if (!story.active || story.active.id !== 'vishvarupa') world.setCosmic(0); }
}

/* ---------- story ---------- */
const story = new Story(ctx, pack, saved);
ctx.story = story;

/* ---------- save / load ---------- */
function save() {
  const s = { style, done: [...story.done], taken: orbs.filter((o) => o.taken).map((o) => o.i), delivered, carried, quality, playTime: playTime + (mode === 'play' ? (performance.now() - playStart) / 1000 : 0) };
  writeSave(s);
}
function applySave(s) {
  if (!s) return;
  for (const i of s.taken || []) { const o = orbs[i]; if (o) { o.taken = true; o.g.visible = false; } }
  delivered = s.delivered || 0; carried = s.carried || 0; world.setLit(delivered);
}

/* ---------- start / end ---------- */
function startGame(fresh) {
  audio.init();
  if (fresh) { clearSave(); saved = null; location.hash = ''; if (story.done.size) { location.reload(); return; } }
  $('title').hidden = true; ui.hud(true); $('hud').hidden = false;
  mode = 'play'; playStart = performance.now(); cam.title = false;
  player.poseOverride = null;
  player.place(P.start.x, P.start.z, Math.PI); cam.snap(player);
  updateOrbHud(); ui.setHealth(player.health); refreshAbilities();
  ui.setQuest(story.view());
  if (!story.done.size) ui.toast('Find Maiya Yashoda. The golden light in the sky shows the way.', 6000);
}
function endGame() {
  mode = 'end'; save();
  const s = loadSave() || {};
  $('endstats').innerHTML = `<div><b>${story.done.size}</b><span>chapters</span></div><div><b>${delivered}/${orbs.length}</b><span>lights offered</span></div><div><b>${Math.round((s.playTime || 0) / 60)}</b><span>minutes in Vraj</span></div>`;
  setTimeout(() => { $('end').hidden = false; }, 600);
}
$('btnExplore').onclick = () => {
  $('end').hidden = true; mode = 'play';
  if (ctx.giant) { scene.remove(ctx.giant.root); ctx.giant = null; }
  world.setCosmic(0); player.locked = false; player.poseOverride = null; cam.setCine(null); ui.letterbox(false); ui.hud(true); ui.setQuest(story.view());
};
$('btnAgain').onclick = () => { clearSave(); location.reload(); };
$('btnNew').onclick = () => startGame(true);
$('btnCont').onclick = () => startGame(false);
$('btnCont').hidden = !(saved && saved.done && saved.done.length);
$('quality').onchange = (e) => { quality = e.target.value; post.setQuality(quality); post.setStyle(style); world.painterly = style === 'painterly'; world.sun.castShadow = quality !== 'low'; save(); };
$('style').onchange = (e) => { style = e.target.value; post.setStyle(style); world.painterly = style === 'painterly'; $('pstyle').value = style; save(); };
$('pstyle').onchange = (e) => { $('style').value = e.target.value; $('style').onchange(e); };
$('pquality').onchange = (e) => { $('quality').value = e.target.value; $('quality').onchange(e); };
$('music').oninput = (e) => audio.setMusic(+e.target.value);
$('btnResume').onclick = () => togglePause(false);
$('btnRestart').onclick = () => { clearSave(); location.reload(); };
$('mapclose').onclick = () => toggleMap(false);
function togglePause(on = mode !== 'paused') {
  if (mode !== 'play' && mode !== 'paused') return;
  mode = on ? 'paused' : 'play'; $('pause').hidden = !on;
  if (on) { $('pquality').value = quality; $('pstyle').value = style; $('chapters').innerHTML = pack.chapters.map((c) => `<li class="${story.done.has(c.id) ? 'done' : story.active === c ? 'now' : ''}"><b>${c.num}</b> ${c.title}<small>${c.sub}</small></li>`).join(''); }
}
function toggleMap(on = !ui.mapOpen) { if (mode !== 'play') return; ui.mapOpen = on; $('map').hidden = !on; }
input.handlers.key = (code) => {
  if (code === 'Escape' || code === 'KeyP') { if (ui.mapOpen) toggleMap(false); else togglePause(); }
  if (code === 'KeyM' && !ui.busy) toggleMap();
  if (code === 'KeyJ' && mode === 'play') ui.hintOpen ? ui.showHint(null) : ui.showHint(story.hint());
  if (code === 'KeyT' && mode === 'play') { cam.theater = !cam.theater; ui.hud(!cam.theater); ui.letterbox(cam.theater); }
  if (code === 'KeyN') { audio.setMuted(!audio.muted); ui.toast(audio.muted ? 'Sound off' : 'Sound on', 1500); }
  if (code === 'KeyH') $('keys').classList.toggle('open');
};
player.events = {
  hurt: (h) => { ui.setHealth(h); if (h < 5) { audio.hit(); world.flash(0.15); } if (h <= 0) respawn(); },
  jump: (n) => audio.jump(),
  fly: () => { audio.whoosh(); fx.burst(player.chest, 0xffd36a, 30, 4, 0.5); },
  land: () => { fx.ring(V(player.pos.x, player.pos.y + 0.1, player.pos.z), 0xffe0a0, 2.5, 0.5); },
};
async function respawn() {
  player.locked = true; await ui.fade(true, 600);
  const id = story.active?.id;
  const cp = id === 'mathura' ? { x: 0, z: -160 } : id === 'vanabhaya' ? (enemies.some((e) => e.type === 'trinavarta') ? { x: 236, z: 138 } : { x: 165, z: 104 }) : id === 'kaliya' ? P.madhu : id === 'govardhan' ? P.liftSpot : P.start;
  player.place(cp.x, cp.z); player.health = player.maxHealth; player.inv = 2; ui.setHealth(player.health);
  for (const p of projectiles) scene.remove(p.m); projectiles.length = 0;
  cam.snap(player); player.locked = false; await ui.fade(false, 600);
  ui.toast('Krishna rises again. Nothing in Vraj can truly harm him.');
}

/* ---------- boot ---------- */
story.init();
applySave(saved);
updateOrbHud(); ui.setHealth(5); refreshAbilities();
player.place(P.start.x, P.start.z, Math.PI); player.poseOverride = 'flute';
cam.title = true;
$('load').classList.add('done'); setTimeout(() => ($('load').hidden = true), 900);
$('title').hidden = false;

addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); post.setSize(innerWidth, innerHeight); });
setInterval(() => { if (mode === 'play') save(); }, 15000);

/* ---------- loop ---------- */
const clock = new THREE.Clock();
let wasBusy = false, rippleT = 0, mapT = 0;
const tmpV = V();
function frame() {
  requestAnimationFrame(frame);
  const rdt = clock.getDelta(), dt = Math.min(rdt, 0.05);
  if (mode === 'paused') { post.render(); input.endFrame(); return; }
  time += dt;
  const playing = mode === 'play';
  if (ui.busy || wasBusy) { input.consume('KeyE', 'Space', 'Enter', 'Jump', 'Act'); }
  wasBusy = ui.busy;
  const active = playing && !ui.busy && !cam.cine && !ui.mapOpen;

  if (active) {
    if (input.consume('KeyQ', 'Flute')) {
      player.fluteT = 2.4; audio.flute(); fx.burst(V(player.pos.x, player.pos.y + 2, player.pos.z), 0xffd36a, 14, 2, 0.4, 2);
      const r = npcs.byId.radha; if (r && !raas && story.done.has('gaucharan') && r.pos.distanceTo(player.pos) < 9) startRaas();
    }
    if (input.consume('Click', 'Chakra') || (!player.flying && input.consume('KeyC'))) throwChakra();
  }
  player.update(dt, time, input, cam.yaw, active);
  if (playing && !ui.busy) story.update(dt);
  npcs.update(dt, time, player);
  updateCows(dt); updateEnemies(dt); updateChakra(dt); updateProjectiles(dt); updateRaas(dt);

  // orbs
  for (const o of orbs) {
    if (o.taken) continue;
    o.g.position.y = o.base + Math.sin(time * 1.6 + o.i) * 0.3; o.g.rotation.y = time * 0.8 + o.i;
    if (playing && player.chest.distanceTo(o.g.position) < 2.3) {
      o.taken = true; o.g.visible = false; carried++; updateOrbHud(); audio.chime(carried); fx.burst(o.g.position, 0xffd36a, 50, 5, 0.6);
      if (carried + delivered === 1) ui.toast('A Jyoti light! Carry the lights to the great diya before Mathura’s temple, to the south.', 6000);
      save();
    }
  }
  // water ripples
  if (player.onWater && Math.hypot(player.vel.x, player.vel.z) > 1) { rippleT -= dt; if (rippleT <= 0) { rippleT = 0.22; fx.ripple(player.pos); if (Math.random() < 0.3) audio.splash(); } }
  if (player.onWater) { const sp = Math.hypot(player.vel.x, player.vel.z); if (sp > 0.5 || Math.random() < 0.04) world.water.sim.drop(player.pos.x, player.pos.z, 1.6, sp > 0.5 ? 0.35 + sp * 0.02 : 0.2); }
  else if (player.pos.y < WATER_Y + 1.2 && player.pos.y > WATER_Y - 3) world.water.sim.drop(player.pos.x, player.pos.z, 1.8, 0.3);

  world.update(time, dt, camera.position, player.pos);
  world.grass.update(time, camera, player.pos, world.sunDir, 1 + world.state.storm * 1.6);
  audio.setStorm(world.state.storm);
  audio.setTrack(mode === 'title' ? 'title' : (ctx.giant || mode === 'end') ? 'finale' : raas ? 'raas' : enemies.some((e) => BOSSES.has(e.type)) ? 'battle' : world.state.stormT > 0.5 ? 'storm' : 'explore');
  audio.musicTick(dt);
  { const g = post.grade, bT = mode === 'title' ? 0.4 : ctx.giant ? 0.7 : raas ? 0.5 : world.state.gloom > 0.3 ? 0.12 : 0;
    g.bokeh.value += (bT - g.bokeh.value) * Math.min(1, dt * 1.5); g.btime.value = time; g.bcol.value.setHex(world.state.gloom > 0.3 ? 0x9a70ff : 0xffc66a);
    if (!!raas !== lastRaas) { lastRaas = !!raas; world.petals.set(raas ? 0.6 : 0); } }
  post.grade.flash.value = world.state.flash * 0.35;
  post.grade.warm.value = world.state.cosmic * 0.5;
  fx.update(dt);
  for (let i = timers.length - 1; i >= 0; i--) if (time >= timers[i].t) { const t = timers[i]; timers.splice(i, 1); t.r(); }
  cam.update(dt, time, player, input, world);

  // interaction prompt
  let best = null;
  if (active) {
    let bs = -1e9;
    for (const it of interacts) {
      if (!it.enabled()) continue;
      const p = it.pos(); const d = Math.hypot(p.x - player.pos.x, p.z - player.pos.z);
      if (d > (it.r || 3.5)) continue;
      const s = (it.priority || 0) * 10 - d; if (s > bs) { bs = s; best = it; }
    }
    ui.prompt(best ? best.label() : null);
    if (best && input.consume('KeyE', 'Act')) best.act();
  } else ui.prompt(null);

  // marker: beacon + compass
  const m = playing ? story.marker() : null;
  if (m && !cam.cine) {
    world.beacon.visible = true; world.beacon.material.uniforms.uFade.value = Math.min(1, Math.max(0, (Math.hypot(m.x - player.pos.x, m.z - player.pos.z) - 3) / 22)); world.beacon.position.set(m.x, (m.y != null && m.y > groundAt(m.x, m.z) + 1 ? m.y : groundAt(m.x, m.z)), m.z);
    const dx = m.x - player.pos.x, dz = m.z - player.pos.z, dist = Math.hypot(dx, dz);
    const f = Math.sin(cam.yaw), g = Math.cos(cam.yaw);
    const fwd = -dx * f - dz * g, right = dx * g - dz * f;
    ui.compass(Math.atan2(right, fwd), dist);
  } else { world.beacon.visible = false; ui.compass(null); }
  if (ui.mapOpen) { mapT -= dt; if (mapT <= 0) { mapT = 0.1; ui.drawMap(player, m, orbs, story.hint()); } }
  miniT -= dt;
  if (miniT <= 0 && playing) {
    miniT = 0.066;
    const extra = orbs.filter((o) => !o.taken).map((o) => ({ x: o.pos.x, z: o.pos.z, c: '#ffd36a', r: 4 }));
    for (const e of enemies) extra.push({ x: e.pos.x, z: e.pos.z, c: '#e0403a', r: 7 });
    for (const n of npcs.list) if (n.rig.root.visible !== false) extra.push({ x: n.pos.x, z: n.pos.z, c: '#f7edd6', r: 5 });
    ui.drawMini(player, cam.yaw, m, extra);
  }
  // auto-hint when no progress for a while
  const hk = JSON.stringify(story.view()) + (story.current?.id || '');
  if (hk !== hintKey) { hintKey = hk; stuckT = 0; } else if (playing && !ui.busy && !cam.cine) { stuckT += dt; if (stuckT > 75) { stuckT = -60; ui.showHint(story.hint(), true); } }

  if (playing) post.adapt(rdt);
  post.render();
  input.endFrame();
}
frame();
window.VL = { renderer, post, scene, player, story, ctx, cam, world, npcs, orbs, enemies, input, startGame };
