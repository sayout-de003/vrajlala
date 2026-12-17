// Realistic river water: three.js Water (planar reflection, normal-mapped waves, sun glints)
// extended with depth-based colour/absorption, shoreline foam bands, shore transparency and the poison mask,
// plus an interactive GPU ripple simulation (ping-pong wave equation, after a "water ripples" pen) in a
// 48 m patch that follows the player: footsteps, rain and splashes leave real, refracting ripples.
import * as THREE from 'three';
import { Water } from 'three/addons/objects/Water.js';

const SIM = 256, SPAN = 48;
function rippleSim() {
  const opt = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
  let a = new THREE.WebGLRenderTarget(SIM, SIM, opt), b = new THREE.WebGLRenderTarget(SIM, SIM, opt);
  const U = { uPrev: { value: null }, uShift: { value: new THREE.Vector2() }, uDrops: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)) }, uTexel: { value: 1 / SIM } };
  const m = new THREE.ShaderMaterial({
    uniforms: U, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `
      uniform sampler2D uPrev; uniform vec2 uShift; uniform vec4 uDrops[8]; uniform float uTexel; varying vec2 vUv;
      void main(){
        vec2 uv = vUv + uShift;
        vec4 c = texture2D(uPrev, uv);
        float t = texture2D(uPrev, uv + vec2(0., uTexel)).r, b = texture2D(uPrev, uv - vec2(0., uTexel)).r;
        float l = texture2D(uPrev, uv - vec2(uTexel, 0.)).r, r = texture2D(uPrev, uv + vec2(uTexel, 0.)).r;
        float h = (t + b + l + r) * .5 - c.g;
        h *= .985;
        for (int i = 0; i < 8; i++) { vec4 d = uDrops[i]; if (d.w > 0.) h += d.w * smoothstep(d.z, 0., length((vUv - d.xy) * ${SIM}.)); }
        float edge = smoothstep(0., .06, vUv.x) * smoothstep(1., .94, vUv.x) * smoothstep(0., .06, vUv.y) * smoothstep(1., .94, vUv.y);
        if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) { h = 0.; c.r = 0.; }
        gl_FragColor = vec4(h * edge, c.r * edge, 0., 1.);
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), sc = new THREE.Scene(), cam = new THREE.Camera(); quad.frustumCulled = false; sc.add(quad);
  const origin = new THREE.Vector2(1e9, 1e9), drops = [];
  return {
    origin, get tex() { return a.texture; },
    drop(x, z, r = 2, s = 0.6) { if (drops.length < 8) drops.push([x, z, r, s]); },
    step(renderer, cx, cz) {
      const cell = SPAN / SIM, nx = Math.round(cx / cell) * cell, nz = Math.round(cz / cell) * cell;
      if (origin.x > 1e8) origin.set(nx, nz);
      U.uShift.value.set((nx - origin.x) / SPAN, (nz - origin.y) / SPAN); origin.set(nx, nz);
      for (let i = 0; i < 8; i++) { const d = drops[i]; if (d) U.uDrops.value[i].set((d[0] - nx) / SPAN + 0.5, (d[1] - nz) / SPAN + 0.5, d[2] / cell, d[3]); else U.uDrops.value[i].w = 0; }
      drops.length = 0;
      U.uPrev.value = a.texture;
      const prevT = renderer.getRenderTarget(), xr = renderer.xr.enabled; renderer.xr.enabled = false;
      renderer.setRenderTarget(b); renderer.render(sc, cam); renderer.setRenderTarget(prevT); renderer.xr.enabled = xr;
      const t = a; a = b; b = t;
    },
  };
}

export function createWater(scene, { normals, maps, sunDir, waterY, kaliya, quality }) {
  const sim = rippleSim();
  const segs = quality === 'high' ? 96 : quality === 'medium' ? 64 : 32;
  const geo = new THREE.PlaneGeometry(900, 900, segs, segs); geo.rotateX(-Math.PI / 2);
  const res = quality === 'high' ? 1024 : quality === 'medium' ? 512 : 256;
  const water = new Water(geo, {
    textureWidth: res, textureHeight: res, waterNormals: normals,
    sunDirection: sunDir.clone(), sunColor: 0xfff0d8, waterColor: 0x06222c, distortionScale: 2.2, fog: true, alpha: 1,
  });
  water.position.y = waterY;
  const U = water.material.uniforms;
  U.size.value = 1.6;
  Object.assign(U, {
    uHeight: { value: maps.height }, uWorld: { value: maps.size }, uWaterY: { value: waterY },
    uRip: { value: null }, uRipO: { value: new THREE.Vector2() }, uRipSpan: { value: SPAN },
    uPoison: { value: 1 }, uKaliya: { value: new THREE.Vector2(kaliya.x, kaliya.z) }, uStorm: { value: 0 }, uCosmic: { value: 0 },
  });
  // GodotOceanWaves-inspired multi-octave Gerstner swell displacement in vertex shader
  water.material.vertexShader = water.material.vertexShader
    .replace('uniform mat4 textureMatrix;', `uniform mat4 textureMatrix;
      uniform float time, uStorm;
      varying float vWaveCrest;`)
    .replace('vec4 worldPosition = modelMatrix * vec4( position, 1.0 );', `
      vec3 wp = (modelMatrix * vec4( position, 1.0 )).xyz;
      float amp = 0.08 + uStorm * 0.24;
      float w1 = sin(dot(wp.xz, vec2(0.14, 0.09)) + time * 1.45);
      float w2 = sin(dot(wp.xz, vec2(-0.11, 0.17)) + time * 1.92);
      float w3 = sin(dot(wp.xz, vec2(0.26, -0.19)) + time * 2.55);
      float disp = (w1 * 0.5 + w2 * 0.35 + w3 * 0.15) * amp;
      vWaveCrest = clamp((w1 * 0.5 + w2 * 0.35 + w3 * 0.15) * 0.5 + 0.5, 0.0, 1.0);
      vec3 displaced = position + vec3(0.0, disp, 0.0);
      vec4 worldPosition = modelMatrix * vec4( displaced, 1.0 );`)
    .replace('vec4 mvPosition =  modelViewMatrix * vec4( position, 1.0 );', 'vec4 mvPosition = modelViewMatrix * vec4( displaced, 1.0 );');
  const fs = water.material.fragmentShader;
  water.material.fragmentShader = fs
    .replace('uniform vec3 waterColor;', `uniform vec3 waterColor;
      uniform sampler2D uHeight, uRip; uniform float uWorld, uWaterY, uPoison, uStorm, uCosmic, uRipSpan; uniform vec2 uKaliya, uRipO;
      varying float vWaveCrest;`)
    .replace('vec3 surfaceNormal = normalize( noise.xzy * vec3( 1.5, 1.0, 1.5 ) );', `
      vec3 surfaceNormal = normalize( noise.xzy * vec3( 1.5, 1.0, 1.5 ) );
      vec2 ruv = (worldPosition.xz - uRipO) / uRipSpan + .5;
      float rmask = step(0., ruv.x) * step(ruv.x, 1.) * step(0., ruv.y) * step(ruv.y, 1.);
      float re = 1. / ${SIM}.;
      float rx = texture2D(uRip, ruv + vec2(re, 0.)).r - texture2D(uRip, ruv - vec2(re, 0.)).r;
      float rz = texture2D(uRip, ruv + vec2(0., re)).r - texture2D(uRip, ruv - vec2(0., re)).r;
      surfaceNormal = normalize(surfaceNormal + vec3(-rx, 0., -rz) * 3.5 * rmask);
      float ripLight = (abs(rx) + abs(rz)) * rmask;`)
    .replace('gl_FragColor = vec4( outgoingLight, alpha );', `
      vec2 huv = (worldPosition.xz + uWorld * .5) / uWorld;
      float depth = max(0., uWaterY - texture2D(uHeight, huv).r);
      vec3 shallow = vec3(.07, .19, .17), deep = vec3(.01, .045, .07);
      vec3 absorb = mix(shallow, deep, smoothstep(.0, 3.2, depth));
      outgoingLight = outgoingLight * .5 + absorb * .8;
      // Subsurface scattering through backlit wave crests
      vec3 viewDir = normalize(cameraPosition - worldPosition.xyz);
      float sss = pow(max(0.0, dot(viewDir, -sunDirection)), 4.0) * vWaveCrest * smoothstep(0.2, 2.5, depth);
      outgoingLight += vec3(0.06, 0.28, 0.24) * sss * (1.0 - uStorm * 0.6) * 0.9;
      float n1 = texture2D(normalSampler, worldPosition.xz * .045 + vec2(time * .015, time * .01)).g;
      float band = sin(depth * 22. - time * 1.6 + n1 * 6.);
      float foam = smoothstep(.45, 0., depth) * smoothstep(.55, .95, band * .5 + .5 + n1 * .4 - .2) * .7;
      foam += smoothstep(.12, 0., depth) * .6;
      // Open-water whitecap foam on steep crests (stronger in storm)
      float crestFoam = smoothstep(0.76 - uStorm * 0.22, 0.96, vWaveCrest + n1 * 0.22) * smoothstep(0.5, 2.0, depth) * (0.2 + uStorm * 0.65);
      foam += crestFoam;
      outgoingLight = mix(outgoingLight, vec3(.92, .95, .96), clamp(foam, 0., 1.) * .75);
      float k = uPoison * smoothstep(46., 20., length(worldPosition.xz - uKaliya));
      vec3 pz = mix(vec3(.09, .02, .10), vec3(.18, .30, .05), n1);
      outgoingLight = mix(outgoingLight, pz + outgoingLight * .25, k * .9);
      outgoingLight += vec3(.9, .95, 1.) * smoothstep(.02, .25, ripLight) * .18;
      outgoingLight *= 1. - uStorm * .45;
      outgoingLight = mix(outgoingLight, outgoingLight * vec3(.9, .6, 1.2), uCosmic * .5);
      gl_FragColor = vec4(outgoingLight, smoothstep(0., .35, depth) * .92 + .08);`);
  water.material.transparent = true;
  water.material.needsUpdate = true;
  scene.add(water);
  return {
    mesh: water, uniforms: U,
    hideInReflection: [], sim,
    update(dt, st, renderer, focus) {
      U.time.value += dt * 0.6;
      if (renderer && focus) {
        if (st.storm > 0.3) for (let i = 0; i < 3; i++) if (Math.random() < st.storm) sim.drop(focus.x + (Math.random() - 0.5) * SPAN, focus.z + (Math.random() - 0.5) * SPAN, 0.8, 0.25);
        sim.step(renderer, focus.x, focus.z); U.uRip.value = sim.tex; U.uRipO.value.copy(sim.origin);
      }
      U.uPoison.value = st.poison; U.uStorm.value = st.storm; U.uCosmic.value = st.cosmic;
      U.distortionScale.value = 2.2 + st.storm * 4;
    },
    wrapReflection(hide) {
      const orig = water.onBeforeRender;
      water.onBeforeRender = (r, s, c, ...rest) => {
        const v = hide.map((o) => o.visible); hide.forEach((o) => (o.visible = false));
        const au = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; // shadows were already rendered for this frame
        orig.call(water, r, s, c, ...rest);
        r.shadowMap.autoUpdate = au; hide.forEach((o, i) => (o.visible = v[i]));
      };
    },
  };
}
