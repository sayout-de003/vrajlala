// Particle bursts, expanding rings, lightning bolts, warning circles, water ripples.
import * as THREE from 'three';
import { glowTexture } from './util.js';
import { WATER_Y } from './world.js';

export class FX {
  constructor(scene) {
    this.scene = scene;
    const N = 3000;
    this.N = N; this.i = 0;
    this.p = new Float32Array(N * 3); this.c = new Float32Array(N * 3); this.v = new Float32Array(N * 3); this.life = new Float32Array(N); this.s = new Float32Array(N);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.c, 3));
    g.setAttribute('size', new THREE.BufferAttribute(this.s, 1));
    this.geo = g;
    const m = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: glowTexture() } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
      vertexShader: `attribute float size; varying vec3 vC; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(size * (320. / max(-mv.z, 0.5)), 1.0, 96.0); }`,
      fragmentShader: `uniform sampler2D uMap; varying vec3 vC; void main(){
        vec2 uv = gl_PointCoord;
        float a = texture2D(uMap, uv).a;
        // Effekseer / VFX-sketchbook inspired hot core + soft halo
        float core = smoothstep(0.28, 0.0, length(uv - 0.5));
        vec3 col = mix(vC, vec3(1.0, 0.97, 0.9), core * 0.65);
        gl_FragColor = vec4(col * a * 1.75, a);
      }`,
    });
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; scene.add(this.points);
    for (let i = 0; i < N; i++) this.p[i * 3 + 1] = -9999;
    this.rings = []; this.bolts = []; this.warns = [];
    this.ringG = new THREE.TorusGeometry(1, 0.08, 6, 48);
    this.tmpC = new THREE.Color();
  }
  burst(pos, color = 0xffd27a, n = 40, speed = 6, size = 0.5, up = 3, life = 1.2) {
    const c = this.tmpC.set(color);
    for (let k = 0; k < n; k++) {
      const i = this.i; this.i = (this.i + 1) % this.N;
      this.p[i * 3] = pos.x; this.p[i * 3 + 1] = pos.y; this.p[i * 3 + 2] = pos.z;
      const a = Math.random() * 6.28, b = Math.acos(Math.random() * 2 - 1), s = speed * (0.4 + Math.random() * 0.6);
      this.v[i * 3] = Math.sin(b) * Math.cos(a) * s; this.v[i * 3 + 1] = Math.cos(b) * s + up; this.v[i * 3 + 2] = Math.sin(b) * Math.sin(a) * s;
      this.c[i * 3] = c.r; this.c[i * 3 + 1] = c.g; this.c[i * 3 + 2] = c.b;
      this.life[i] = life * (0.6 + Math.random() * 0.6); this.s[i] = size * (0.6 + Math.random() * 0.8);
    }
  }
  trail(pos, color, size = 0.4) { this.burst(pos, color, 1, 0.6, size, 0.4, 0.6); }
  ring(pos, color = 0xffd27a, maxR = 6, dur = 0.8, flat = true) {
    const m = new THREE.Mesh(this.ringG, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.copy(pos); if (flat) m.rotation.x = Math.PI / 2; this.scene.add(m);
    this.rings.push({ m, t: 0, dur, maxR });
  }
  ripple(pos) { this.ring(new THREE.Vector3(pos.x, WATER_Y + 0.05, pos.z), 0xcfe6ff, 2.2, 1.2); }
  warn(pos, dur = 1.1) {
    const m = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.8, 32), new THREE.MeshBasicMaterial({ color: 0xff6a3a, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.position.set(pos.x, pos.y + 0.12, pos.z); this.scene.add(m);
    this.warns.push({ m, t: 0, dur });
  }
  lightning(from, to) {
    const pts = []; const n = 14;
    for (let i = 0; i <= n; i++) { const u = i / n; pts.push(new THREE.Vector3(from.x + (to.x - from.x) * u + (i && i < n ? (Math.random() - 0.5) * 4 : 0), from.y + (to.y - from.y) * u, from.z + (to.z - from.z) * u + (i && i < n ? (Math.random() - 0.5) * 4 : 0))); }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.1), 40, 0.18, 5);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xeaf0ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.scene.add(m); this.bolts.push({ m, t: 0 });
    this.burst(to, 0xcfe0ff, 40, 10, 0.6, 4, 0.6);
  }
  update(dt) {
    const N = this.N;
    for (let i = 0; i < N; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.p[i * 3 + 1] = -9999; continue; }
      this.v[i * 3 + 1] -= 6 * dt;
      const dk = 1 - dt * 1.5; this.v[i * 3] *= dk; this.v[i * 3 + 2] *= dk;
      this.p[i * 3] += this.v[i * 3] * dt; this.p[i * 3 + 1] += this.v[i * 3 + 1] * dt; this.p[i * 3 + 2] += this.v[i * 3 + 2] * dt;
      this.s[i] *= 1 - dt * 0.8;
    }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.color.needsUpdate = this.geo.attributes.size.needsUpdate = true;
    for (const L of [this.rings, this.bolts, this.warns]) for (let j = L.length - 1; j >= 0; j--) {
      const r = L[j]; r.t += dt;
      if (L === this.rings) { const u = r.t / r.dur; r.m.scale.setScalar(0.3 + u * r.maxR); r.m.material.opacity = 1 - u; if (u >= 1) { this.scene.remove(r.m); r.m.material.dispose(); L.splice(j, 1); } }
      else if (L === this.bolts) { r.m.material.opacity = 1 - r.t / 0.35; if (r.t > 0.35) { this.scene.remove(r.m); r.m.geometry.dispose(); L.splice(j, 1); } }
      else { r.m.material.opacity = 0.4 + 0.5 * Math.abs(Math.sin(r.t * 14)); r.m.scale.setScalar(1.2 - 0.3 * (r.t / r.dur)); if (r.t > r.dur) { this.scene.remove(r.m); L.splice(j, 1); } }
    }
  }
}
