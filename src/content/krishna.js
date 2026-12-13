// CONTENT PACK: Krishna Universe — Release 1.
// Everything Krishna-specific lives here. The engine (story.js, npcs.js, world.js, player.js) stays generic,
// so a Shiva, Rama or Devi pack can be added later as another file with the same shape.
import * as THREE from 'three';
import { P, groundAt, terrainH, WATER_Y } from '../world.js';
import { makeHumanoid } from '../characters.js';
import { makeCow } from '../creatures.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export const LOOKS = {
  krishna: { skin: 0x3f62a8, lower: 0xf2c230, crown: 'peacock', flute: true, longHair: true, scale: 0.95, dupatta: 0xe0503a, sash: 0xd8202a, malaColor: 0xf0f0e0 },
  yashoda: { female: true, skin: 0xc98a5e, lower: 0xc0283a, upper: 0x2a7a3a, crown: 'veil', veil: 0xe8a33a },
  nanda: { skin: 0xb57a50, lower: 0xf5f0e0, upper: 0xe8a33a, crown: 'turban', turban: 0xe8742a, mustache: true, mala: false },
  sudama: { skin: 0xb57a50, lower: 0xe9dfc9, scale: 0.86, mala: false, necklace: false },
  madhu: { skin: 0xa86e46, lower: 0xf0a040, scale: 0.86, crown: 'turban', turban: 0xffffff, mala: false },
  radha: { female: true, skin: 0xe8b48a, lower: 0xd8344f, upper: 0xe8b04a, crown: 'veil', veil: 0xf08ab0 },
  gopi: (i) => ({ female: true, skin: [0xc98a5e, 0xd9a070, 0xb57a50][i % 3], lower: [0xd8344f, 0x2a6ac0, 0xe8742a, 0x8a2aa0, 0x1c8a6a][i % 5], upper: [0xe8b04a, 0xf2e0c0, 0x2a7a3a][i % 3], crown: 'veil', veil: [0xf08ab0, 0xe8c040, 0x60c0e0][i % 3] }),
  gopa: (i) => ({ skin: [0xb57a50, 0xa86e46, 0xc98a5e][i % 3], lower: [0xf5f0e0, 0xe8c070, 0xd0e0f0][i % 3], upper: i % 2 ? 0xe8742a : null, crown: 'turban', turban: [0xe8742a, 0xffffff, 0xd8202a][i % 3], mala: false }),
  akrura: { skin: 0xb57a50, lower: 0xf5f0e0, upper: 0xf08a2a, crown: 'turban', turban: 0xf5f0e0, mustache: true, mala: false },
  devaki: { female: true, skin: 0xd9a070, lower: 0xf2e8d6, upper: 0xc0283a, crown: 'veil', veil: 0xf2e8d6 },
  vasudeva: { skin: 0xb57a50, lower: 0xf5f0e0, upper: 0xf2e8d6, crown: 'turban', turban: 0xf5f0e0, mustache: true, mala: false },
  kamsa: { skin: 0xa8704a, lower: 0x4a0e1a, upper: 0x20080e, crown: 'kamsa', mustache: true, scale: 1.75, sleeves: true, mala: false },
  asura: { skin: 0x2a1240, lower: 0x14081f, hair: 0x05030a, scale: 1.25, opacity: 0.86, glow: 0x2a0a40, mala: false, necklace: false },
};

/* 24 Jyoti lights scattered across Vraj — carry them to the temple diya in Mathura. */
export const LIGHTS = [
  [8, 22, 1.5], [-26, 34, 12], [36, -18, 2], [-40, -30, 2], [0, -60, 2], [0, -120, 2],
  [60, 90, 2], [110, 130, 8], [150, 220, 2], [210, 160, 2], [82, 168, 6], [240, 260, 3],
  [118, -60, 14], [125, 20, 2], [140, -130, 2],
  [-185, 40, 52], [-150, 90, 2], [-128, 44, 20], [-90, 100, 2],
  [-50, -200, 2], [50, -230, 2], [0, -285, 4], [0, -250, 41], [-40, -150, 2],
];

