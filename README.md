# Vraj Leela (vrajlala): Krishna, the Divine Journey

An original browser 3D adventure set inside a living, Pichwai-style painting. Inspired by the *idea* behind Starry Nightrider (step into a painting, gather lights, carry them to a landmark), but with its own world, art, code and story.

## Quick start (local)

No build step, no backend, no database. It is plain ES modules; Three.js r160 loads from the jsDelivr CDN through an import map. You only need a static file server (opening `index.html` straight from disk will not work, because browsers block ES modules on `file://`).

```bash
git clone https://github.com/sayout-de003/vrajlala.git
cd vrajlala
python3 -m http.server 5173        # or: npx serve -l 5173   or: php -S 0.0.0.0:5173
# open http://localhost:5173
```

Requirements: any modern desktop browser with WebGL 2 (Chrome, Edge, Firefox, Safari 15+). A discrete or Apple-silicon GPU is recommended for the High setting. Phones and tablets work with touch controls on Medium.

### Settings

- **Look:** Realistic (default) or Painterly (oil-paint filter with ink outlines).
- **Quality:** High / Medium / Low. High uses dynamic resolution: if the frame rate drops below ~52 fps it renders slightly fewer pixels (never below 75%) and sharpens again when there is headroom; every effect stays on.
- Progress saves automatically in the browser (localStorage key `vrajleela.save.v1`). **Restart** in the pause menu clears it.

## Deploy to a server (Ubuntu / Debian + nginx)

The game is static files, so any web server or static host works (nginx, Apache, Caddy, GitHub Pages, Netlify, Cloudflare Pages, S3).

```bash
# on the server, as root
apt-get update && apt-get install -y nginx git
git clone https://github.com/sayout-de003/vrajlala.git /var/www/vrajlala

cat > /etc/nginx/sites-available/vrajlala <<'EOF'
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name _;
    root /var/www/vrajlala;
    index index.html;
    gzip on;
    gzip_types text/css application/javascript application/json image/svg+xml;
    location ~* \.(jpg|png|mp3|webp)$ { expires 30d; add_header Cache-Control "public"; }
    location ~* \.(js|html)$ { add_header Cache-Control "no-cache"; }
    location / { try_files $uri $uri/ =404; }
}
EOF
ln -sf /etc/nginx/sites-available/vrajlala /etc/nginx/sites-enabled/vrajlala
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
ufw allow 80/tcp 2>/dev/null || true
```

Open `http://<server-ip>/`. To update later: `cd /var/www/vrajlala && git pull` (no restart needed).

For HTTPS with a domain name pointing at the server: `apt-get install -y certbot python3-certbot-nginx && certbot --nginx -d your.domain`.

### Adding a realistic Krishna model

Put a rigged, animated glTF binary at `assets/krishna.glb`. Animation clips are matched by name (`idle`, `walk`, `run`, `jump`, `fall`, `fly`, `flute`, `dance`...); missing ones fall back to the nearest available clip. A typical pipeline: generate the model (Meshy, Tripo, Hunyuan3D, or hand-made in Blender) → auto-rig and add animations in Mixamo → export FBX → convert to GLB in Blender. If the file is absent, the procedural figure is used.

## Ports (for the planned full stack)

| Port | Service | Notes |
|------|---------|-------|
| 5173 | Static dev server | The only thing needed to play |
| 8000 | (future) Rust/Axum API | Accounts and cloud saves. Optional; saves are in localStorage today |
| 8001 | (future) WebSocket | Multiplayer / shared Raas |
| 5432 / 6379 | (future) Postgres / Redis | Persistence and sessions |

## The story (7 chapters, ~35–55 min)

| # | Chapter | Place | Gameplay |
|---|---------|-------|----------|
| I | Makhan Chor | Gokul | Double-leap to break 6 hanging butter pots, share with Sudama. Unlocks **flight** |
| II | Gau Charan | Vrindavan | Find 5 lost cows, call them with the **flute (Q)**, lead them to the goshala |
| III | Kaliya Daman | Yamuna | Walk on water, land on Kaliya's glowing hoods to dance, dodge poison. The river turns clean and lotuses bloom |
| IV | Govardhan Leela | Govardhan | Indra's storm. Guide villagers through lightning, lift Giriraj, shelter Vraj until the rainbow |
| V | Vana Bhaya | Vrindavan forest (dusk) | Radha gives the **Sudarshan Chakra**. Banish shadow wraiths (homing orbs) to rekindle 3 forest shrines, then fight **Trinavarta**, a whirlwind boss with orb rings, a vortex pull and summoned wraiths |
| VI | The Fall of Kamsa | Mathura | 6 ranged asura shadows, then Kamsa (20 HP) with fireballs, shockwaves and a guard summon at half health |
| VII | Vishvarupa | Mathura temple | Kindle the great diya. The universal form rises with verses from the Gita, then the ending |

Throughout the game you can also gather 24 Jyoti lights across Vraj and offer them at the great diya: each one lights a temple lamp. Play the flute beside Radha after Chapter II to start an optional **Raas Leela**.

## Controls

WASD move · Shift run · mouse drag look · wheel zoom · Space leap (twice: high leap, three times: fly) · hold Space / C to climb or dive · F stop flying · E interact · Q flute · Click / C chakra · M map · J mission hint · T theatre mode · N sound · H controls · Esc pause. Touch devices get a joystick and buttons.

