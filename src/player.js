// Third-person character controller (walk, run, double-leap, divine flight, walking on water) + orbit camera.
import * as THREE from 'three';
import { animate } from './characters.js';
import { WATER_Y, terrainH } from './world.js';
import { clamp, damp, lerpAngle } from './util.js';

export class Player {
  constructor(rig, world) {
    this.rig = rig; this.world = world;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.yaw = Math.PI; this.onGround = true; this.jumps = 0; this.flying = false;
    this.canFly = false; this.hasChakra = false;
    this.locked = false; this.poseOverride = null;
    this.health = 5; this.maxHealth = 5; this.inv = 0; this.sinceHurt = 99; this.regen = 0;
    this.state = 'idle'; this.phase = 0; this.fluteT = 0; this.danceT = 0; this.onWater = false;
    this.coyote = 0; this.jumpBuf = 0;
    this.events = {};
  }
  get chest() { return this._c || (this._c = new THREE.Vector3()), this._c.set(this.pos.x, this.pos.y + 1.0, this.pos.z); }
  place(x, z, yaw) { this.pos.set(x, terrainH(x, z), z); this.pos.y = this.world.collide(this.pos, 0.45); this.vel.set(0, 0, 0); if (yaw != null) this.yaw = yaw; this.flying = false; }
  damage(n, from) {
    if (this.inv > 0 || this.locked) return false;
    this.health = Math.max(0, this.health - n); this.inv = 1.3; this.sinceHurt = 0;
    if (from) { const d = this.pos.clone().sub(from).setY(0).normalize(); this.vel.x = d.x * 12; this.vel.z = d.z * 12; this.vel.y = 7; this.onGround = false; }
    this.events.hurt?.(this.health);
    return true;
  }
  update(dt, t, input, camYaw, active) {
    const r = this.rig;
    this.inv = Math.max(0, this.inv - dt); this.sinceHurt += dt; this.fluteT = Math.max(0, this.fluteT - dt); this.danceT = Math.max(0, this.danceT - dt);
    if (this.sinceHurt > 10 && this.health < this.maxHealth) { this.regen += dt; if (this.regen > 7) { this.regen = 0; this.health++; this.events.hurt?.(this.health); } }
    if (this.locked) {
      r.root.position.copy(this.pos); r.root.rotation.y = this.yaw;
      if (this.hero) this.hero.update(this.poseOverride || 'idle', dt); else animate(r, this.poseOverride || 'idle', t, dt, this.phase);
      return;
    }
    const ax = active ? input.axis() : { x: 0, y: 0 };
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw), rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
    let mx = fx * ax.y + rx * ax.x, mz = fz * ax.y + rz * ax.x;
    const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
    const run = active && input.down('ShiftLeft', 'ShiftRight', 'Run');
    if (active && this.fluteT > 0.3 && ml > 0.1) this.fluteT = 0;

    if (this.onGround) this.coyote = 0.14; else this.coyote = Math.max(0, this.coyote - dt);
    if (active && input.consume('Space', 'Jump')) this.jumpBuf = 0.14; else this.jumpBuf = Math.max(0, this.jumpBuf - dt);
    if (this.jumpBuf > 0) {
      if (this.onGround || this.coyote > 0) { this.vel.y = 11; this.jumps = 1; this.onGround = false; this.coyote = 0; this.jumpBuf = 0; this.events.jump?.(1); }
      else if (!this.flying) {
        if (this.jumps < 2) { this.vel.y = 10; this.jumps = 2; this.jumpBuf = 0; this.events.jump?.(2); }
        else if (this.canFly) { this.flying = true; this.jumps = 3; this.jumpBuf = 0; this.events.fly?.(); }
      }
    }
    if (active && this.flying && input.consume('KeyF')) this.flying = false;

