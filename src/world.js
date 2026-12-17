// The painted land of Vraj: terrain, sky, water, villages, forest, Govardhan and Mathura.
import * as THREE from 'three';
import { clamp, lerp, smooth, rng, fbm, vnoise, canvasTex, glowTexture, nextFrame } from './util.js';
import { NOISE, FOG } from './shaders.js';
import { mat, goldMat } from './characters.js';
import { makeCow, makePeacock, makeKaliya, makeChariot } from './creatures.js';
import { pbr, boxGeo, TEX } from './textures.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { createGrass } from './grass.js';
import { createWater } from './water.js';
import { createTrees, leafCanopy } from './trees.js';

export const WATER_Y = -0.4;
export const P = {
  start: { x: 3, z: 12 }, village: { x: 0, z: 0 }, yashoda: { x: 5, z: -6 }, nandaHouse: { x: -9, z: -17 },
  banyan: { x: -24, z: 24 }, sudama: { x: -20, z: 20 }, goshala: { x: 44, z: 30 }, nanda: { x: 33, z: 21 },
  radha: { x: 74, z: 150 }, grove: { x: 80, z: 156 },
  shrine1: { x: 188, z: 118 }, shrine2: { x: 232, z: 228 }, shrine3: { x: 172, z: 282 }, lair: { x: 252, z: 166 },
  kaliya: { x: 118, z: -60 }, madhu: { x: 82, z: -68 },
  govardhan: { x: -185, z: 40 }, giriraj: { x: -128, z: 44 }, liftSpot: { x: -104, z: 40 },
  akrura: { x: 8, z: -50 }, mathura: { x: 0, z: -250 }, gate: { x: 0, z: -172 },
  temple: { x: 0, z: -250 }, altar: { x: 0, z: -227 }, arena: { x: 0, z: -282 }, palace: { x: 0, z: -312 }, ghat: { x: 100, z: 4 },
};
export const riverX = (z) => 120 + 22 * Math.sin(z / 70);
const PATHS = [[0, -8, 0, -172], [6, 4, 40, 27], [-8, 2, -104, 40], [8, 0, 100, 4], [50, 38, 80, 148], [10, -10, 82, -68], [0, -172, 0, -218]];
function segDist(px, pz, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az; const t = clamp(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz), 0, 1); return Math.hypot(px - ax - dx * t, pz - az - dz * t); }
export const pathDist = (x, z) => { let d = 1e9; for (const p of PATHS) d = Math.min(d, segDist(x, z, p[0], p[1], p[2], p[3])); return d; };
function flat(h, x, z, cx, cz, r, f, tgt) { const d = Math.hypot(x - cx, z - cz); return lerp(h, tgt, smooth(r + f, r, d)); }

export function terrainH(x, z) {
  let h = fbm(x * 0.006 + 3, z * 0.006 + 7) * 12 - 4 + fbm(x * 0.05, z * 0.05, 2) * 1.4;
  h = flat(h, x, z, 0, 0, 52, 28, 0.5);
  h = flat(h, x, z, P.goshala.x, P.goshala.z, 14, 10, 0.6);
  h = flat(h, x, z, P.mathura.x, P.mathura.z, 86, 30, 1.2);
  h = flat(h, x, z, P.grove.x, P.grove.z, 10, 10, 1.0);
  const dg = Math.hypot(x - P.govardhan.x, z - P.govardhan.z);
  if (dg < 95) { const t = 1 - dg / 95; h += 46 * Math.pow(smooth(0, 1, t), 1.4) * (0.75 + 0.5 * fbm(x * 0.03, z * 0.03, 3)); }
  h = flat(h, x, z, P.liftSpot.x, P.liftSpot.z, 14, 12, 1.4);
  const dr = Math.abs(x - riverX(z)); h = lerp(h, -3.2, smooth(17, 9, dr));
  const dk = Math.hypot(x - P.kaliya.x, z - P.kaliya.z); h = lerp(h, -3.6, smooth(36, 24, dk));
  const r = Math.hypot(x, z); h += smooth(320, 420, r) * 70 * (0.5 + 0.7 * fbm(x * 0.012, z * 0.012, 3));
  return h;
}
export const groundAt = (x, z) => Math.max(terrainH(x, z), WATER_Y);
export const isWater = (x, z) => terrainH(x, z) < WATER_Y;

const C = (h) => new THREE.Color(h);
const COL = {
  grassA: C(0x86ad48), grassB: C(0x3f7d3a), forest: C(0x2d6532), earth: C(0xcf9858), path: C(0xdba560), sand: C(0xd9b97c),
  bed: C(0x9c7d4e), rock: C(0x9b8456), rock2: C(0x75633f), pave: C(0xdcb387), pave2: C(0xb98e62), rim: C(0x8580b8), snow: C(0xf0e6f4),
};
export function colorAt(x, z, h, out) {
  const n = fbm(x * 0.08, z * 0.08, 2), n2 = vnoise(x * 0.6, z * 0.6);
  out.copy(COL.grassA).lerp(COL.grassB, smooth(0.35, 0.7, n));
  if (x > 45 && z > 50) out.lerp(COL.forest, 0.55);
  const dv = Math.hypot(x, z); out.lerp(COL.earth, smooth(50, 34, dv) * (0.75 + 0.25 * n));
  const pd = pathDist(x, z); out.lerp(COL.path, smooth(3.6, 2.2, pd) * 0.9);
  const dm = Math.hypot(x - P.mathura.x, z - P.mathura.z);
  if (dm < 84) { const tile = ((Math.floor(x / 4) + Math.floor(z / 4)) & 1) ? COL.pave : COL.pave2; out.lerp(tile, smooth(84, 76, dm) * 0.9); }
  if (h < 0.6) out.lerp(COL.sand, smooth(0.6, -0.2, h));
  if (h < -1) out.lerp(COL.bed, 0.7);
  const dg = Math.hypot(x - P.govardhan.x, z - P.govardhan.z);
  if (dg < 90 && h > 8) out.lerp(n > 0.5 ? COL.rock : COL.rock2, smooth(8, 26, h) * 0.75);
  const r = Math.hypot(x, z);
  if (r > 330 && h > 12) { out.lerp(COL.rim, smooth(12, 30, h)); out.lerp(COL.snow, smooth(48, 70, h)); }
  out.multiplyScalar(0.88 + 0.24 * n2);
  return out;
}

// PBR terrain blend weights: [grass, dirt, rock, sand], plus Mathura paving
export function splatAt(x, z, h) {
  const n = fbm(x * 0.05, z * 0.05, 2);
  let g = 1, d = 0, r = 0, s = 0;
  const dv = Math.hypot(x, z); d = Math.max(d, smooth(48, 30, dv) * (0.6 + 0.4 * n));
  d = Math.max(d, smooth(3.8, 2.0, pathDist(x, z)));
  if (Math.hypot(x - P.goshala.x, z - P.goshala.z) < 12) d = Math.max(d, 0.7);
  const dg = Math.hypot(x - P.govardhan.x, z - P.govardhan.z);
  if (dg < 92) r = smooth(9, 22, h) * (0.6 + 0.6 * n);
  if (Math.hypot(x, z) > 325) r = Math.max(r, smooth(10, 26, h));
  s = smooth(0.9, -0.1, h);
  g = Math.max(0, 1 - d - r - s);
  const t = g + d + r + s || 1;
  const pave = smooth(84, 78, Math.hypot(x - P.mathura.x, z - P.mathura.z));
  return [g / t, d / t, r / t, s / t, pave];
}

/* ---------------- colliders (spatial grid) ---------------- */
class Colliders {
  constructor() { this.cells = new Map(); this.size = 16; }
  key(ix, iz) { return ix * 4096 + iz; }
  add(c) {
    const ex = c.t === 0 ? c.r : c.hx, ez = c.t === 0 ? c.r : c.hz, s = this.size;
    for (let ix = Math.floor((c.x - ex - 1) / s); ix <= Math.floor((c.x + ex + 1) / s); ix++)
      for (let iz = Math.floor((c.z - ez - 1) / s); iz <= Math.floor((c.z + ez + 1) / s); iz++) {
        const k = this.key(ix, iz); let a = this.cells.get(k); if (!a) this.cells.set(k, (a = [])); a.push(c);
      }
    return c;
  }
  circle(x, z, r, top, stand = false) { return this.add({ t: 0, x, z, r, top, stand }); }
  box(x, z, hx, hz, top, stand = true) { return this.add({ t: 1, x, z, hx, hz, top, stand }); }
  resolve(pos, r = 0.45, stepUp = 1.25) {
    let g = groundAt(pos.x, pos.z);
    const a = this.cells.get(this.key(Math.floor(pos.x / this.size), Math.floor(pos.z / this.size)));
    if (!a) return g;
    for (const c of a) {
      if (c.off) continue;
      if (c.t === 0) {
        const dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz), R = c.r + r;
        if (d >= R) continue;
        if (c.stand && pos.y >= c.top - stepUp && d < c.r + r * 0.6) { if (c.top > g) g = c.top; continue; }
        if (pos.y >= c.top) continue;
        const k = R / (d || 1e-4); pos.x = c.x + dx * k; pos.z = c.z + dz * k;
      } else {
        const qx = clamp(pos.x, c.x - c.hx, c.x + c.hx), qz = clamp(pos.z, c.z - c.hz, c.z + c.hz);
        const dx = pos.x - qx, dz = pos.z - qz, d = Math.hypot(dx, dz);
        if (d >= r) continue;
        const inside = d === 0;
        if (c.stand && pos.y >= c.top - stepUp && (inside || d < r * 0.6)) { if (c.top > g) g = c.top; continue; }
        if (pos.y >= c.top) continue;
        if (inside) {
          const px = c.hx - Math.abs(pos.x - c.x), pz = c.hz - Math.abs(pos.z - c.z);
          if (px < pz) pos.x = c.x + Math.sign(pos.x - c.x || 1) * (c.hx + r); else pos.z = c.z + Math.sign(pos.z - c.z || 1) * (c.hz + r);
        } else { pos.x = qx + (dx / d) * r; pos.z = qz + (dz / d) * r; }
      }
    }
    return g;
  }
}

