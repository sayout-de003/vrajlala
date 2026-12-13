// Generic NPC system: spawn from data, idle / walk to targets, face the player, talk.
import * as THREE from 'three';
import { makeHumanoid, animate } from './characters.js';
import { terrainH, groundAt } from './world.js';
import { damp, lerpAngle } from './util.js';

export class NPCs {
  constructor(scene) { this.scene = scene; this.list = []; this.byId = {}; }
  spawn(def) {
    const rig = makeHumanoid(def.look || {});
    const npc = {
      id: def.id, name: def.name, rig, pos: new THREE.Vector3(def.x, 0, def.z), yaw: def.yaw ?? 0,
      pose: def.pose || 'idle', t: Math.random() * 10, target: null, speed: 4, talk: def.talk, onArrive: null,
      faces: def.faces !== false, phase: 0, float: def.float || 0, alive: true,
    };
    npc.pos.y = groundAt(def.x, def.z) + npc.float;
    rig.root.position.copy(npc.pos); rig.root.rotation.y = npc.yaw;
    this.scene.add(rig.root);
    this.list.push(npc); if (def.id) this.byId[def.id] = npc;
    return npc;
  }
  remove(npc) { this.scene.remove(npc.rig.root); npc.alive = false; this.list = this.list.filter((n) => n !== npc); if (npc.id && this.byId[npc.id] === npc) delete this.byId[npc.id]; }
  moveTo(npc, x, z, speed = 4, cb = null) { npc.target = new THREE.Vector3(x, 0, z); npc.speed = speed; npc.onArrive = cb; }
  teleport(npc, x, z) { npc.pos.set(x, groundAt(x, z) + npc.float, z); npc.target = null; }
  update(dt, t, player) {
    for (const n of this.list) {
      let state = n.pose, hs = 0;
      if (n.custom) { n.custom(n, dt, t); state = n.pose; hs = n.hs || 0; }
      else if (n.target) {
        const dx = n.target.x - n.pos.x, dz = n.target.z - n.pos.z, d = Math.hypot(dx, dz);
        if (d < 0.6) { n.target = null; const cb = n.onArrive; n.onArrive = null; cb && cb(n); }
        else {
          const s = Math.min(n.speed, d * 3);
          n.pos.x += (dx / d) * s * dt; n.pos.z += (dz / d) * s * dt;
          n.yaw = lerpAngle(n.yaw, Math.atan2(dx, dz), damp(8, dt)); hs = s;
          state = s > 6 ? 'run' : 'walk';
        }
        n.pos.y = groundAt(n.pos.x, n.pos.z) + n.float;
      } else if (n.faces && player) {
        const dx = player.pos.x - n.pos.x, dz = player.pos.z - n.pos.z;
        if (dx * dx + dz * dz < 100) n.yaw = lerpAngle(n.yaw, Math.atan2(dx, dz), damp(4, dt));
      }
      n.phase += dt * hs * 1.7;
      n.rig.root.position.copy(n.pos); n.rig.root.rotation.y = n.yaw;
      animate(n.rig, state, t + n.t, dt, n.phase);
    }
  }
}