    if (this.flying) {
      const sp = run ? 30 : 17;
      const k = damp(3, dt);
      this.vel.x += (mx * sp - this.vel.x) * k; this.vel.z += (mz * sp - this.vel.z) * k;
      const vy = input.down('Space', 'Jump') ? 10 : input.down('KeyC', 'ControlLeft', 'Down') ? -14 : -1.2;
      this.vel.y += (vy - this.vel.y) * damp(4, dt);
      if (this.pos.y > 150) this.vel.y = Math.min(this.vel.y, 0);
    } else {
      const sp = run ? 11.5 : 6.2, acc = this.onGround ? 14 : 4;
      const k = damp(acc, dt);
      this.vel.x += (mx * sp - this.vel.x) * k; this.vel.z += (mz * sp - this.vel.z) * k;
      this.vel.y -= 30 * dt;
    }
    this.pos.addScaledVector(this.vel, dt);
    const lim = 375, rr = Math.hypot(this.pos.x, this.pos.z); if (rr > lim) { this.pos.x *= lim / rr; this.pos.z *= lim / rr; }
    const g = this.world.collide(this.pos, 0.45);
    if (this.pos.y <= g + 0.02) {
      if (this.vel.y <= 0) {
        if (!this.onGround && this.vel.y < -16) this.events.land?.();
        this.pos.y = g; this.vel.y = 0; this.onGround = true; this.jumps = 0;
        if (this.flying) { this.flying = false; this.events.land?.(); }
      }
    } else if (this.pos.y > g + 0.25) this.onGround = false;
    else if (this.onGround && this.vel.y <= 0) this.pos.y = g;
    this.onWater = this.onGround && Math.abs(this.pos.y - WATER_Y) < 0.05 && terrainH(this.pos.x, this.pos.z) < WATER_Y;

    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (ml > 0.1) this.yaw = lerpAngle(this.yaw, Math.atan2(mx, mz), damp(this.flying ? 5 : 12, dt));
    r.root.position.copy(this.pos); r.root.rotation.y = this.yaw;
    let st;
    if (this.poseOverride) st = this.poseOverride;
    else if (this.flying) st = 'fly';
    else if (this.danceT > 0) st = 'dance';
    else if (!this.onGround) st = this.vel.y > 0 ? 'jump' : 'fall';
    else if (this.fluteT > 0 && hs < 0.8) st = 'flute';
    else st = hs > 8.5 ? 'run' : hs > 0.6 ? 'walk' : 'idle';
    this.state = st;
    this.phase += dt * hs * (st === 'run' ? 1.2 : 1.75);
    if (this.hero) this.hero.update(st, dt, Math.max(0.6, hs / (st === 'run' ? 11.5 : 6.2))); else animate(r, st, t, dt, this.phase);
    r.root.visible = this.inv <= 0 || Math.floor(t * 20) % 2 === 0;
  }
}

export class CamRig {
  constructor(camera) {
    this.camera = camera; this.yaw = 0; this.pitch = 0.32; this.dist = 7.5; this.userDist = 7.5;
    this.target = new THREE.Vector3(); this.cine = null; this.theater = false; this.title = false;
    this._p = new THREE.Vector3(); this._look = new THREE.Vector3();
  }
  snap(player) { this.target.set(player.pos.x, player.pos.y + 1.5, player.pos.z); this.yaw = player.yaw + Math.PI; }
  update(dt, t, player, input, world) {
    const cam = this.camera;
    if (this.cine) {
      const c = this.cine, k = damp(c.k ?? 2, dt);
      const p = typeof c.pos === 'function' ? c.pos(t) : c.pos, l = typeof c.look === 'function' ? c.look(t) : c.look;
      this._p.lerp(p, k); this._look.lerp(l, k);
      cam.position.copy(this._p); cam.lookAt(this._look);
      return;
    }
    if (this.title) {
      const a = t * 0.04;
      this._p.set(Math.sin(a) * 42, 16 + Math.sin(t * 0.1) * 3, Math.cos(a) * 42 + 4);
      cam.position.copy(this._p); this._look.set(0, 3, 0); cam.lookAt(this._look);
      return;
    }
    this.yaw -= input.mdx * 0.005; this.pitch = clamp(this.pitch + input.mdy * 0.004, -0.4, 1.25);
    input.mdx = input.mdy = 0;
    if (input.wheel) { this.userDist = clamp(this.userDist + input.wheel * 0.8, 3, 18); input.wheel = 0; }
    const now = performance.now() / 1000, moving = Math.hypot(player.vel.x, player.vel.z) > 1;
    if (this.theater) this.yaw += dt * 0.12;
    else if (moving && now - input.lastLook > 1.5) this.yaw = lerpAngle(this.yaw, player.yaw + Math.PI, damp(player.flying ? 1.5 : 0.9, dt));
    this.target.lerp(this._tt || (this._tt = new THREE.Vector3()), 0);
    this._tt.set(player.pos.x, player.pos.y + 1.5, player.pos.z);
    this.target.lerp(this._tt, damp(10, dt));
    this.dist += ((player.flying ? this.userDist + 5 : this.userDist) - this.dist) * damp(3, dt);
    const cp = Math.cos(this.pitch);
    this._p.set(this.target.x + Math.sin(this.yaw) * cp * this.dist, this.target.y + Math.sin(this.pitch) * this.dist, this.target.z + Math.cos(this.yaw) * cp * this.dist);
    const g = Math.max(terrainH(this._p.x, this._p.z), WATER_Y) + 0.6;
    if (this._p.y < g) this._p.y = g;
    cam.position.copy(this._p); this._look.copy(this.target); cam.lookAt(this.target);
  }
  setCine(c) { if (c && !this.cine) { this._p.copy(this.camera.position); this._look.copy(this.target); } this.cine = c; }
}