## Architecture

```
game/
├── audio/              music: shyam (title, Raas), murari (exploring), murari2 (finale), ranchandi (storm, Kamsa)
├── assets/tex/         CC0 PBR textures (Poly Haven) + water normal map
├── index.html              UI shell, manuscript-style HUD/CSS, import map
└── src/
    ├── game.js             boot, loop, interactions, orbs, combat, saving (orchestration only)
    ├── world.js            terrain heightfield, sky/water shaders, Gokul, forest, Govardhan, Mathura, colliders
    ├── painterly.js        post FX: MSAA, bloom, bokeh, dynamic resolution, optional Kuwahara oil-paint + ink
    ├── grass.js            infinite GPU grass (FluffyGrass-derived shading, 2 LODs)
    ├── water.js            reflective water + depth colour + foam + GPU ripple simulation
    ├── trees.js            recursive deciduous trees + pines, LOD, CPU frustum culling
    ├── textures.js         PBR texture loader / material helpers
    ├── character.js        optional GLB character loader (assets/krishna.glb)
    ├── characters.js       procedural rigged humanoids + blended pose animator (17 poses)
    ├── creatures.js        cows, peacocks, horses, chariot, Kaliya, shadow wraiths
    ├── player.js           controller (walk/run/double-leap/flight/water-walking) + orbit/cinematic camera
    ├── npcs.js             generic NPC system
    ├── story.js            data-driven chapter/quest engine (universe-agnostic)
    ├── fx.js               GPU-point particles, rings, lightning, warnings, ripples
    ├── audio.js            MP3 music manager (scene-based crossfades) + procedural Web Audio sound effects
    ├── ui.js               HUD, dialogue, title cards, verses, map
    ├── input.js            keyboard, mouse, touch
    └── content/
        └── krishna.js      CONTENT PACK: NPCs, lights, 7 chapters, hints, dialogue, chapter logic
```

**Adding a new universe (Shiva, Rama, Devi…):** write `content/<name>.js` with the same shape as `KRISHNA` (`npcs`, `lights`, `chapters[]` with `objectives`, `intro`/`outro`, `setup`/`update`/`marker`/`finish`/`reward`/`init`). The engine files don't change. Swap the pack in `game.js` (or add a universe picker).

### Rendering notes
- The painterly look comes from a 4-sector Kuwahara filter (radius 3 on High, 2 on Medium, off on Low), Sobel ink lines in indigo-brown, and a canvas-weave grain.
- The sky is a single shader: swirling brush strokes, twinkling haloed stars, a ringed moon, and storm and cosmic states.
- Water is a stylised stroke shader with fresnel, sun glint, and a poison mask around Kaliya's pool.
- Trees, grass (with wind in the vertex shader), flowers, rocks and lotuses are all instanced.
- Collision uses a spatial-grid of circles and boxes with step-up and standable tops, so you can land on rooftops, walls and the temple.

## Visual systems (realism update)

| System | File | Notes |
|---|---|---|
| GPU grass | `src/grass.js` | ~260k blades on High, 2 LODs, wraps around the camera, wind gusts, sun translucency, bends away from Krishna. Shading adapted from [FluffyGrass](https://github.com/thebenezer/FluffyGrass) (MIT, © 2023 Ebenezer) |
| Water | `src/water.js` | three.js `Water` planar reflections + depth colour, shore foam, and a GPU ripple simulation (ping-pong wave equation) that follows the player: footsteps and rain leave ripples |
| Trees | `src/trees.js` | Recursive curved TubeGeometry branches with leaf-card clusters, plus pines with needle sprays; near/far wood LOD |
| Sky | `src/world.js` | Physical sky + PMREM environment; domain-warped storm clouds lit by lightning; dusk "gloom" for Chapter V |
| Terrain | `src/world.js` | PBR splat (grass, dirt, rock, sand, paving) |
| Post | `src/painterly.js` | MSAA, bloom, drifting bokeh motes; optional Painterly look (Kuwahara + ink) |
| Wraiths | `src/creatures.js` | Lathe robe body, tendril crown, skeletal arms, merged fibre meshes |
| Map and hints | `src/ui.js` | Rotating minimap, J for step-by-step mission hints (auto after 75 s stuck), mission on the big map |
| Character | `src/character.js` | Drop a rigged `assets/krishna.glb` (clips idle/walk/run/jump/fly…) to replace the procedural figure |

Textures in `assets/tex/` are CC0 from [Poly Haven](https://polyhaven.com); `waternormals.jpg` is from the three.js examples (MIT).

## License

**Source-available, noncommercial.** Vraj Leela is licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE).

- ✅ Free to play, study, modify, share and contribute to, for personal, educational, research, religious, charitable and other **noncommercial** purposes
- ❌ **No commercial use**: you may not sell it, or use it or derivatives in a paid product or service, without written permission from the maintainer
- Third-party parts keep their own licenses: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)

Because commercial use is restricted, this is "source-available" rather than OSI "open source". Contributions are very welcome: see [CONTRIBUTING.md](CONTRIBUTING.md).

Required Notice: Copyright (c) 2026 sayout-de003 and the Vraj Leela contributors (https://github.com/sayout-de003/vrajlala)
