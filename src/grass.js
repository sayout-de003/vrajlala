// Infinite, camera-following GPU grass.
// Shading approach adapted from "FluffyGrass" by Ebenezer (MIT, https://github.com/thebenezer/FluffyGrass):
// base→tip colour gradient, noise-driven wind and tip variation, Lambert lighting with received shadows.
// Extended here with: world-fixed wrapping patches (no popping), two LOD layers, terrain height + coverage
// maps baked from the world, gusting wind field, sun translucency, and blades that bend away from the player.
import * as THREE from 'three';

function bladeGeometry(segs, taper = 0.85) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i < segs; i++) {
    const t = i / segs, w = 0.5 * Math.pow(1 - t, taper);
    pos.push(-w, t, 0, w, t, 0); uv.push(0, t, 1, t);
  }
  pos.push(0, 1, 0); uv.push(0.5, 1);
  for (let i = 0; i < segs - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const a = (segs - 1) * 2; idx.push(a, a + 1, segs * 2);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  g.setIndex(idx);
  return g;
}

function noiseTexture(size = 256) {
  const d = new Uint8Array(size * size * 4);
  const r = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const vn = (x, y, p) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const h = (a, b) => r(((a % p) + p) % p, ((b % p) + p) % p); return h(xi, yi) * (1 - u) * (1 - v) + h(xi + 1, yi) * u * (1 - v) + h(xi, yi + 1) * (1 - u) * v + h(xi + 1, yi + 1) * u * v; };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let s = 0, a = 0.5, f = 4;
    for (let o = 0; o < 4; o++) { s += a * vn(x / size * f, y / size * f, f); a *= 0.5; f *= 2; }
    const k = (y * size + x) * 4; d[k] = d[k + 1] = d[k + 2] = s * 255; d[k + 3] = 255;
    d[k + 1] = vn(x / size * 8 + 3, y / size * 8 + 7, 8) * 255;
  }
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