// Step-by-step hints per objective (shown with J, or automatically when stuck)
export const HINTS = {
  pots: ['The clay butter pots hang from ropes between poles around the village.', 'Stand below a pot and jump (Space). Jump again in mid-air to go higher.', 'The golden beacon points at the nearest unbroken pot.'],
  share: ['Sudama sits beneath the great banyan tree, south-west of the village.', 'Walk up to him and press E.'],
  call: ['Lost cows wander the meadows. Follow the beacon to the nearest one.', 'Stand close (within about 12 m) and press Q to play the flute. The cow will follow you.'],
  home: ['The goshala is the fenced cowshed east of the village.', 'Walk back slowly. Following cows stay behind you; play Q again if one strays.'],
  hoods: ['Kaliya rises from the poisoned pool. Five hoods glow in turn.', 'Jump or fly onto the glowing hood and land on top of it.', 'Watch out for the poison spray rings, and jump over them.'],
  lead: ['Frightened villagers are huddled around Gokul. The beacon finds the next one.', 'Walk up to each villager and press E. They will run west to Govardhan.'],
  lift: ['Giriraj, the small peak, stands west of the village at the foot of Govardhan.', 'Stand beside it and press E to lift it on one finger.'],
  hold: ['Stay still beneath the mountain. Indra’s storm will pass.'],
  gate: ['Follow the paved road south. Mathura’s red walls are visible from far away.', 'Fly (triple-tap Space) to arrive faster.'],
  asuras: ['Shadow asuras roam inside the walls.', 'Click or press C to throw the Sudarshan Chakra; it seeks the nearest foe.', 'Dodge their fireballs by running (Shift) sideways.'],
  kamsa: ['Kamsa waits in the round arena south of the temple.', 'Jump over his ground stomp, then strike with the chakra. Repeat.', 'At half strength he calls guards and fires five flames at once. Clear the guards first.'],
  shrines: ['The three shrines stand in the forest east of the Yamuna. Walk across the river; you can stand on water.', 'Wraiths guard each shrine. Throw the chakra (click / C) until none remain within about 30 m.', 'Their violet orbs follow you. Keep moving sideways, or fly over them.', 'Then press E at the stone lamp.'],
  trinavarta: ['Trinavarta circles inside the ring of standing stones.', 'When he says “come to me”, run straight away from him, or fly. His whirlwind pulls you in.', 'Jump over his rings of orbs. Hit him with the chakra between volleys.', 'He raises more wraiths at two-thirds and one-third health. Deal with them quickly.'],
  see: ['Watch, and let the verses unfold.'],
  _giver: ['Look for the golden beacon in the sky, and follow the compass arrow at the top of the screen.', 'Press M to open the map. The gold ring marks where to go.', 'Press E to talk when you reach them.'],
};
export const ABILITIES = { fly: { k: 'Space x3', name: 'Divine flight' }, chakra: { k: 'Click / C', name: 'Sudarshan Chakra' }, flute: { k: 'Q', name: 'Flute' } };

function lightningLoop(ctx, st, dt, near) {
  st.bolt = (st.bolt ?? 2) - dt;
  if (st.bolt > 0) return;
  st.bolt = 1.2 + Math.random() * 1.6;
  const p = ctx.player.pos, a = Math.random() * 6.28, r = Math.random() < 0.35 ? 0.5 : 3 + Math.random() * 9;
  const tgt = near || V(p.x + Math.cos(a) * r + ctx.player.vel.x * 0.6, 0, p.z + Math.sin(a) * r + ctx.player.vel.z * 0.6);
  tgt.y = groundAt(tgt.x, tgt.z);
  if (!near) ctx.fx.warn(tgt, 1.0);
  ctx.delay(near ? 0 : 1.0).then(() => {
    if (!ctx.story.active) return;
    ctx.fx.lightning(V(tgt.x + (Math.random() - 0.5) * 20, tgt.y + 90, tgt.z + (Math.random() - 0.5) * 20), tgt);
    ctx.world.flash(0.9); ctx.audio.thunder();
    if (!near && d2(ctx.player.pos, tgt) < 2.9 && ctx.player.pos.y - tgt.y < 3) { ctx.player.damage(1, tgt); }
  });
}