/* ---------------- painted textures ---------------- */
function hutTex(base, accent) {
  return canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.06})`; g.fillRect(Math.random() * w, Math.random() * h, 6, 2); }
    g.fillStyle = '#f6efe0';
    for (let x = 0; x < w; x += 16) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 8, h - 18); g.lineTo(x + 16, h); g.fill(); }
    g.fillRect(0, h - 24, w, 3); g.fillRect(0, 10, w, 3);
    for (let x = 8; x < w; x += 16) { g.beginPath(); g.arc(x, 20, 2.5, 0, 7); g.fill(); }
    g.strokeStyle = accent; g.lineWidth = 3;
    for (let x = 40; x < w; x += 128) {
      g.beginPath(); g.arc(x, 64, 16, 0, 7); g.stroke();
      for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; g.beginPath(); g.ellipse(x + Math.cos(a) * 22, 64 + Math.sin(a) * 22, 6, 3, a, 0, 7); g.stroke(); }
    }
  });
}
function thatchTex() {
  return canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = '#b4873e'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) { g.strokeStyle = Math.random() > 0.5 ? '#8a6128' : '#d3a85a'; g.beginPath(); const x = Math.random() * w; g.moveTo(x, 0); g.lineTo(x + Math.random() * 6 - 3, h); g.stroke(); }
    g.fillStyle = 'rgba(80,50,20,0.5)'; for (let y = 10; y < h; y += 14) g.fillRect(0, y, w, 2);
  });
}
function archTex() {
  const t = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,0.08)'; for (let i = 0; i < 500; i++) g.fillRect(Math.random() * w, Math.random() * h, 8, 2);
    g.fillStyle = 'rgba(60,20,10,0.18)'; g.fillRect(0, 0, w, 14); g.fillRect(0, 122, w, 8); g.fillRect(0, h - 14, w, 14);
    for (let row = 0; row < 2; row++) for (let i = 0; i < 4; i++) {
      const x = 18 + i * 62, y = 30 + row * 112;
      g.fillStyle = 'rgba(40,15,30,0.55)'; g.beginPath(); g.moveTo(x, y + 80); g.lineTo(x, y + 26); g.quadraticCurveTo(x + 22, y - 6, x + 44, y + 26); g.lineTo(x + 44, y + 80); g.fill();
      g.strokeStyle = 'rgba(255,250,235,0.9)'; g.lineWidth = 3; g.stroke();
    }
  });
  return t;
}
function ribTex() {
  const t = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) { g.fillStyle = 'rgba(90,40,20,0.25)'; g.fillRect(x, 0, 3, h); }
    for (let y = 0; y < h; y += 21) { g.fillStyle = 'rgba(90,40,20,0.22)'; g.fillRect(0, y, w, 4); g.fillStyle = 'rgba(255,240,200,0.5)'; g.fillRect(0, y + 4, w, 2); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 3);
  return t;
}
function potTex() {
  return canvasTex(128, 64, (g, w, h) => {
    g.fillStyle = '#b25a2e'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f5ead2'; g.fillRect(0, 26, w, 3); g.fillRect(0, 38, w, 3);
    for (let x = 4; x < w; x += 10) { g.beginPath(); g.arc(x, 33, 2.4, 0, 7); g.fill(); }
  });
}

/* ---------------- world builder ---------------- */
let _cg = null;
function canvasGlow() {
  if (_cg) return _cg;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 2, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); _cg = new THREE.CanvasTexture(c); return _cg;
}
export async function createWorld(scene, renderer, onProgress = () => {}, opts = {}) {
  const quality = opts.quality || 'high';
  const W = { colliders: new Colliders(), matkas: [], cows: [], peacocks: [], interactSpots: {}, updaters: [] };
  const col = W.colliders;
  const R = rng(7);
  const sunDir = new THREE.Vector3(-0.65, 0.42, 0.28).normalize();
  W.sunDir = sunDir;

  /* lights */
  const hemi = new THREE.HemisphereLight(0x9fb4d8, 0x6a5a3a, 0.35); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffd6a8, 3.2);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 300 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  W.sun = sun; W.hemi = hemi;
  const fogBase = new THREE.Color(0xc9b8a4), fogStorm = new THREE.Color(0x5a6070), fogCosmic = new THREE.Color(0x2a1a4a), fogGloom = new THREE.Color(0x3a3048);
  scene.fog = new THREE.FogExp2(fogBase.clone(), 0.0019);
  // physical sky (Preetham) for the realistic look + environment lighting
  const skyA = new Sky(); skyA.scale.setScalar(2000);
  const sU = skyA.material.uniforms;
  sU.turbidity.value = 5; sU.rayleigh.value = 1.7; sU.mieCoefficient.value = 0.006; sU.mieDirectionalG.value = 0.86; sU.sunPosition.value.copy(sunDir);
  skyA.material.uniforms.uGain = { value: 0.42 };
  skyA.material.fragmentShader = 'uniform float uGain;\n' + skyA.material.fragmentShader.replace('gl_FragColor = vec4( retColor, 1.0 );', 'gl_FragColor = vec4( retColor * uGain, 1.0 );');
  scene.add(skyA); W.skyA = skyA;
  {
    const envScene = new THREE.Scene(); const e = new Sky(); e.scale.setScalar(50);
    for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) e.material.uniforms[k].value = sU[k].value;
    e.material.uniforms.sunPosition.value.copy(sunDir);
    e.material.uniforms.uGain = { value: 0.42 }; e.material.fragmentShader = skyA.material.fragmentShader;
    const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x4a5a30 })); ground.position.y = -2;
    envScene.add(e, ground);
    const pm = new THREE.PMREMGenerator(renderer);
    W.envMap = pm.fromScene(envScene, 0.02, 0.1, 200).texture;
  }

  /* sky */
  const skyU = { uTime: { value: 0 }, uStorm: { value: 0 }, uCosmic: { value: 0 }, uSun: { value: sunDir }, uOver: { value: 0 }, uFlash: { value: 0 }, uGloom: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false, transparent: true,
    vertexShader: `varying vec3 vDir;void main(){vDir=position;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_Position.z=gl_Position.w;}`,
    fragmentShader: NOISE + `
      varying vec3 vDir;uniform float uTime,uStorm,uCosmic,uOver,uFlash,uGloom;uniform vec3 uSun;
      void main(){
        vec3 d=normalize(vDir);float h=d.y;
        vec3 zen=lin(vec3(.06,.08,.28)),mid=lin(vec3(.24,.27,.6)),hor=lin(vec3(.98,.63,.4));
        vec3 col=mix(hor,mid,smoothstep(-.02,.28,h));col=mix(col,zen,smoothstep(.28,.95,h));
        vec2 p=d.xz/(abs(d.y)+.35)*2.;
        float w=fbm(p*.8+vec2(uTime*.01,0.));
        vec2 q=p+vec2(sin(w*6.28+uTime*.05),cos(w*6.28))*.6;
        float s=fbm(q*1.5);
        float strokes=sin((q.x*2.+q.y*1.3)*10.+s*12.)*.5+.5;
        vec3 sw=mix(lin(vec3(.36,.46,.86)),lin(vec3(.98,.86,.55)),smoothstep(.55,.8,s));
        col=mix(col,sw,smoothstep(.45,.85,s)*.45*strokes*smoothstep(.04,.4,h));
        vec2 sp=vec2(atan(d.z,d.x)*34.,h*64.);vec2 cell=floor(sp);vec2 f=fract(sp)-.5;float r=hash(cell);
        float stars=0.;
        if(r>.92){float sz=(r-.92)*12.5;vec2 o=vec2(hash(cell+3.)-.5,hash(cell+7.)-.5)*.5;float dd=length(f-o);
          stars=smoothstep(.1*sz+.03,0.,dd)+smoothstep(.45*sz+.05,.0,dd)*.25;stars*=(.7+.3*sin(uTime*2.+r*50.));}
        col+=lin(vec3(1.,.93,.7))*stars*smoothstep(.06,.32,h)*1.8;
        vec3 md=normalize(vec3(.25,.42,-.87));float m=dot(d,md);
        col+=lin(vec3(1.,.96,.82))*smoothstep(.9986,.9991,m)*4.;
        col+=lin(vec3(1.,.9,.6))*(smoothstep(.006,0.,abs(m-.994))*.35+smoothstep(.006,0.,abs(m-.986))*.18+pow(max(m,0.),220.)*.8);
        float sd=max(dot(d,uSun),0.);col+=lin(vec3(1.,.7,.4))*(pow(sd,10.)*.7+pow(sd,200.)*2.);
        // Indra's storm: domain-warped, layered churning clouds (after a "storm clouds" pen)
        vec2 cp=p*.55;
        float n1=fbm(cp*1.5+vec2(uTime*.07,uTime*.02));
        vec2 wq=cp+vec2(fbm(cp*2.+vec2(uTime*.05,0.)),fbm(cp*2.+5.2-vec2(uTime*.04,0.)))*.9;
        float c1=fbm(wq*1.3-vec2(uTime*.05,0.)),c2=fbm(wq*2.7-vec2(uTime*.11,0.)),c3=fbm((wq*.8+.5)*1.6-vec2(uTime*.13,0.));
        float shade=c1*clamp(n1*1.7*(.75+.25*sin(uTime*1.3)),.25,1.6);
        shade+=shade*shade*1.6;shade-=(1.-clamp(c2*2.4,0.,1.))*.28;shade-=(1.-clamp(c3*2.4,0.,1.))*.14;
        vec3 st=mix(lin(vec3(.07,.075,.12)),lin(vec3(.42,.47,.58)),clamp(shade,0.,1.));
        st+=lin(vec3(.75,.8,1.))*uFlash*smoothstep(.25,.85,c1)*3.;
        col=mix(col,st,uStorm*.96);
        vec3 gl=mix(lin(vec3(.05,.03,.09)),lin(vec3(.32,.16,.3)),smoothstep(-.05,.3,h)*(1.-smoothstep(.3,.9,h))+c2*.25);
        col=mix(col,gl,uGloom*.9);
        vec3 cz=mix(lin(vec3(.04,.02,.14)),lin(vec3(.62,.16,.56)),fbm(q*.7+uTime*.03))+lin(vec3(.2,.4,.95))*pow(s,3.)*1.5;
        cz+=lin(vec3(1.,.9,.7))*stars*2.5;
        col=mix(col,cz,uCosmic);
        if(h<0.)col=mix(col,hor*.6,smoothstep(0.,-.2,h));
        gl_FragColor=vec4(col,uOver);
      }`,
  }));
  sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky);
  W.sky = sky;

  /* volumetric clouds (SunshineClouds2 / Sky3D inspired: multi-sample raymarched cumulus with Henyey-Greenstein silver lining) */
  const cloudU = { uTime: { value: 0 }, uSun: { value: sunDir }, uStorm: { value: 0 }, uGloom: { value: 0 }, uCosmic: { value: 0 }, uFlash: { value: 0 }, uOpacity: { value: 1 } };
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(1400, 32, 16), new THREE.ShaderMaterial({
    uniforms: cloudU, side: THREE.BackSide, depthWrite: false, fog: false, transparent: true,
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w * 0.9999; }`,
    fragmentShader: NOISE + `
      varying vec3 vDir;
      uniform float uTime, uStorm, uGloom, uCosmic, uFlash, uOpacity;
      uniform vec3 uSun;
      float cloudDensity(vec2 p, float cov) {
        vec2 drift = vec2(uTime * 0.012, uTime * 0.005);
        float base = fbm(p * 0.35 + drift);
        float detail = fbm(p * 1.15 - drift * 1.6);
        float d = base * 0.72 + detail * 0.28;
        return smoothstep(1.0 - cov, 1.0 - cov + 0.36, d);
      }
      void main() {
        vec3 d = normalize(vDir);
        if (d.y < 0.01) discard;
        float horiz = smoothstep(0.01, 0.22, d.y);
        vec2 uv = d.xz / (d.y + 0.16);
        float cov = mix(0.46, 0.86, max(uStorm, uGloom * 0.7));
        float dens = cloudDensity(uv, cov);
        if (dens < 0.01) discard;
        // Beer-Lambert self-shadowing along sun direction
        vec2 sunStep = (uSun.xz / (max(uSun.y, 0.15) + 0.16)) * 0.18;
        float dSun = cloudDensity(uv + sunStep, cov) * 0.65 + cloudDensity(uv + sunStep * 2.2, cov) * 0.35;
        float beer = exp(-dSun * 2.1);
        float cosTheta = dot(d, uSun);
        float g = 0.72;
        float hg = (1.0 - g * g) / (4.0 * 3.14159 * pow(max(0.05, 1.0 + g * g - 2.0 * g * cosTheta), 1.5));
        vec3 sunCol = mix(vec3(1.0, 0.86, 0.66), vec3(0.45, 0.5, 0.62), uStorm);
        vec3 ambCol = mix(vec3(0.48, 0.56, 0.72), vec3(0.14, 0.16, 0.24), max(uStorm, uGloom));
        vec3 lit = mix(ambCol, sunCol * (1.25 + clamp(hg, 0.0, 2.5) * 0.55), clamp(beer * 0.85 + 0.15, 0.0, 1.0));
        lit += vec3(0.75, 0.85, 1.0) * uFlash * (0.4 + dens * 0.9);
        float alpha = dens * horiz * uOpacity * (1.0 - uCosmic * 0.85) * mix(0.82, 0.96, uStorm);
        gl_FragColor = vec4(lit, clamp(alpha, 0.0, 0.95));
      }`,
  }));
  clouds.renderOrder = -1; clouds.frustumCulled = false; scene.add(clouds);
  W.clouds = clouds;
  onProgress(0.1, 'Stretching the canvas…'); await nextFrame();

  /* terrain */
  const S = 900, N = 300;
  const tg = new THREE.PlaneGeometry(S, S, N, N); tg.rotateX(-Math.PI / 2);
  const tp = tg.attributes.position, spl = new Float32Array(tp.count * 4), pav = new Float32Array(tp.count);
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i), z = tp.getZ(i), h = terrainH(x, z);
    tp.setY(i, h); const w = splatAt(x, z, h); spl.set(w.slice(0, 4), i * 4); pav[i] = w[4];
  }
  tg.setAttribute('splat', new THREE.BufferAttribute(spl, 4)); tg.setAttribute('pave', new THREE.BufferAttribute(pav, 1)); tg.computeVertexNormals();
  const tmat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 0.55 });
  const tset = ['leafy_grass', 'dirt_floor', 'rock_face', 'coast_sand_01', 'red_sandstone_pavement'];
  tmat.onBeforeCompile = (sh) => {
    tset.forEach((k, i) => { sh.uniforms['tC' + i] = { value: TEX[k].map }; sh.uniforms['tN' + i] = { value: TEX[k].normal }; });
    sh.vertexShader = 'attribute vec4 splat; attribute float pave; varying vec4 vSplat; varying float vPave; varying vec3 vWP; varying vec3 vWN;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vSplat = splat; vPave = pave; vWP = (modelMatrix * vec4(position, 1.)).xyz; vWN = normalize(mat3(modelMatrix) * normal);');
    sh.fragmentShader = 'uniform sampler2D tC0,tC1,tC2,tC3,tC4,tN0,tN1,tN2,tN3,tN4; varying vec4 vSplat; varying float vPave; varying vec3 vWP; varying vec3 vWN;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `
        vec2 uA = vWP.xz * .22, uB = vWP.xz * .047, uR = vWP.xz * .09, uP = vWP.xz * .125;
        // Terrain3D-inspired slope-based auto-rock + triplanar rock projection on steep cliffs
        float slope = smoothstep(0.28, 0.58, 1.0 - max(vWN.y, 0.0));
        vec4 W4 = vSplat;
        W4.z = max(W4.z, slope);
        float wsum = W4.x + W4.y + W4.z + W4.w + 1e-4;
        W4 /= wsum;
        vec3 cg = mix(texture2D(tC0, uA).rgb, texture2D(tC0, uB).rgb, .45);
        vec3 cd = mix(texture2D(tC1, uA).rgb, texture2D(tC1, uB).rgb, .4);
        vec3 triW = abs(vWN); triW = pow(triW, vec3(4.0)); triW /= (triW.x + triW.y + triW.z + 1e-4);
        vec3 cr = texture2D(tC2, vWP.zy * .09).rgb * triW.x + texture2D(tC2, uR).rgb * triW.y + texture2D(tC2, vWP.xy * .09).rgb * triW.z;
        vec3 cs = texture2D(tC3, uA).rgb, cp = texture2D(tC4, uP).rgb;
        float macro = 0.92 + 0.16 * sin(vWP.x * 0.031) * cos(vWP.z * 0.029);
        vec3 tcol = (cg * vec3(.8, .95, .7) * W4.x + cd * W4.y + cr * W4.z + cs * W4.w) * macro;
        tcol = mix(tcol, cp * vec3(1.05, .85, .75), vPave);
        diffuseColor.rgb *= tcol;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * (1. - W4.z * .14 - vPave * .22);')
      .replace('#include <normal_fragment_maps>', `
        vec3 nm = (texture2D(tN0, uA).xyz * W4.x + texture2D(tN1, uA).xyz * W4.y + texture2D(tN2, uR).xyz * W4.z + texture2D(tN3, uA).xyz * W4.w) * 2. - 1.;
        nm = mix(nm, texture2D(tN4, uP).xyz * 2. - 1., vPave);
        vec3 Tt = normalize((viewMatrix * vec4(1., 0., 0., 0.)).xyz); Tt = normalize(Tt - normal * dot(normal, Tt));
        vec3 Bt = cross(normal, Tt);
        normal = normalize(Tt * nm.x - Bt * nm.y + normal * max(nm.z, .2));`);
  };
  const terrain = new THREE.Mesh(tg, tmat);
  terrain.receiveShadow = true; scene.add(terrain);
  onProgress(0.3, 'Grinding the pigments…'); await nextFrame();


  /* ---------- Gokul village ---------- */
  const hutMats = [0xf2e2cc, 0xe8c9a6, 0xd9b48e, 0xf4ece0].map((c) => pbr('clay_plaster', { repeat: [5, 1.3], color: c }));
  const thatch = pbr('thatch_roof_angled', { repeat: [7, 2.2], color: 0xe8d8b8, normal: 1.4 });
  const wallG = new THREE.CylinderGeometry(3, 3.15, 2.8, 28, 1), roofG = new THREE.ConeGeometry(3.95, 3.2, 28, 3);
  const doorM = pbr('rough_wood', { repeat: [1, 1.5], color: 0x8a6a50 }), boxG = new THREE.BoxGeometry(1, 1, 1);
  function hut(x, z, s = 1, mi = 0) {
    const g = new THREE.Group(), h = terrainH(x, z);
    g.position.set(x, h, z); g.scale.setScalar(s); g.rotation.y = Math.atan2(-x, -z);
    const w = new THREE.Mesh(wallG, hutMats[mi % hutMats.length]); w.position.y = 1.4; w.castShadow = w.receiveShadow = true; g.add(w);
    const r = new THREE.Mesh(roofG, thatch); r.position.y = 4.3; r.castShadow = true; g.add(r);
    const d = new THREE.Mesh(boxG, doorM); d.scale.set(1.1, 1.9, 0.3); d.position.set(0, 0.95, 3.02); g.add(d);
    scene.add(g);
    col.circle(x, z, 3.2 * s, h + 2.8 * s + 1.6 * s, true);
  }
  const matkaSpots = [[12, 6, 0], [-14, 10, 1.2], [20, -12, 0.4], [-19, -28, 0.9], [28, -2, 1.6], [-31, -4, 0.2]];
  const potM = mat(0xffffff, { map: potTex(), r: 0.6 }), ropeM = mat(0xc2a272), poleM = mat(0x6e4325);
  const potG = new THREE.SphereGeometry(0.55, 16, 12), lidG = new THREE.CylinderGeometry(0.3, 0.36, 0.14, 12), poleG = new THREE.CylinderGeometry(0.12, 0.15, 6.2, 8), ropeG = new THREE.CylinderGeometry(0.03, 0.03, 1, 5);
  for (const [x, z, a] of matkaSpots) {
    const h = terrainH(x, z), g = new THREE.Group(); g.position.set(x, h, z); g.rotation.y = a; scene.add(g);
    for (const sx of [-3, 3]) { const p = new THREE.Mesh(poleG, poleM); p.position.set(sx, 3.1, 0); p.castShadow = true; g.add(p); col.circle(x + Math.cos(a) * sx, z - Math.sin(a) * sx, 0.3, h + 6.2); }
    const rope = new THREE.Mesh(ropeG, ropeM); rope.scale.y = 6; rope.rotation.z = Math.PI / 2; rope.position.y = 6; g.add(rope);
    const hang = new THREE.Mesh(ropeG, ropeM); hang.scale.y = 1.2; hang.position.y = 5.4; g.add(hang);
    const pot = new THREE.Group(); pot.position.y = 4.4; g.add(pot);
    const body = new THREE.Mesh(potG, potM); body.scale.set(1, 0.9, 1); body.castShadow = true; pot.add(body);
    const lid = new THREE.Mesh(lidG, mat(0xf7f0de)); lid.position.y = 0.5; pot.add(lid);
    const m = { pos: new THREE.Vector3(x, h + 4.4, z), pot, hang, broken: false, sway: Math.random() * 6 };
    m.break = () => { m.broken = true; pot.visible = false; hang.visible = false; };
    W.matkas.push(m);
  }
  // huts
  const huts = [];
  for (let tries = 0; tries < 600 && huts.length < 20; tries++) {
    const a = R() * Math.PI * 2, d = 15 + R() * 34, x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (pathDist(x, z) < 6.5) continue;
    if (huts.some((h) => Math.hypot(h[0] - x, h[1] - z) < 9.5)) continue;
    if (matkaSpots.some((m) => Math.hypot(m[0] - x, m[1] - z) < 7)) continue;
    if (Math.hypot(x - P.banyan.x, z - P.banyan.z) < 11 || Math.hypot(x - P.yashoda.x, z - P.yashoda.z) < 7 || Math.hypot(x - P.nandaHouse.x, z - P.nandaHouse.z) < 10 || Math.hypot(x - P.start.x, z - P.start.z) < 6) continue;
    huts.push([x, z]); hut(x, z, 0.85 + R() * 0.3, Math.floor(R() * 4));
  }
  W.huts = huts;
  hut(P.nandaHouse.x, P.nandaHouse.z, 1.55, 3);
  // tulsi shrine + churning pot near Yashoda
  {
    const h = terrainH(0, 2), g = new THREE.Group(); g.position.set(0, h, 2); scene.add(g);
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 1.4), mat(0xe8dcc0, { map: hutTex('#efe4cc', '#b8653a') })); base.position.y = 0.6; base.castShadow = true; g.add(base);
    for (let i = 0; i < 9; i++) { const l = new THREE.Mesh(new THREE.IcosahedronGeometry(0.25, 0), mat(0x2f7a2a)); l.position.set((R() - 0.5) * 0.6, 1.4 + R() * 0.6, (R() - 0.5) * 0.6); g.add(l); }
    col.box(0, 2, 0.7, 0.7, h + 1.2);
    const churn = new THREE.Mesh(new THREE.SphereGeometry(0.6, 14, 10), potM); churn.position.set(P.yashoda.x + 0.9, terrainH(P.yashoda.x, P.yashoda.z) + 0.5, P.yashoda.z + 0.5); churn.castShadow = true; scene.add(churn);
  }
  // banyan
  {
    const { x, z } = P.banyan, h = terrainH(x, z), g = new THREE.Group(); g.position.set(x, h, z); scene.add(g);
    const bark = pbr('bark_brown_02', { repeat: [3, 3], color: 0xb0a090, normal: 1.4 });
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.2, 8, 16), bark); tr.position.y = 4; tr.castShadow = true; g.add(tr);
    for (let i = 0; i < 14; i++) { const a = R() * 6.28, d = 2 + R() * 6; const r = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 8, 5), bark); r.position.set(Math.cos(a) * d, 4, Math.sin(a) * d); g.add(r); }
    for (let i = 0; i < 7; i++) { const a = R() * 6.28, d = R() * 5.5; const c = leafCanopy(4 + R() * 1.5, 2.2, 130, 2.6, 100 + i); c.position.set(Math.cos(a) * d, 9.5 + R() * 2, Math.sin(a) * d); g.add(c); }
    for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.6, 7, 8), bark); b.position.set(0, 8, 0); b.rotation.set(0.9, i * 1.05, 0, 'YXZ'); b.translateY(3); g.add(b); }
    col.circle(x, z, 2.2, h + 8);
  }
  // goshala
  {
    const { x, z } = P.goshala, h = terrainH(x, z), g = new THREE.Group(); g.position.set(x, h, z); scene.add(g);
    const wood = mat(0x7a5232), gap = Math.atan2(P.village.x - x, P.village.z - z);
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2; let da = Math.abs(((a - gap + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (da < 0.32) continue;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.6, 6), wood); p.position.set(Math.sin(a) * 10, 0.8, Math.cos(a) * 10); p.castShadow = true; g.add(p);
      col.circle(x + Math.sin(a) * 10, z + Math.cos(a) * 10, 0.55, h + 1.6);
    }
    const rail = new THREE.Mesh(new THREE.TorusGeometry(10, 0.07, 4, 64, Math.PI * 2 - 0.7), wood); rail.rotation.x = Math.PI / 2; rail.rotation.z = -gap + Math.PI / 2 + 0.35; rail.position.y = 1.3; g.add(rail);
    const shed = new THREE.Mesh(new THREE.BoxGeometry(9, 0.3, 5), thatch); shed.position.set(-1, 3.2, -6); shed.rotation.x = 0.15; shed.castShadow = true; g.add(shed);
    for (const [px, pz] of [[-5, -4], [3, -4], [-5, -8], [3, -8]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.4, 6), wood); p.position.set(px, 1.6, pz); g.add(p); }
    for (let i = 0; i < 5; i++) { const hay = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), mat(0xd9b45a)); hay.scale.y = 0.6; hay.position.set(-4 + i * 1.6, 0.4, -7); g.add(hay); }
  }
  // ghat steps
  {
    const { x, z } = P.ghat;
    for (let i = 0; i < 6; i++) {
      const top = 1.0 - i * 0.35, sx = x + i * 1.6;
      const b = new THREE.Mesh(boxG, mat(0xd8b88a, { r: 0.9 })); b.scale.set(1.6, 4, 14); b.position.set(sx, top - 2, z); b.receiveShadow = true; scene.add(b);
    }
    const shrine = new THREE.Group(); shrine.position.set(x - 3, terrainH(x - 3, z + 9), z + 9); scene.add(shrine);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 3, 8), mat(0xf0e4cc)); p.position.set(a * 1.2, 1.5, b * 1.2); shrine.add(p); }
    const dm = new THREE.Mesh(new THREE.SphereGeometry(1.7, 16, 8, 0, 6.29, 0, Math.PI / 2), mat(0xf0e4cc)); dm.position.y = 3; dm.castShadow = true; shrine.add(dm);
  }
  onProgress(0.42, 'Painting Gokul…'); await nextFrame();

  /* ---------- Mathura ---------- */
  const arch = archTex();
  const sandstone = pbr('red_sandstone_wall', { repeat: [1, 1], color: 0xe6987a });
  const city = new THREE.Group(); scene.add(city);
  const M0 = P.mathura, mh = 1.2;
  function boxAt(x, z, w, hgt, d, m, y0 = mh, stand = true, ry = 0) {
    const b = new THREE.Mesh(boxGeo(w, hgt, d, 3), m); b.position.set(x, y0 + hgt / 2, z); b.rotation.y = ry; b.castShadow = b.receiveShadow = true; city.add(b);
    if (ry === 0) col.box(x, z, w / 2, d / 2, y0 + hgt, stand);
    return b;
  }
  const domeG = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  function chhatri(x, y, z, s, m) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s); city.add(g);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.6, 6), m); p.position.set(a * 0.7, 0.8, b * 0.7); g.add(p); }
    const d = new THREE.Mesh(domeG, m); d.position.y = 1.6; d.scale.set(1.05, 0.9, 1.05); d.castShadow = true; g.add(d);
    const k = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.5, 8), goldMat()); k.position.y = 2.7; g.add(k);
  }
  // walls
  const wallM = pbr('red_sandstone_wall', { repeat: [1, 1], color: 0xd88a6c }), RW = 78, step = 0.06;
  const segG = boxGeo(RW * step + 0.3, 9, 2.6, 3), crG = boxGeo(1.6, 1.2, 2.8, 3), towerM = pbr('red_sandstone_wall', { repeat: [5, 4], color: 0xd88a6c });
  for (let a = 0; a < Math.PI * 2; a += step) {
    const da = Math.min(Math.abs(a), Math.abs(a - Math.PI * 2)); if (da < 0.1) continue;
    const x = M0.x + Math.sin(a) * RW, z = M0.z + Math.cos(a) * RW;
    const b = new THREE.Mesh(segG, wallM); b.position.set(x, mh + 4.5, z); b.rotation.y = a; b.castShadow = b.receiveShadow = true; city.add(b);
    const cr = new THREE.Mesh(crG, wallM); cr.position.set(x, mh + 9.6, z); cr.rotation.y = a; city.add(cr);
    col.circle(x, z, 2.4, mh + 9, true);
    if (Math.round(a / step) % 9 === 0) {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 13, 16), towerM); t.position.set(x, mh + 6.5, z); t.castShadow = true; city.add(t);
      const d = new THREE.Mesh(domeG, sandstone); d.scale.set(3.4, 2.6, 3.4); d.position.set(x, mh + 13, z); city.add(d);
      col.circle(x, z, 3.6, mh + 13, false);
    }
  }
  // gate
  for (const sx of [-9.5, 9.5]) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(4, 4.6, 16, 18), towerM); t.position.set(sx, mh + 8, P.gate.z); t.castShadow = true; city.add(t);
    const d = new THREE.Mesh(domeG, goldMat()); d.scale.set(3.6, 3.4, 3.6); d.position.set(sx, mh + 16, P.gate.z); city.add(d);
    col.circle(sx, P.gate.z, 4.4, mh + 16, false);
  }
  { const a = new THREE.Mesh(boxGeo(16, 3.5, 3.4, 3), wallM); a.position.set(0, mh + 12.5, P.gate.z); a.castShadow = true; city.add(a);
    const flagM = mat(0xe8742a, { side: THREE.DoubleSide });
    for (const sx of [-9.5, 9.5]) { const f = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.4), flagM); f.position.set(sx + 1.1, mh + 21.5, P.gate.z); city.add(f); const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4, 5), goldMat()); p.position.set(sx, mh + 20.5, P.gate.z); city.add(p); } }

  // temple (the landmark, like a steeple seen from everywhere)
  const tz = P.temple.z, marble = pbr('white_sandstone_bricks', { repeat: [7, 7], color: 0xf6dcc4 }), pink = pbr('white_sandstone_bricks', { repeat: [1, 1], color: 0xf0c4a4 });
  boxAt(0, tz + 2, 32, 3, 40, pink);
  for (let i = 0; i < 3; i++) boxAt(0, tz + 22 + 1 + (2 - i) * 2, 22, 1 + i, 2, pink);
  boxAt(0, tz, 14, 7, 14, pink, mh + 3);
  const prof = []; for (let i = 0; i <= 28; i++) { const t = i / 28; let r = 1.3 + 6.1 * Math.pow(1 - t, 0.78); r *= 1 + 0.035 * Math.cos(t * Math.PI * 18); prof.push(new THREE.Vector2(r, t * 27)); }
  const shik = new THREE.Mesh(new THREE.LatheGeometry(prof, 16), marble); shik.position.set(0, mh + 10, tz); shik.castShadow = true; city.add(shik);
  const amal = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.65, 10, 20), mat(0xe8b88a)); amal.rotation.x = Math.PI / 2; amal.position.set(0, mh + 37.6, tz); city.add(amal);
  const kal = new THREE.Group(); kal.position.set(0, mh + 38.4, tz); city.add(kal);
  { const g = goldMat(); const b = new THREE.Mesh(new THREE.SphereGeometry(0.9, 14, 10), g); b.position.y = 0.6; kal.add(b); const c = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.6, 10), g); c.position.y = 2; kal.add(c);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 5, 5), g); pole.position.y = 4; kal.add(pole);
    const flag = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -1.6, 0), new THREE.Vector3(3.2, -0.8, 0)]), mat(0xf07a20, { side: THREE.DoubleSide, e: 0x401800 }));
    flag.geometry.computeVertexNormals(); flag.position.y = 6.4; kal.add(flag); W.templeFlag = flag; }
  for (let i = 0; i < 4; i++) { const sm = new THREE.Mesh(new THREE.LatheGeometry(prof.map((v) => new THREE.Vector2(v.x * 0.32, v.y * 0.32)), 12), marble); sm.position.set((i % 2 ? 1 : -1) * 5.8, mh + 10, tz + (i < 2 ? 5.8 : -5.8)); city.add(sm); }
  // mandapa
  for (const sx of [-4.5, -1.5, 1.5, 4.5]) for (const zz of [tz + 9, tz + 14]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 6, 10), marble); p.position.set(sx, mh + 3 + 3, zz); p.castShadow = true; city.add(p); col.circle(sx, zz, 0.6, mh + 9); }
  boxAt(0, tz + 11.5, 12, 0.8, 8, pink, mh + 9);
  { const d = new THREE.Mesh(domeG, marble); d.scale.set(3.6, 3.4, 3.6); d.position.set(0, mh + 9.8, tz + 11.5); city.add(d); }
  // lamps around the platform (one per Jyoti)
  W.lamps = [];
  const flameM = new THREE.MeshBasicMaterial({ color: 0xffc35a }), cupM = mat(0xb25a2e);
  for (let i = 0; i < 24; i++) {
    const side = Math.floor(i / 6), u = ((i % 6) + 0.5) / 6;
    let x, z; if (side === 0) { x = -15 + u * 30; z = tz + 21.5; } else if (side === 1) { x = 15.5; z = tz + 21 - u * 40; } else if (side === 2) { x = 15 - u * 30; z = tz - 17.5; } else { x = -15.5; z = tz - 19 + u * 40; }
    if (side === 0 && Math.abs(x) < 11) { z = tz + 21.5; x = Math.sign(x || 1) * (11.5 + (i % 3)); }
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.18, 0.25, 10), cupM); cup.position.set(x, mh + 3.12, z); city.add(cup);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.5, 8), flameM); fl.position.set(x, mh + 3.5, z); fl.visible = false; city.add(fl);
    W.lamps.push(fl);
  }
  // great diya (altar)
  const altar = new THREE.Group(); altar.position.set(P.altar.x, mh + 3, P.altar.z); city.add(altar);
  { const g = goldMat(); for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(1.2 - i * 0.25, 1.35 - i * 0.25, 0.4, 16), g); c.position.y = 0.2 + i * 0.5; c.castShadow = true; altar.add(c); }
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 2.2, 10), g); stem.position.y = 2.6; altar.add(stem);
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.9, 16, 8, 0, 6.29, Math.PI / 2, Math.PI / 2), g); bowl.position.y = 3.9; altar.add(bowl); }
  const bigFlame = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.4, 12), new THREE.MeshBasicMaterial({ color: 0xffd27a })); bigFlame.position.y = 4.6; altar.add(bigFlame);
  col.circle(P.altar.x, P.altar.z, 1.3, mh + 3 + 4.2);
  W.altarFlame = bigFlame;
  // arena pillars
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; if (Math.abs(Math.sin(a)) < 0.3 && Math.cos(a) > 0) continue; const x = Math.sin(a) * 18, z = P.arena.z + Math.cos(a) * 18; const p = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.7, 7, 10), sandstone); p.position.set(x, mh + 3.5, z); p.castShadow = true; city.add(p); col.circle(x, z, 0.8, mh + 7); const f = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.8, 8), flameM); f.position.set(x, mh + 7.5, z); city.add(f); }
  { const d = new THREE.Mesh(new THREE.CircleGeometry(17, 40), pbr('dirt_floor', { repeat: [6, 6], color: 0xf0d8b0 })); d.rotation.x = -Math.PI / 2; d.position.set(0, mh + 0.03, P.arena.z); d.receiveShadow = true; city.add(d); }
  // palace
  const pz = P.palace.z;
  boxAt(0, pz, 64, 6, 22, sandstone);
  for (let i = 0; i < 5; i++) boxAt(0, pz + 12 + (4 - i) * 2, 18, 1.2 * (i + 1), 2, sandstone);
  boxAt(0, pz - 2, 44, 8, 14, sandstone, mh + 6);
  boxAt(0, pz - 3, 22, 5, 9, pink, mh + 14);
  { const d = new THREE.Mesh(domeG, goldMat()); d.scale.set(4.5, 4.2, 4.5); d.position.set(0, mh + 19, pz - 3); city.add(d); }
  for (const sx of [-26, -18, 18, 26]) chhatri(sx, mh + 6, pz + 8, 2.2, sandstone);
  for (const sx of [-19, 19]) chhatri(sx, mh + 14, pz - 2, 2.6, sandstone);
  // houses
  const houseMats = [0xf0c0b0, 0xf0d8a8, 0xf6f0e4, 0xb8c4e8, 0xeec8a8].map((c) => pbr('clay_plaster', { color: c }));
  for (let gx = -64; gx <= 64; gx += 13) for (let gz = -64; gz <= 64; gz += 13) {
    const x = M0.x + gx + (R() - 0.5) * 2, z = M0.z + gz + (R() - 0.5) * 2;
    if (Math.hypot(x - M0.x, z - M0.z) > 64) continue;
    if (Math.abs(x) < 11) continue;
    if (Math.abs(x) < 24 && z > tz - 26 && z < tz + 30) continue;
    if (Math.hypot(x - P.arena.x, z - P.arena.z) < 24) continue;
    if (z < pz + 16 && Math.abs(x) < 40) continue;
    if (z > P.gate.z - 16 && Math.abs(x) < 20) continue;
    const w = 7 + R() * 3, d = 7 + R() * 3, hh = 4 + R() * 6;
    boxAt(x, z, w, hh, d, houseMats[Math.floor(R() * houseMats.length)]);
    if (R() > 0.65) chhatri(x + (R() - 0.5) * 3, mh + hh, z + (R() - 0.5) * 3, 1.1, sandstone);
  }
  W.city = city;
  onProgress(0.58, 'Raising Mathura…'); await nextFrame();

  /* ---------- Govardhan: Giriraj ---------- */
  {
    const g = new THREE.Group();
    const geo = new THREE.IcosahedronGeometry(13, 3), pp = geo.attributes.position, gc = new Float32Array(pp.count * 3), c1 = new THREE.Color(0x4f8a3a), c2 = new THREE.Color(0x8a6e44), tmp = new THREE.Color();
    for (let i = 0; i < pp.count; i++) {
      let x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i);
      const n = 1 + (vnoise(x * 0.25 + 9, z * 0.25 + y * 0.2) - 0.5) * 0.45;
      y = y > 0 ? y * 0.75 * n : y * 0.55 * n; x *= n; z *= n; pp.setXYZ(i, x, y, z);
      tmp.copy(c2).lerp(c1, smooth(1, 5, y)); tmp.multiplyScalar(0.85 + vnoise(x, z) * 0.3);
      gc[i * 3] = tmp.r; gc[i * 3 + 1] = tmp.g; gc[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(gc, 3)); geo.computeVertexNormals();
    const rock = new THREE.Mesh(geo, (() => { const m = pbr('rock_face', { repeat: [3, 3] }); m.vertexColors = true; return m; })()); rock.castShadow = rock.receiveShadow = true; g.add(rock);
    const bark = pbr('bark_brown_02', { repeat: [1, 1] });
    for (let i = 0; i < 9; i++) { const a = R() * 6.28, d = R() * 7; const t = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 2.5, 6), bark); t.position.set(Math.cos(a) * d, 9.5, Math.sin(a) * d); g.add(t); const c = leafCanopy(1.6, 1.2, 26, 1.4, 300 + i); c.position.set(t.position.x, 11.3, t.position.z); g.add(c); }
    const { x, z } = P.giriraj, h = terrainH(x, z);
    g.position.set(x, h + 3, z); scene.add(g);
    W.giriraj = { group: g, home: g.position.clone(), collider: col.circle(x, z, 12, h + 3 + 9.5, true) };
  }
  // Kaliya (submerged until his chapter)
  W.kaliya = makeKaliya(); W.kaliya.root.position.set(P.kaliya.x, -22, P.kaliya.z); scene.add(W.kaliya.root);
  // Akrura's chariot
  { const ch = makeChariot(); ch.position.set(P.akrura.x + 4, terrainH(P.akrura.x + 4, P.akrura.z - 2), P.akrura.z - 2); ch.rotation.y = Math.PI; scene.add(ch); col.circle(P.akrura.x + 4, P.akrura.z - 2, 1.4, 99); col.circle(P.akrura.x + 4, P.akrura.z - 5.4, 1.3, 99); }
  // Radha's swing in the kadamba grove
  {
    const { x, z } = P.grove, h = terrainH(x, z), g = new THREE.Group(); g.position.set(x, h, z); scene.add(g);
    const wood = mat(0x6e4325), flower = mat(0xf2a22a, { e: 0x3a1800 });
    for (const sx of [-2.4, 2.4]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 5, 8), wood); p.position.set(sx, 2.5, 0); p.castShadow = true; g.add(p); }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 5.2, 8), wood); bar.rotation.z = Math.PI / 2; bar.position.y = 5; g.add(bar);
    const garland = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.1, 6, 30, Math.PI), flower); garland.position.y = 5; garland.rotation.z = Math.PI; g.add(garland);
    const swing = new THREE.Group(); swing.position.y = 5; g.add(swing);
    for (const sx of [-0.7, 0.7]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 3.6, 4), mat(0xd9b45a)); r.position.set(sx, -1.8, 0); swing.add(r); }
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.12, 0.6), mat(0xc4202e)); seat.position.y = -3.6; swing.add(seat);
    W.updaters.push((t) => { swing.rotation.x = Math.sin(t * 1.3) * 0.35; });
  }

  /* ---------- vegetation ---------- */
  const trees = [];
  function okTree(x, z) {
    const h = terrainH(x, z); if (h < 0.4) return false;
    if (Math.hypot(x, z) < 54 || Math.hypot(x - M0.x, z - M0.z) < 92 || pathDist(x, z) < 5) return false;
    if (Math.abs(x - riverX(z)) < 15 || Math.hypot(x - P.kaliya.x, z - P.kaliya.z) < 32) return false;
    if (Math.hypot(x - P.goshala.x, z - P.goshala.z) < 16 || Math.hypot(x - P.grove.x, z - P.grove.z) < 9) return false;
    if (Math.hypot(x - P.giriraj.x, z - P.giriraj.z) < 18 || Math.hypot(x - P.liftSpot.x, z - P.liftSpot.z) < 20 || Math.hypot(x, z) > 360) return false;
    if (Math.hypot(x - P.madhu.x, z - P.madhu.z) < 8 || Math.hypot(x - P.akrura.x, z - P.akrura.z) < 10) return false;
    for (const k of ['shrine1', 'shrine2', 'shrine3']) if (Math.hypot(x - P[k].x, z - P[k].z) < 9) return false;
    if (Math.hypot(x - P.lair.x, z - P.lair.z) < 24) return false;
    return true;
  }
  for (let i = 0; i < 2600 && trees.length < 460; i++) { const x = 50 + R() * 240, z = 55 + R() * 270; if (okTree(x, z)) trees.push([x, z, 0.8 + R() * 0.6]); }
  for (let i = 0; i < 4000 && trees.length < 820; i++) { const x = (R() - 0.5) * 700, z = (R() - 0.5) * 700; if (okTree(x, z) && fbm(x * 0.01, z * 0.01, 2) > 0.45) trees.push([x, z, 0.7 + R() * 0.7]); }
  for (const [x, z] of [[-12, 54], [22, 52], [-40, 30], [40, -40]]) trees.push([x, z, 1.1]);
  const windU = { value: 0 };
  const pines = [];
  for (let i = 0; i < 5000 && pines.length < 280; i++) {
    const x = (R() - 0.5) * 760, z = (R() - 0.5) * 760, dg = Math.hypot(x - P.govardhan.x, z - P.govardhan.z), dr = Math.hypot(x, z);
    if (!((dg > 34 && dg < 150) || (dr > 300 && dr < 375))) continue;
    if (Math.hypot(x - P.giriraj.x, z - P.giriraj.z) < 20 || Math.hypot(x - P.liftSpot.x, z - P.liftSpot.z) < 24 || pathDist(x, z) < 6) continue;
    if (Math.hypot(x - M0.x, z - M0.z) < 95 || terrainH(x, z) < 0.6 || Math.abs(x - riverX(z)) < 16) continue;
    pines.push([x, z, 0.8 + R() * 0.5]);
  }
  W.treeSys = createTrees(scene, trees, terrainH, { time: windU, pines });
  pines.forEach(([x, z, s]) => col.circle(x, z, 0.5 * s, terrainH(x, z) + 3 * s));
  const dm = new THREE.Object3D();
  trees.forEach(([x, z, s]) => col.circle(x, z, 0.6 * s, terrainH(x, z) + 4 * s));
  W.trees = trees;

  // wildflowers
  const FN = 2600, fl = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.09, 0), mat(0xffffff, { r: 0.7 }), FN);
  const fcols = [0xf2a0c0, 0xffd34a, 0xffffff, 0xf07a2a, 0xc070e0].map((c) => new THREE.Color(c));
  let fn = 0;
  for (let i = 0; i < FN * 6 && fn < FN; i++) {
    const x = (R() - 0.5) * 600, z = (R() - 0.5) * 600, h = terrainH(x, z);
    if (h < 0.5 || Math.hypot(x, z) < 26 || Math.hypot(x - M0.x, z - M0.z) < 86 || pathDist(x, z) < 3 || h > 20) continue;
    dm.position.set(x, h + 0.35 + R() * 0.25, z); dm.scale.setScalar(0.7 + R() * 0.8); dm.updateMatrix(); fl.setMatrixAt(fn, dm.matrix); fl.setColorAt(fn, fcols[Math.floor(R() * 5)]); fn++;
  }
  fl.count = fn; scene.add(fl);
  // rocks on govardhan
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 1), pbr('rock_face', { repeat: [1, 1], color: 0xc8b8a0 }), 140);
  for (let i = 0; i < 140; i++) { const a = R() * 6.28, d = 10 + R() * 70, x = P.govardhan.x + Math.cos(a) * d, z = P.govardhan.z + Math.sin(a) * d; dm.position.set(x, terrainH(x, z), z); dm.scale.setScalar(0.8 + R() * 2.4); dm.rotation.set(R() * 3, R() * 3, R() * 3); dm.updateMatrix(); rocks.setMatrixAt(i, dm.matrix); }
  rocks.castShadow = true; scene.add(rocks);
  onProgress(0.75, 'Planting the kadamba forest…'); await nextFrame();

  /* baked maps: terrain height (for GPU grass/water) + grass coverage & tint */
  {
    const N = 512, SZ = 900, hd = new Uint16Array(N * N), md = new Uint8Array(N * N * 4);
    const huts = (W.huts || []).concat([[P.nandaHouse.x, P.nandaHouse.z]]);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i + 0.5) / N * SZ - SZ / 2, z = (j + 0.5) / N * SZ - SZ / 2, h = terrainH(x, z), k = j * N + i;
      hd[k] = THREE.DataUtils.toHalfFloat(h);
      let c = smooth(0.25, 0.9, h);
      c *= smooth(2.0, 3.6, pathDist(x, z));
      const dv = Math.hypot(x, z); c *= smooth(30, 48, dv);
      c *= smooth(80, 90, Math.hypot(x - P.mathura.x, z - P.mathura.z));
      if (Math.hypot(x - P.goshala.x, z - P.goshala.z) < 11) c *= 0.3;
      c *= smooth(24, 14, h > 14 ? h : 0) || (h > 14 ? 0.15 : 1);
      if (Math.hypot(x, z) > 330) c *= smooth(18, 6, h);
      for (const [hx, hz] of huts) if (Math.abs(hx - x) < 6 && Math.abs(hz - z) < 6 && Math.hypot(hx - x, hz - z) < 4.2) c = 0;
      if (Math.hypot(x - P.banyan.x, z - P.banyan.z) < 3) c = 0;
      if (Math.hypot(x - P.giriraj.x, z - P.giriraj.z) < 12) c = 0;
      const n = fbm(x * 0.02, z * 0.02, 2), forest = x > 45 && z > 50 ? 1 : 0;
      const tr = 0.5 + (n - 0.5) * 0.35 - forest * 0.08 + smooth(6, 2.5, pathDist(x, z)) * 0.12;
      md[k * 4] = clamp(tr * 1.05, 0, 1) * 255; md[k * 4 + 1] = clamp(tr, 0, 1) * 255; md[k * 4 + 2] = clamp(tr * 0.7, 0, 1) * 255; md[k * 4 + 3] = clamp(c, 0, 1) * 255;
    }
    const height = new THREE.DataTexture(hd, N, N, THREE.RedFormat, THREE.HalfFloatType); height.magFilter = height.minFilter = THREE.LinearFilter; height.needsUpdate = true;
    const mask = new THREE.DataTexture(md, N, N, THREE.RGBAFormat); mask.magFilter = mask.minFilter = THREE.LinearFilter; mask.needsUpdate = true;
    W.maps = { height, mask, size: SZ };
  }
  W.grass = createGrass(scene, W.maps, quality);
  W.water = createWater(scene, { normals: TEX.water, maps: W.maps, sunDir, waterY: WATER_Y, kaliya: P.kaliya, quality });
  W.water.wrapReflection([...W.grass.layers, ...W.treeSys.far]);
  onProgress(0.82, 'Filling the Yamuna…'); await nextFrame();

  /* lotuses */
  const padG = new THREE.CylinderGeometry(0.8, 0.8, 0.04, 12), lotusG = new THREE.ConeGeometry(0.32, 0.55, 7, 1, true);
  const padM = mat(0x2f7a3a), lotusM = mat(0xf29bbf, { e: 0x401020, side: THREE.DoubleSide });
  const LN = 320, pads = new THREE.InstancedMesh(padG, padM, LN), lot = new THREE.InstancedMesh(lotusG, lotusM, LN);
  let ln = 0;
  for (let i = 0; i < 6000 && ln < LN; i++) {
    const z = (R() - 0.5) * 700, x = riverX(z) + (R() - 0.5) * 22;
    if (terrainH(x, z) > -1.2 || Math.hypot(x - P.kaliya.x, z - P.kaliya.z) < 40) continue;
    dm.position.set(x, WATER_Y + 0.03, z); dm.scale.setScalar(0.7 + R() * 0.6); dm.rotation.set(0, R() * 6, 0); dm.updateMatrix(); pads.setMatrixAt(ln, dm.matrix);
    dm.position.y = WATER_Y + 0.3; dm.rotation.set(Math.PI, 0, 0); dm.updateMatrix(); lot.setMatrixAt(ln, dm.matrix); ln++;
  }
  pads.count = lot.count = ln; scene.add(pads, lot);
  // pool lotuses bloom only after Kaliya leaves
  const PL = 70, poolPads = new THREE.InstancedMesh(padG, padM, PL), poolLot = new THREE.InstancedMesh(lotusG, lotusM, PL), poolPos = [];
  for (let i = 0; i < PL; i++) { const a = R() * 6.28, d = 4 + R() * 20; poolPos.push([P.kaliya.x + Math.cos(a) * d, P.kaliya.z + Math.sin(a) * d, 0.7 + R() * 0.6]); }
  scene.add(poolPads, poolLot);
  W.setBloom = (b) => {
    poolPos.forEach(([x, z, s], i) => {
      const k = Math.max(0.0001, smooth(i / PL * 0.6, i / PL * 0.6 + 0.4, b));
      dm.position.set(x, WATER_Y + 0.03, z); dm.rotation.set(0, i, 0); dm.scale.setScalar(s * k); dm.updateMatrix(); poolPads.setMatrixAt(i, dm.matrix);
      dm.position.y = WATER_Y + 0.3; dm.rotation.set(Math.PI, 0, 0); dm.updateMatrix(); poolLot.setMatrixAt(i, dm.matrix);
    });
    poolPads.instanceMatrix.needsUpdate = poolLot.instanceMatrix.needsUpdate = true;
  };
  W.setBloom(0);

  /* peacocks */
  for (let i = 0; i < 9; i++) {
    let x, z; for (let k = 0; k < 50; k++) { x = 60 + R() * 200; z = 60 + R() * 240; if (okTree(x, z)) break; }
    const p = makePeacock(); p.root.position.set(x, terrainH(x, z), z); p.root.rotation.y = R() * 6; scene.add(p.root); W.peacocks.push(p);
  }
  for (const [x, z] of [[-6, 18], [16, 26], [-36, 14]]) { const p = makePeacock(); p.root.position.set(x, terrainH(x, z), z); p.root.rotation.y = R() * 6; scene.add(p.root); W.peacocks.push(p); }

  /* fireflies / divine motes */
  {
    const n = 900, pos = new Float32Array(n * 3), ph = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const forest = i < 600; const x = forest ? 50 + R() * 240 : (R() - 0.5) * 140, z = forest ? 55 + R() * 270 : (R() - 0.5) * 140;
      pos[i * 3] = x; pos[i * 3 + 1] = terrainH(x, z) + 0.5 + R() * 4; pos[i * 3 + 2] = z; ph[i] = R() * 100;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('ph', new THREE.BufferAttribute(ph, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uMap: { value: glowTexture() } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float ph;uniform float uTime;varying float vA;void main(){vec3 p=position;p.x+=sin(uTime*.5+ph)*1.5;p.y+=sin(uTime*.8+ph*2.)*.6;p.z+=cos(uTime*.4+ph)*1.5;vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;vA=.5+.5*sin(uTime*2.+ph*7.);gl_PointSize=(60./-mv.z)*(.6+vA);}`,
      fragmentShader: `uniform sampler2D uMap;varying float vA;void main(){vec4 t=texture2D(uMap,gl_PointCoord);gl_FragColor=vec4(vec3(1.4,1.1,.5)*t.a*vA,t.a*vA);}`,
    });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts); W.flies = m;
  }

  /* rain */
  const RN = 2600, rainPos = new Float32Array(RN * 6), rain = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xaab4d0, transparent: true, opacity: 0.55 }));
  rain.geometry.setAttribute('position', new THREE.BufferAttribute(rainPos, 3)); rain.frustumCulled = false; rain.visible = false; scene.add(rain);
  const drops = []; for (let i = 0; i < RN; i++) drops.push([(R() - 0.5) * 80, R() * 40, (R() - 0.5) * 80]);
  W.shelter = null;

  /* rainbow */
  const rainbow = new THREE.Group(); rainbow.position.set(-150, 0, -40); rainbow.rotation.y = 0.9; scene.add(rainbow);
  [0xff4040, 0xff9a30, 0xffe040, 0x50d050, 0x40a0ff, 0x5050d0, 0xa050d0].forEach((c, i) => {
    const r = new THREE.Mesh(new THREE.TorusGeometry(150 - i * 3, 1.5, 6, 80, Math.PI), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    rainbow.add(r);
  });
  W.rainbow = rainbow;

  /* quest beacon */
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 160, 12, 1, true), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uFade: { value: 1 } },
    vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 vUv;uniform float uTime,uFade;void main(){float a=(1.-vUv.y)*(1.-vUv.y)*.75*(.12+.88*uFade);a*=.6+.4*sin(vUv.y*80.-uTime*4.);gl_FragColor=vec4(vec3(1.,.75,.3)*a,a);}`,
  }));
  beacon.geometry.translate(0, 80, 0); beacon.frustumCulled = false; scene.add(beacon); W.beacon = beacon;

  /* ---------- forest shrines + Trinavarta's stone circle (Chapter V) ---------- */
  {
    const stone = pbr('rock_face', { repeat: [1, 1], color: 0xb8b0a0 }), flameTex = W._glow || null;
    W.shrines = ['shrine1', 'shrine2', 'shrine3'].map((k) => {
      const { x, z } = P[k], h = terrainH(x, z), g = new THREE.Group(); g.position.set(x, h, z); scene.add(g);
      const base = new THREE.Mesh(boxGeo(4, 0.6, 4, 2), stone); base.position.y = 0.2; base.castShadow = base.receiveShadow = true; g.add(base);
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 2.2, 10), stone); pil.position.y = 1.6; pil.castShadow = true; g.add(pil);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.35, 0.4, 14), stone); bowl.position.y = 2.9; bowl.castShadow = true; g.add(bowl);
      for (let i = 0; i < 4; i++) { const p = new THREE.Mesh(boxGeo(0.5, 1.4, 0.5, 2), stone); p.position.set(Math.cos(i * 1.57 + 0.78) * 2.2, 0.9, Math.sin(i * 1.57 + 0.78) * 2.2); p.rotation.y = i; p.castShadow = true; g.add(p); }
      const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasGlow(), color: 0xffb040, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); fl.position.y = 3.6; fl.scale.set(2.4, 3.2, 1); fl.visible = false; g.add(fl);
      const smoke = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasGlow(), color: 0x2a0a40, transparent: true, depthWrite: false, opacity: 0.85 })); smoke.position.y = 3.8; smoke.scale.set(5, 6, 1); g.add(smoke);
      col.box(x, z, 2, 2, h + 0.5, true); col.circle(x, z, 0.5, h + 3.1);
      const s = { pos: new THREE.Vector3(x, h, z), lit: false, setLit(v) { s.lit = v; fl.visible = v; smoke.visible = !v; } };
      W.updaters.push((t) => { if (s.lit) fl.scale.set(2.4 + Math.sin(t * 9 + x) * 0.15, 3.2 + Math.sin(t * 11 + z) * 0.25, 1); else smoke.material.rotation = t * 0.3; });
      return s;
    });
    const { x: lx, z: lz } = P.lair, lh = terrainH(lx, lz);
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2, x = lx + Math.cos(a) * 17, z = lz + Math.sin(a) * 17, hh = 4 + R() * 2.5;
      const m = new THREE.Mesh(boxGeo(1.6, hh, 1.1, 2), stone); m.position.set(x, terrainH(x, z) + hh / 2 - 0.3, z); m.rotation.set((R() - 0.5) * 0.15, -a, (R() - 0.5) * 0.15); m.castShadow = m.receiveShadow = true; scene.add(m);
      col.box(x, z, 0.8, 0.8, terrainH(x, z) + hh, false);
    }
    W.lairY = lh;
  }

  /* ---------- falling petal showers (shadow-casting particles, after a "snowy room" pen) ---------- */
  {
    const PN = 500, pg = new THREE.PlaneGeometry(0.22, 0.16); pg.translate(0, 0, 0);
    const pm = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6, emissive: 0x401808, emissiveIntensity: 0.4 });
    const petals = new THREE.InstancedMesh(pg, pm, PN); petals.castShadow = true; petals.frustumCulled = false; petals.count = 0;
    const pcols = [0xffb3c8, 0xffd36a, 0xff8a3a, 0xfff2e0, 0xf07aa8].map((c) => new THREE.Color(c));
    const pd = Array.from({ length: PN }, (_, i) => { petals.setColorAt(i, pcols[i % pcols.length]); return { x: (R() - 0.5) * 50, y: R() * 24, z: (R() - 0.5) * 50, vy: 1.1 + R() * 1.2, ph: R() * 6.28, sp: 1 + R() * 2 }; });
    scene.add(petals);
    let inten = 0, intenT = 0; const pdm = new THREE.Object3D();
    W.petals = { set(v) { intenT = v; } };
    W.updaters.push((t, dt) => {
      inten += (intenT - inten) * Math.min(1, dt * 0.8);
      const n = Math.floor(PN * inten); petals.count = n; if (!n) return;
      const c = W._focus || { x: 0, y: 0, z: 0 };
      for (let i = 0; i < n; i++) {
        const p = pd[i]; p.y -= p.vy * dt; if (p.y < -1) { p.y = 22 + R() * 4; p.x = (R() - 0.5) * 50; p.z = (R() - 0.5) * 50; }
        const x = c.x + p.x + Math.sin(t * p.sp + p.ph) * 1.2, z = c.z + p.z + Math.cos(t * p.sp * 0.7 + p.ph) * 1.2;
        pdm.position.set(x, groundAt(x, z) + p.y, z); pdm.rotation.set(t * p.sp + p.ph, t * 0.7 * p.sp, p.ph); pdm.updateMatrix(); petals.setMatrixAt(i, pdm.matrix);
      }
      petals.instanceMatrix.needsUpdate = true;
    });
  }

  /* ---------- state + updates ---------- */
  const st = { gloom: 0, gloomT: 0, storm: 0, stormT: 0, cosmic: 0, cosmicT: 0, poison: 1, poisonT: 1, bloom: 0, bloomT: 0, rainbow: 0, rainbowT: 0, flash: 0, lit: 0 };
  W.state = st;
  W.setStorm = (v) => { st.stormT = v; };
  W.setCosmic = (v) => { st.cosmicT = v; };
  W.setGloom = (v) => { st.gloomT = v; };
  W.setPoison = (v, instant) => { st.poisonT = v; if (instant) st.poison = v; };
  W.setBloomT = (v, instant) => { st.bloomT = v; if (instant) { st.bloom = v; W.setBloom(v); } };
  W.setRainbow = (v) => { st.rainbowT = v; };
  W.flash = (v = 1) => { st.flash = Math.max(st.flash, v); };
  W.setLit = (n) => { st.lit = n; W.lamps.forEach((l, i) => (l.visible = i < n)); };
  W.collide = (pos, r, step) => col.resolve(pos, r, step);

  W.update = (t, dt, camPos, focus) => {
    W._focus = focus;
    skyU.uTime.value = t; cloudU.uTime.value = t; windU.value = t; W.water.update(dt, st, renderer, focus); W.flies.uniforms.uTime.value = t; beacon.material.uniforms.uTime.value = t;
    const k = 1 - Math.exp(-dt * 0.8);
    st.storm += (st.stormT - st.storm) * k; st.gloom += (st.gloomT - st.gloom) * k * 0.7; st.cosmic += (st.cosmicT - st.cosmic) * k * 0.8;
    st.poison += (st.poisonT - st.poison) * k * 0.7; st.rainbow += (st.rainbowT - st.rainbow) * k * 0.6;
    if (Math.abs(st.bloom - st.bloomT) > 0.002) { st.bloom += (st.bloomT - st.bloom) * k * 0.6; W.setBloom(st.bloom); }
    st.flash = Math.max(0, st.flash - dt * 3);
    skyU.uStorm.value = st.storm; skyU.uCosmic.value = st.cosmic; skyU.uOver.value = W.painterly ? 1 : Math.min(1, Math.max(st.storm, st.cosmic, st.gloom) * 1.1); skyU.uFlash.value = st.flash; skyU.uGloom.value = st.gloom;
    cloudU.uStorm.value = st.storm; cloudU.uGloom.value = st.gloom; cloudU.uCosmic.value = st.cosmic; cloudU.uFlash.value = st.flash; cloudU.uOpacity.value = W.painterly ? 0.35 : 1.0;
    scene.fog.color.copy(fogBase).lerp(fogGloom, st.gloom).lerp(fogStorm, st.storm).lerp(fogCosmic, st.cosmic);
    scene.fog.density = (W.painterly ? 0.0028 : 0.0019) + st.storm * 0.004 + st.gloom * 0.009;
    sun.intensity = (3.2 * (1 - st.storm * 0.75) * (1 - st.cosmic * 0.6) * (1 - st.gloom * 0.8)) + st.flash * 6;
    hemi.intensity = (W.painterly ? 0.9 : 0.35) * (1 - st.storm * 0.35) * (1 - st.gloom * 0.3) + st.flash * 2;
    sun.position.copy(focus).addScaledVector(sunDir, 120); sun.target.position.copy(focus);
    rainbow.children.forEach((r) => (r.material.opacity = st.rainbow * 0.28));
    // rain
    rain.visible = st.storm > 0.05;
    if (rain.visible) {
      rain.material.opacity = 0.55 * st.storm;
      const sh = W.shelter;
      for (let i = 0; i < RN; i++) {
        const d = drops[i]; d[1] -= dt * 38; if (d[1] < -2) d[1] += 42;
        let x = camPos.x + d[0], z = camPos.z + d[2], y = camPos.y - 10 + d[1];
        if (sh && Math.hypot(x - sh.x, z - sh.z) < sh.r && y < sh.y) y = -999;
        rainPos[i * 6] = x; rainPos[i * 6 + 1] = y; rainPos[i * 6 + 2] = z; rainPos[i * 6 + 3] = x + 0.25; rainPos[i * 6 + 4] = y + 1.1; rainPos[i * 6 + 5] = z;
      }
      rain.geometry.attributes.position.needsUpdate = true;
    }
    for (const m of W.matkas) if (!m.broken) { m.pot.rotation.z = Math.sin(t * 1.2 + m.sway) * 0.08; }
    for (const p of W.peacocks) p.update(dt, t);
    W.altarFlame.scale.setScalar(0.6 + st.lit / 24 * 1.6 + Math.sin(t * 9) * 0.05);
    for (const l of W.lamps) if (l.visible) l.scale.y = 1 + Math.sin(t * 12 + l.position.x) * 0.15;
    if (W.templeFlag) W.templeFlag.rotation.y = Math.sin(t * 1.5) * 0.4;
    for (const u of W.updaters) u(t, dt);
    W.treeSys.update(dt, camPos, W.camera);
  };
  onProgress(0.9, 'Lighting the diyas…'); await nextFrame();
  return W;
}