export function createGrass(scene, maps, quality = 'high') {
  const counts = { high: [150000, 90000], medium: [85000, 50000], low: [32000, 22000] }[quality] || [85000, 50000];
  const noise = noiseTexture();
  const shared = {
    uTime: { value: 0 }, uHeight: { value: maps.height }, uMask: { value: maps.mask }, uNoise: { value: noise },
    uCam: { value: new THREE.Vector2() }, uPlayer: { value: new THREE.Vector3(0, -99, 0) }, uWind: { value: new THREE.Vector2(0.8, 0.6).normalize() },
    uWindStr: { value: 1 }, uSunView: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color(1, 0.85, 0.6) }, uWorld: { value: maps.size },
    uDry: { value: 0 },
  };
  const layers = [];
  function layer(count, patch, segs, inner, far, width, height, seed) {
    const g = bladeGeometry(segs);
    const off = new Float32Array(count * 2), rnd = new Float32Array(count * 4);
    let s = seed; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < count; i++) { off[i * 2] = (R() - 0.5) * patch; off[i * 2 + 1] = (R() - 0.5) * patch; rnd[i * 4] = R(); rnd[i * 4 + 1] = R(); rnd[i * 4 + 2] = R(); rnd[i * 4 + 3] = R(); }
    g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 2));
    g.setAttribute('aRand', new THREE.InstancedBufferAttribute(rnd, 4));
    g.instanceCount = count;
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    const local = { uPatch: { value: patch }, uInner: { value: inner }, uFar: { value: far }, uBladeW: { value: width }, uBladeH: { value: height } };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, shared, local);
      sh.vertexShader = `
        uniform float uTime,uPatch,uInner,uFar,uBladeW,uBladeH,uWorld,uWindStr,uDry;
        uniform sampler2D uHeight,uMask,uNoise; uniform vec2 uCam,uWind; uniform vec3 uPlayer;
        attribute vec2 aOff; attribute vec4 aRand;
        varying vec3 vGrass; varying float vT;
      ` + sh.vertexShader
        .replace('#include <beginnormal_vertex>', `
          vec2 wp = uCam + mod(aOff - uCam + uPatch*.5, uPatch) - uPatch*.5;
          vec2 huv = (wp + uWorld*.5) / uWorld;
          float th = texture2D(uHeight, huv).r;
          vec4 mk = texture2D(uMask, huv);
          float dc = distance(wp, cameraPosition.xz);
          float nz = texture2D(uNoise, wp * .013).r;
          float cov = mk.a * smoothstep(uFar, uFar * .8, dc) * smoothstep(uInner - 5., uInner, dc);
          cov *= step(aRand.w * .85, cov + nz * .35);
          float hgt = uBladeH * (.55 + aRand.y * .75) * (.55 + nz * .9) * step(.02, cov) * min(1., cov * 2.5);
          float ang = aRand.x * 6.2832; float ca = cos(ang), sa = sin(ang);
          vec3 objectNormal = normalize(vec3(sa * .35, 1., ca * .35));
          float gust = texture2D(uNoise, wp * .006 - uWind * uTime * .045).r;
          float wave = sin(uTime * 1.9 + dot(wp, uWind) * .45 + aRand.z * 6.28) * .25 + (gust - .35) * 1.4;
          float bend = (aRand.z - .5) * .5 + wave * uWindStr;
          vec2 tp = wp - uPlayer.xz; float pd = length(tp);
          float push = smoothstep(1.7, .2, pd) * step(abs(uPlayer.y - th), 2.2);
          vT = position.y;
          vec3 tip = mix(vec3(.30,.52,.12), vec3(.58,.62,.22), uDry * .6 + nz * .25);
          // GodotGrass-inspired wildflower accents & wind-gust sheen
          float flower = step(0.965, aRand.w) * smoothstep(0.65, 1.0, position.y);
          tip = mix(tip, mix(vec3(.95,.78,.22), vec3(.95,.55,.65), step(0.5, aRand.x)), flower);
          vec3 base = vec3(.05,.12,.03);
          float gustTint = 0.88 + smoothstep(0.25, 0.85, gust) * 0.28;
          vGrass = mix(base, tip * (mk.rgb * 1.6 + .2), pow(position.y, .9)) * (.85 + aRand.y * .3) * gustTint;
        `)
        .replace('#include <begin_vertex>', `
          vec3 transformed = position;
          transformed.x *= uBladeW * (.7 + aRand.w * .6);
          transformed.y *= hgt;
          transformed.xz = vec2(transformed.x * ca, transformed.x * -sa);
          float t2 = position.y * position.y;
          vec2 dir = uWind * bend + (pd > .001 ? tp / pd : vec2(0.)) * push * 1.4;
          transformed.xz += dir * t2 * hgt;
          transformed.y -= length(dir) * length(dir) * t2 * hgt * .28;
          transformed += vec3(wp.x, th - .03, wp.y);
        `);
      sh.fragmentShader = `uniform vec3 uSunView,uSunCol; varying vec3 vGrass; varying float vT;\n` + sh.fragmentShader
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
        .replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( vGrass * mix(.45, 1., vT), 1. );')
        .replace('#include <opaque_fragment>', `
          vec3 Vd = normalize(vViewPosition);
          float sss = pow(max(dot(Vd, uSunView), 0.), 3.) * vT * vT;
          outgoingLight += vGrass * uSunCol * sss * 1.4;
          #include <opaque_fragment>`);
    };
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false; mesh.receiveShadow = true;
    scene.add(mesh); layers.push(mesh);
    return mesh;
  }
  layer(counts[0], 68, 4, 0, 33, 0.085, 0.75, 12345);
  layer(counts[1], 220, 1, 30, 105, 0.32, 0.85, 777);
  const sv = new THREE.Vector3();
  return {
    layers, uniforms: shared,
    setVisible(v) { layers.forEach((l) => (l.visible = v)); },
    update(t, camera, player, sunDir, wind = 1) {
      shared.uTime.value = t; shared.uWindStr.value = wind;
      shared.uCam.value.set(camera.position.x, camera.position.z);
      shared.uPlayer.value.copy(player);
      sv.copy(sunDir).transformDirection(camera.matrixWorldInverse).negate();
      shared.uSunView.value.copy(sv);
    },
  };
}