export const KRISHNA = {
  hints: HINTS,
  id: 'krishna', title: 'Krishna: The Divine Journey',
  lights: LIGHTS,
  npcs: [
    { id: 'yashoda', name: 'Maiya Yashoda', x: P.yashoda.x, z: P.yashoda.z, yaw: Math.PI, look: LOOKS.yashoda, pose: 'churn',
      talk: (c) => c.story.done.has('makhan') ? [['Yashoda', c.story.done.has('mathura') ? 'Mathura is free… but you will always be my little Kanha.' : 'Eat properly, Kanha! And no more butter from the neighbours.']] : [['Yashoda', 'Kanha, come here — I have something to tell you.']] },
    { id: 'nanda', name: 'Nanda Baba', x: P.nanda.x, z: P.nanda.z, yaw: -2.2, look: LOOKS.nanda,
      talk: () => [['Nanda', 'Every cow in Vraj knows your flute, Lalla. Even the calves turn their heads.']] },
    { id: 'sudama', name: 'Sudama', x: P.sudama.x, z: P.sudama.z, yaw: 0.8, look: LOOKS.sudama,
      talk: () => [['Sudama', 'One day, Kanha, when you are a great king, will you still remember a poor friend with a bundle of rice?'], ['Krishna', 'Sudama, I will wash your feet with my own hands.']] },
    { id: 'madhu', name: 'Madhumangal', x: P.madhu.x, z: P.madhu.z, yaw: 1.4, look: LOOKS.madhu,
      talk: (c) => [['Madhumangal', c.story.done.has('kaliya') ? 'Sweet water again! I drank three handfuls. Maybe four.' : 'The river smells of poison… stay back, Kanha.']] },
    { id: 'radha', name: 'Radha', x: P.radha.x, z: P.radha.z, yaw: -0.6, look: LOOKS.radha,
      talk: (c) => c.story.done.has('gaucharan') ? [['Radha', 'Play for me, Shyam. Here, under the kadamba, with the moon watching.'], ['Narrator', 'Press Q beside Radha to begin the Raas.']] : [['Radha', 'Every gopi in Vraj drops her water pot when your flute plays, Shyam. Did you know that?'], ['Krishna', 'Only one of them matters, Radhe.']] },
    { id: 'akrura', name: 'Akrura', x: P.akrura.x, z: P.akrura.z, yaw: 0, look: LOOKS.akrura,
      talk: () => [['Akrura', 'The road to Mathura runs straight south. The temple spire can be seen from every field in Vraj.']] },
    { id: 'potter', name: 'Kumhar', x: -30, z: -14, yaw: 1, look: LOOKS.gopa(1), pose: 'churn', talk: () => [['Kumhar', 'Every pot in Gokul is mine, Kanha. Please, break fewer of them.']] },
    { id: 'gopi1', name: 'Lalita', x: 22, z: 18, yaw: -2, look: LOOKS.gopi(1), talk: () => [['Lalita', 'If you are looking for Radha, she is in the kadamba grove, north of the goshala. Just follow the path.']] },
    { id: 'elder', name: 'Old Gopa', x: -16, z: -36, yaw: 0.5, look: LOOKS.gopa(2), talk: () => [['Old Gopa', 'In my day, the Yamuna was blue as your skin, child. Will it ever be again?']] },
  ],
  chapters: [
    /* ---------------- I. MAKHAN CHOR ---------------- */
    {
      id: 'makhan', num: 'I', title: 'Makhan Chor', sub: 'The butter thief of Gokul', place: 'Gokul', giver: 'yashoda',
      hint: 'Find Maiya Yashoda in Gokul village',
      intro: [
        ['Yashoda', 'Kanha! I churned fresh butter at dawn, and I have hung every pot up high, where little hands cannot reach.'],
        ['Krishna', 'High, Maiya? Nothing is too high for me…'],
        ['Yashoda', 'Behave yourself, and stay away from those matkas!'],
        ['Sudama', '(whispering) Kanha! We will be under the old banyan. Bring butter, lots of it!'],
        ['Narrator', 'Tap Space twice to leap higher. Touch a hanging pot to break it.'],
      ],
      objectives: [{ id: 'pots', text: 'Leap up and break the hanging butter pots', target: 6 }, { id: 'share', text: 'Share the butter with Sudama under the banyan', target: 1 }],
      setup(c, st) {
        st.shareI = c.addInteract({ pos: () => c.npcs.byId.sudama.pos, r: 4, priority: 3, label: () => 'Share the butter', enabled: () => c.story.active?.id === 'makhan' && st.prog.pots >= 6 && !st.prog.share, act: () => c.story.progress('share') });
      },
      update(c, st) {
        const ch = c.player.chest;
        for (const m of c.world.matkas) if (!m.broken && ch.distanceTo(m.pos) < 1.9) {
          m.break(); c.fx.burst(m.pos, 0xfff1c0, 60, 7, 0.6); c.fx.burst(m.pos, 0xb25a2e, 20, 5, 0.4); c.audio.crack(); c.story.progress('pots');
          if (st.prog.pots === 6) c.ui.bark('Sudama', 'Kanha! Over here, under the banyan!');
        }
      },
      marker(c, st) {
        if (st.prog.pots < 6) { let best = null, bd = 1e9; for (const m of c.world.matkas) if (!m.broken) { const d = d2(m.pos, c.player.pos); if (d < bd) { bd = d; best = m.pos; } } return best; }
        return c.npcs.byId.sudama.pos;
      },
      async finish(c, st) {
        c.removeInteract(st.shareI);
        const y = c.npcs.byId.yashoda; y.pose = 'idle';
        c.npcs.moveTo(y, P.sudama.x + 2.5, P.sudama.z - 3, 7);
        c.npcs.byId.sudama.pose = 'talk';
        await c.delay(2.2);
      },
      outro: [
        ['Yashoda', 'KANHA! Butter on your cheeks, butter on your fingers…'],
        ['Krishna', 'Maiya, it was the monkeys! I was only guarding it.'],
        ['Yashoda', '(laughing) My little Makhan Chor. Go on, then. The sky itself seems to lift you today.'],
        ['Narrator', 'Krishna can now fly. Tap Space three times to rise into the sky. Hold Space to climb and C to dive.'],
      ],
      reward(c) {
        c.unlock('fly');
        const y = c.npcs.byId.yashoda; c.npcs.moveTo(y, P.yashoda.x, P.yashoda.z, 4, (n) => { n.pose = 'churn'; n.yaw = Math.PI; });
        c.npcs.byId.sudama.pose = 'idle';
      },
      init(c, done) { if (done) { c.unlock('fly'); c.world.matkas.forEach((m) => m.break()); } },
    },

    /* ---------------- II. GAU CHARAN ---------------- */
    {
      id: 'gaucharan', num: 'II', title: 'Gau Charan', sub: 'The flute that calls the herds', place: 'Vrindavan', giver: 'nanda',
      hint: 'Find Nanda Baba beside the goshala, east of the village',
      intro: [
        ['Nanda', 'Lalla, five of our cows wandered into the Vrindavan forest at dawn: Kapila, Shyama, Gauri, Dhavali and Nandini.'],
        ['Krishna', 'They will come home when they hear my flute, Baba.'],
        ['Nanda', 'Then go. The forest is north, past the kadamba trees. And mind the river.'],
        ['Narrator', 'Find the cows in Vrindavan and press Q to play your flute near them. They will follow you home.'],
      ],
      objectives: [{ id: 'call', text: 'Find the lost cows and play your flute (Q)', target: 5 }, { id: 'home', text: 'Lead them home into the goshala', target: 5 }],
      setup(c, st) {
        const spots = [[110, 110], [170, 150], [200, 230], [90, 250], [150, 290]];
        st.cows = spots.map(([x, z], i) => c.spawnCow(x, z, i));
      },
      update(c, st, dt) {
        const p = c.player.pos;
        if (c.player.fluteT > 0) for (const cow of st.cows) if (!cow.follow && !cow.home && d2(cow.pos, p) < 26) {
          cow.follow = true; c.story.progress('call'); c.audio.moo(); c.fx.burst(V(cow.pos.x, cow.pos.y + 2.2, cow.pos.z), 0xff8ac0, 20, 3, 0.5);
        }
        let slot = 0;
        for (const cow of st.cows) {
          if (cow.follow && !cow.home) {
            slot++;
            const back = V(-Math.sin(c.player.yaw), 0, -Math.cos(c.player.yaw));
            cow.goal = V(p.x + back.x * (2.5 + slot * 2.6) + (slot % 2 ? 1.5 : -1.5), 0, p.z + back.z * (2.5 + slot * 2.6));
            cow.maxSpeed = 13;
            if (d2(cow.pos, P.goshala) < 14) { cow.home = true; cow.follow = false; cow.maxSpeed = 5; cow.goal = V(P.goshala.x + (Math.random() - 0.5) * 8, 0, P.goshala.z + (Math.random() - 0.5) * 8); cow.wt = 4; c.story.progress('home'); c.audio.moo(); c.fx.burst(V(cow.pos.x, cow.pos.y + 2, cow.pos.z), 0xffd27a, 30, 4, 0.5); }
          }
        }
      },
      marker(c, st) {
        if (st.prog.call < 5) { let b = null, bd = 1e9; for (const cow of st.cows) if (!cow.follow && !cow.home) { const d = d2(cow.pos, c.player.pos); if (d < bd) { bd = d; b = cow.pos; } } return b; }
        return P.goshala;
      },
      outro: [
        ['Nanda', 'All five, and not a scratch on them! The whole of Vraj follows that flute of yours.'],
        ['Narrator', 'In the kadamba grove, Radha hears the last notes fade and smiles. Visit her there. The flute has more to say.'],
      ],
      init(c, done) { if (done) for (let i = 0; i < 5; i++) { const cow = c.spawnCow(P.goshala.x + Math.cos(i) * 4, P.goshala.z + Math.sin(i) * 4, i); cow.home = true; } },
    },

    /* ---------------- III. KALIYA DAMAN ---------------- */
    {
      id: 'kaliya', num: 'III', title: 'Kaliya Daman', sub: 'The dance upon the serpent', place: 'Yamuna', giver: 'madhu',
      hint: 'Madhumangal waits on the Yamuna bank, south-east of Gokul',
      intro: [
        ['Madhumangal', 'Kanha, do not go near the water! The Yamuna has turned black. The serpent Kaliya has poisoned it.'],
        ['Madhumangal', 'Our calves drank from it and fell senseless. Even the birds fall from the sky above it.'],
        ['Krishna', 'Then Kaliya and I must have a word.'],
        ['Narrator', 'Krishna walks on water. Land on the hood that glows gold to dance upon it. Dodge the poison he spits.'],
      ],
      objectives: [{ id: 'hoods', text: 'Dance upon Kaliya’s glowing hoods', target: 5 }],
      setup(c, st) {
        st.rise = 0; st.spit = 3; st.cool = 0; c.world.kaliya.glow = 2;
        c.audio.thunder(); c.world.flash(0.4);
      },
      update(c, st, dt) {
        const K = c.world.kaliya, t = c.time;
        st.rise = Math.min(1, st.rise + dt / 4);
        K.root.position.y = -22 + 22 * (1 - Math.pow(1 - st.rise, 3));
        K.update(t, 1 + st.prog.hoods * 0.18, 0);
        if (st.rise < 1) return;
        st.cool -= dt;
        const tmp = V(0, 0, 0), pp = c.player.pos;
        if (st.cool <= 0) {
          K.hoodTop(K.glow, tmp);
          if (Math.hypot(pp.x - tmp.x, pp.z - tmp.z) < 2.4 && pp.y > tmp.y - 1.2 && pp.y < tmp.y + 2.5) {
            st.cool = 0.8; c.player.vel.y = 13; c.player.onGround = false; c.player.jumps = 1; c.player.danceT = 1.4;
            c.fx.burst(tmp, 0xffd27a, 70, 8, 0.7); c.fx.ring(tmp, 0xffd27a, 5); c.audio.drum(); c.audio.bell(554, 0.15);
            c.story.progress('hoods');
            let n; do { n = Math.floor(Math.random() * 5); } while (n === K.glow); K.glow = n;
          }
        }
        if (d2(pp, P.kaliya) < 50) {
          st.spit -= dt;
          if (st.spit <= 0) {
            st.spit = Math.max(1.3, 2.8 - st.prog.hoods * 0.3);
            const i = Math.floor(Math.random() * 5); K.hoodTop(i, tmp); tmp.y -= 0.5;
            const dir = c.player.chest.clone().sub(tmp).normalize();
            c.spawnProjectile({ pos: tmp.clone(), vel: dir.multiplyScalar(17), color: 0x8a3ac0, radius: 0.55, damage: 1, life: 4 });
          }
        }
      },
      marker(c) { const t = V(0, 0, 0); return c.world.kaliya.hoodTop(c.world.kaliya.glow, t); },
      async finish(c, st) {
        const K = c.world.kaliya; K.glow = -1;
        for (let i = 0; i < 90; i++) { await c.delay(1 / 30); K.update(c.time, 0.4, i / 90); }
        c.world.setPoison(0); c.world.setBloomT(1); c.audio.fanfare();
      },
      outro: [
        ['Kaliya', 'Forgive me, Lord of the worlds. Poison is all I have ever known. It is my nature.'],
        ['Krishna', 'Then take your nature to the open ocean, Kaliya. The Yamuna belongs to Vraj.'],
        ['Krishna', 'Garuda will not harm you. He will see my footprints on your hoods.'],
        ['Madhumangal', 'The river is blue again! Look, Kanha, lotuses, everywhere!'],
      ],
      reward(c) { const K = c.world.kaliya; c.after?.(3, () => (K.root.position.y = -40)); },
      init(c, done) { if (done) { c.world.setPoison(0, true); c.world.setBloomT(1, true); } },
    },

    /* ---------------- IV. GOVARDHAN LEELA ---------------- */
    {
      id: 'govardhan', num: 'IV', title: 'Govardhan Leela', sub: 'The mountain held on one finger', place: 'Govardhan', giver: 'nanda',
      hint: 'Nanda Baba is preparing the yearly offering at the goshala',
      intro: [
        ['Nanda', 'Every year we offer the great yajna to Indra, king of the heavens, so that the rains will come.'],
        ['Krishna', 'Baba, it is Govardhan that gives our cows grass and our streams water. Let us honour the hill that feeds us.'],
        ['Nanda', 'You speak like an old sage, Lalla. Very well. To Govardhan!'],
        ['Narrator', 'Far above, Indra’s pride is wounded. The sky over Vraj turns black.'],
        ['Narrator', 'Lead the frightened villagers west to Govardhan. Watch the ground: lightning strikes where it glows.'],
      ],
      objectives: [
        { id: 'lead', text: 'Guide the frightened villagers to Govardhan (E)', target: 6 },
        { id: 'lift', text: 'Lift Giriraj, the peak of Govardhan (E)', target: 1 },
        { id: 'hold', text: 'Shelter all of Vraj until Indra relents', target: 16, unit: 's', silent: true },
      ],
      setup(c, st) {
        c.world.setStorm(1); c.audio.thunder();
        const spots = [[10, 30], [-26, 6], [26, -20], [-10, 40], [34, 6], [-36, -18]];
        st.vill = spots.map(([x, z], i) => {
          const n = c.npcs.spawn({ name: i % 2 ? 'Gopi' : 'Gopa', x, z, look: i % 2 ? LOOKS.gopi(i) : LOOKS.gopa(i), pose: 'cower' });
          n.guided = false;
          n.ia = c.addInteract({ pos: () => n.pos, r: 3.5, label: () => 'Lead to Govardhan', enabled: () => !n.guided, act: () => {
            n.guided = true; n.pose = 'idle'; c.audio.chime(i);
            const a = (i / 6) * Math.PI * 2; c.npcs.moveTo(n, P.liftSpot.x + Math.cos(a) * 6, P.liftSpot.z + Math.sin(a) * 6, 9, (m) => { m.pose = 'cower'; });
            c.story.progress('lead'); c.removeInteract(n.ia);
          } });
          return n;
        });
        st.liftI = c.addInteract({ pos: () => P.giriraj, r: 16, label: () => 'Lift Govardhan', enabled: () => c.story.is('lead') && !st.lifting, act: () => this.lift(c, st), priority: 3 });
        st.holdAcc = 0;
      },
      async lift(c, st) {
        st.lifting = true; c.removeInteract(st.liftI);
        const pl = c.player, G = c.world.giriraj, L = P.liftSpot, gy = groundAt(L.x, L.z);
        st.from = G.group.position.clone(); st.to = V(L.x, gy + 15.5, L.z); st.lt = -0.4;
        await c.ui.fade(true, 500);
        pl.place(L.x, L.z, Math.PI / 2); pl.locked = true; pl.poseOverride = 'lift';
        G.collider.off = true;
        for (const n of st.vill) { c.npcs.teleport(n, n.target ? n.target.x : n.pos.x, n.target ? n.target.z : n.pos.z); n.target = null; n.pose = 'namaste'; }
        for (const cow of c.cows) if (cow.home) { const a = Math.random() * 6.28, r = 5 + Math.random() * 5; cow.pos.set(L.x + Math.cos(a) * r, 0, L.z + Math.sin(a) * r); cow.saved = true; }
        c.cam.setCine({ pos: (t) => V(L.x + Math.sin(t * 0.15) * 22, gy + 6, L.z + Math.cos(t * 0.15) * 22), look: V(L.x, gy + 6, L.z), k: 1.5 });
        c.ui.letterbox(true);
        await c.ui.fade(false, 500);
        c.ui.bark('Krishna', 'Come, everyone, under the mountain! Bring the cows and the calves!', 4500);
        c.story.progress('lift');
      },
      update(c, st, dt) {
        if (!st.lifting) { lightningLoop(c, st, dt); return; }
        const G = c.world.giriraj;
        st.lt = Math.min(1, st.lt + dt / 3.5);
        const e = 1 - Math.pow(1 - Math.max(0, st.lt), 3);
        G.group.position.lerpVectors(st.from, st.to, e); G.group.position.y += Math.sin(e * Math.PI) * 12;
        G.group.rotation.y += dt * 0.02;
        if (st.lt >= 1) {
          c.world.shelter = { x: P.liftSpot.x, z: P.liftSpot.z, r: 17, y: st.to.y - 2 };
          st.holdAcc += dt; if (st.holdAcc >= 1) { st.holdAcc -= 1; c.story.progress('hold'); }
          lightningLoop(c, st, dt, V(st.to.x + (Math.random() - 0.5) * 16, st.to.y + 8, st.to.z + (Math.random() - 0.5) * 16));
        }
      },
      marker(c, st) { if (!c.story.is('lead')) { const n = st.vill.find((v) => !v.guided); return n ? n.pos : null; } return st.lifting ? null : P.giriraj; },
      async finish(c, st) {
        c.world.setStorm(0); c.world.shelter = null; c.world.setRainbow(1);
        c.ui.bark('Narrator', 'The clouds empty themselves and drift apart…', 4000);
        await c.delay(3);
        const G = c.world.giriraj, from = G.group.position.clone();
        for (let i = 0; i <= 60; i++) { G.group.position.lerpVectors(from, G.home, i / 60); await c.delay(1 / 30); }
        G.collider.off = false;
        c.player.locked = false; c.player.poseOverride = null; c.cam.setCine(null); c.ui.letterbox(false);
        for (const n of st.vill) n.pose = 'wave';
      },
      outro: [
        ['Indra', 'Govinda… I forgot that even the king of heaven serves the Lord of Vraj. Forgive my pride.'],
        ['Krishna', 'Rain is a blessing, Indra, not a weapon. Let it fall gently on Vraj.'],
        ['Narrator', 'From this day Krishna is called Giridhari, the one who held up the mountain.'],
      ],
      reward(c) { c.after?.(30, () => c.world.setRainbow(0)); for (const cow of c.cows) if (cow.saved) { cow.saved = false; cow.pos.set(P.goshala.x + (Math.random() - 0.5) * 8, 0, P.goshala.z + (Math.random() - 0.5) * 8); } },
    },

    /* ---------------- V. VANA BHAYA — the haunted forest ---------------- */
    {
      id: 'vanabhaya', num: 'V', title: 'Vana Bhaya', sub: 'Wraiths in the kadamba forest', place: 'Vrindavan forest', giver: 'radha',
      hint: 'Radha waits in the kadamba grove, north of the goshala',
      intro: [
        ['Radha', 'Kanha… listen. The birds have stopped singing. Even the peacocks hide.'],
        ['Radha', 'Shadows walk between the trees beyond the river. They put out the three forest shrines one by one.'],
        ['Krishna', 'Trinavarta. Kamsa’s whirlwind demon. He feeds on fear, and the dark makes him strong.'],
        ['Radha', 'Then take this. Narada Muni left it at the grove, wrapped in tulsi leaves. He said you would know what it is.'],
        ['Narrator', 'Krishna receives the Sudarshan Chakra. Click, or press C, to throw it. It flies to the nearest foe and returns.'],
        ['Narrator', 'Rekindle the three shrines east of the Yamuna. The wraiths will not let a flame burn while they are near.'],
      ],
      objectives: [
        { id: 'shrines', text: 'Rekindle the three forest shrines (E)', target: 3 },
        { id: 'trinavarta', text: 'Defeat Trinavarta in the stone circle', target: 1 },
      ],
      setup(c, st) {
        c.unlock('chakra'); c.world.setGloom(1); st.spawned = {}; st.wr = [];
        c.world.shrines.forEach((s, i) => {
          s.ia = c.addInteract({ pos: () => s.pos, r: 4, priority: 3,
            label: () => (st.blocked(s) ? 'Banish the wraiths first' : 'Rekindle the shrine'),
            enabled: () => c.story.active?.id === 'vanabhaya' && !s.lit,
            act: () => {
              if (st.blocked(s)) { c.ui.bark('Radha', 'The darkness smothers the flame, Kanha. Drive the wraiths away first!', 2600); return; }
              s.setLit(true); c.audio.bell(520, 0.3); c.fx.burst(s.pos.clone().setY(s.pos.y + 3.6), 0xffc060, 80, 6, 0.8, 3, 1);
              c.story.progress('shrines');
              const left = c.world.shrines.filter((x) => !x.lit).length;
              c.ui.bark('Krishna', left ? `The flame lives. ${left} more.` : 'All three burn again. Now, Trinavarta — show yourself!', 3000);
            } });
        });
        st.blocked = (s) => c.enemies.some((e) => e.alive && !e.dying && e.wraith && Math.hypot(e.pos.x - s.pos.x, e.pos.z - s.pos.z) < 34);
      },
      update(c, st) {
        const p = c.player.pos;
        c.world.shrines.forEach((s, i) => {
          if (!s.lit && !st.spawned[i] && Math.hypot(p.x - s.pos.x, p.z - s.pos.z) < 48) {
            st.spawned[i] = true; c.ui.bark('Narrator', 'Cold air. Something moves between the trunks…', 2500);
            for (let k = 0; k < 3 + i; k++) { const a = k / (3 + i) * Math.PI * 2; st.wr.push(c.spawnEnemy('wraith', s.pos.x + Math.sin(a) * 14, s.pos.z + Math.cos(a) * 14)); }
          }
        });
        if (c.story.is('shrines') && !st.boss) {
          st.boss = c.spawnEnemy('trinavarta', P.lair.x, P.lair.z + 9); c.world.flash(0.6); c.audio.thunder?.();
          c.ui.bark('Trinavarta', 'You lit their little lamps. Now come and put out MINE.', 4500);
        }
      },
      marker(c, st) {
        const s = c.world.shrines.filter((x) => !x.lit).sort((a, b) => d2(a.pos, c.player.pos) - d2(b.pos, c.player.pos))[0];
        if (s) {
          if (st.blocked(s) && d2(s.pos, c.player.pos) < 50) { let b = null, bd = 1e9; for (const e of c.enemies) if (e.alive && e.wraith && !e.dying) { const d = d2(e.pos, c.player.pos); if (d < bd) { bd = d; b = e.pos; } } if (b) return b; }
          return s.pos;
        }
        return st.boss?.alive ? st.boss.pos : P.lair;
      },
      async finish(c, st) {
        for (const e of c.enemies) if (e.wraith && e.alive && !e.dying) e.hit(99);
        c.world.setGloom(0); await c.delay(2.5);
      },
      outro: [
        ['Narrator', 'The whirlwind unravels into a harmless breeze. Birdsong returns to the kadamba trees.'],
        ['Radha', 'You came, as you always do. Even into the dark.'],
        ['Krishna', 'There is no dark the flute cannot reach, Radhe. But Kamsa will not stop. He will call me to Mathura soon.'],
      ],
      init(c, done) { if (done) { c.unlock('chakra'); c.world.shrines.forEach((s) => s.setLit(true)); } },
    },

    /* ---------------- VI. MATHURA ---------------- */
    {
      id: 'mathura', num: 'VI', title: 'The Fall of Kamsa', sub: 'Mathura is set free', place: 'Mathura', giver: 'akrura',
      hint: 'Akrura’s chariot waits on the southern road out of Gokul',
      intro: [
        ['Akrura', 'Krishna, I come from Mathura with an invitation from King Kamsa. It is a trap. I will not lie to you.'],
        ['Krishna', 'I know, Akrura-ji. It is time Mathura was free.'],
        ['Akrura', 'Kamsa has filled the streets with asura shadows, and they strike from afar now. Keep your chakra close, and keep moving.'],
      ],
      objectives: [
        { id: 'gate', text: 'Travel south to the gates of Mathura', target: 1 },
        { id: 'asuras', text: 'Dispel Kamsa’s asura shadows in the streets', target: 6 },
        { id: 'kamsa', text: 'Face Kamsa in the royal arena', target: 1 },
      ],
      setup(c, st) { c.unlock('chakra'); st.asuras = []; },
      update(c, st, dt) {
        const p = c.player.pos;
        if (!c.story.is('gate')) {
          if (d2(p, P.gate) < 16) {
            c.story.progress('gate'); c.ui.bark('Kamsa', '(from the palace) So, the cowherd comes at last. Shadows, take him!', 4500);
            const spots = [[-30, -200], [30, -205], [-46, -240], [44, -250], [-32, -280], [34, -285]];
            st.asuras = spots.map(([x, z]) => c.spawnEnemy('asura', x, z));
          }
          return;
        }
        if (c.story.is('asuras') && !st.kamsa) { st.kamsa = c.spawnEnemy('kamsa', P.arena.x, P.arena.z - 10); c.ui.bark('Kamsa', 'I killed six of Devaki’s children. You will be the seventh to fall!', 4500); }
      },
      marker(c, st) {
        if (!c.story.is('gate')) return P.gate;
        if (!c.story.is('asuras')) { let b = null, bd = 1e9; for (const e of st.asuras) if (e.alive) { const d = d2(e.pos, c.player.pos); if (d < bd) { bd = d; b = e.pos; } } return b; }
        return st.kamsa?.alive ? st.kamsa.pos : P.arena;
      },
      async finish(c) { await c.delay(2.5); c.spawnParents(); },
      outro: [
        ['Kamsa', '(fading into light) The eighth child… it was always you…'],
        ['Devaki', 'Krishna! My son… the prison doors opened by themselves.'],
        ['Vasudeva', 'Mathura is free. And yet your journey has only begun.'],
        ['Krishna', 'Come, Mother. One light is left to kindle, at the great diya before the temple.'],
      ],
      init(c, done) { if (done) { c.unlock('chakra'); c.spawnParents(); } },
    },

    /* ---------------- VI. VISHVARUPA ---------------- */
    {
      id: 'vishvarupa', num: 'VII', title: 'Vishvarupa', sub: 'The form that holds all worlds', place: 'Mathura temple',
      giverPoint: { x: P.altar.x, z: P.altar.z, label: 'Kindle the great diya' },
      hint: 'Kindle the great diya in front of Mathura’s temple',
      intro: [
        ['Narrator', 'Every light you gathered across Vraj now burns before Mathura’s temple.'],
        ['Krishna', 'Arjuna will see this one day, on a battlefield called Kurukshetra. But let the worlds see it once now: what stands behind the flute.'],
      ],
      objectives: [{ id: 'see', text: 'Witness the universal form', target: 1 }],
      async setup(c) {
        c.offerLights();
        c.player.locked = true; c.player.poseOverride = 'namaste';
        c.ui.hud(false); c.ui.letterbox(true);
        c.world.setCosmic(1); c.world.setLit(24);
        const T = P.temple, base = V(T.x, groundAt(T.x, T.z - 95), T.z - 95);
        const giant = makeHumanoid({ ...LOOKS.krishna, scale: 58, extraArms: 3, glow: 0x18308a, glowCloth: 0x402a00 });
        giant.root.position.set(base.x, base.y - 105, base.z); c.scene.add(giant.root);
        const halo = new THREE.Mesh(new THREE.TorusGeometry(10, 0.6, 8, 64), new THREE.MeshBasicMaterial({ color: 0xffd36a }));
        halo.position.set(0, 0.16, -0.22); halo.scale.setScalar(0.028); giant.head.add(halo);
        const rays = new THREE.Mesh(new THREE.RingGeometry(12, 30, 64), new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0.35, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
        rays.position.set(0, 0.16, -0.26); rays.scale.setScalar(0.02); giant.head.add(rays);
        giant.root.traverse((m) => { if (m.material) m.material.fog = false; });
        c.giant = giant;
        c.cam.setCine({ pos: (t) => V(T.x + Math.sin(t * 0.05) * 12, base.y + 6, T.z + 52), look: (t) => V(T.x, base.y + 12, T.z - 20), k: 0.8 });
        c.audio.thunder(); c.audio.fanfare();
        const lines = [
          ['Whenever dharma declines and adharma rises, I bring Myself forth.', 'Bhagavad Gita 4.7'],
          ['To protect the good and set dharma right again, I come, age after age.', 'Bhagavad Gita 4.8'],
          ['Of lights I am the radiant sun. Among waters, I am the ocean.', 'Bhagavad Gita 10.21 · 10.24'],
          ['The Self is never born and never dies. It is not slain when the body is slain.', 'Bhagavad Gita 2.20'],
          ['You have a right to your action, never to its fruits.', 'Bhagavad Gita 2.47'],
        ];
        c.giantRise = 0;
        c.after(1.5, () => c.cam.setCine({ pos: (t) => V(T.x + Math.sin(t * 0.05) * 30, base.y + 26, T.z + 95), look: V(T.x, base.y + 58, T.z - 95), k: 0.5 }));
        for (const [txt, ref] of lines) await c.ui.verse(txt, ref);
        c.story.progress('see');
      },
      update(c, st, dt) {
        if (!c.giant) return;
        c.giantRise = Math.min(1, (c.giantRise || 0) + dt / 8);
        const e = 1 - Math.pow(1 - c.giantRise, 3), T = P.temple, by = groundAt(T.x, T.z - 95);
        c.giant.root.position.y = by - 105 + e * 104;
        c.giant.root.rotation.y = Math.sin(c.time * 0.1) * 0.08;
        c.giant.root.traverse((m) => { if (m.geometry?.type === 'RingGeometry') m.rotation.z += dt * 0.2; });
        for (let i = 0; i < 3; i++) c.fx.trail(V(T.x + (Math.random() - 0.5) * 120, by + Math.random() * 120, T.z - 95 + (Math.random() - 0.5) * 40), [0xffd36a, 0x9ab0ff, 0xff8ac0][i], 1.6);
        animate_giant(c, dt);
      },
      outro: [],
      init() {},
    },
  ],
};

import { animate } from '../characters.js';
function animate_giant(c, dt) { animate(c.giant, 'namaste', c.time * 0.5, dt); }
