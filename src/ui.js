// HUD, dialogue, title cards, map, verses — a manuscript-styled interface over the painting.
import { terrainH, colorAt, P } from './world.js';
import * as THREE from 'three';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class UI {
  constructor() {
    this.busy = false; this.dlgOpen = false; this.mapOpen = false;
    this._adv = null;
    const adv = (e) => { if (this.dlgOpen && this._adv) { e?.preventDefault?.(); this._adv(); } };
    addEventListener('keydown', (e) => { if (['KeyE', 'Space', 'Enter'].includes(e.code) && !e.repeat) adv(e); }, true);
    $('dlg').addEventListener('click', adv);
    $('dlg').addEventListener('touchstart', (e) => adv(e), { passive: false });
  }
  show(id, on = true) { $(id).hidden = !on; }
  hud(on) { $('hud').classList.toggle('off', !on); }
  setHealth(n, max = 5) {
    $('petals').innerHTML = Array.from({ length: max }, (_, i) => `<svg viewBox="0 0 24 24" class="${i < n ? 'on' : ''}"><path d="M12 2C16 7 17 13 12 22C7 13 8 7 12 2Z"/></svg>`).join('');
  }
  setOrbs(c, d, total) { $('carry').textContent = c; $('deliv').textContent = d; $('total').textContent = total; }
  setAbilities(list) { $('abil').innerHTML = list.map((a) => `<span><kbd>${esc(a.k)}</kbd>${esc(a.name)}</span>`).join(''); }
  setQuest(v) {
    if (!v) { $('quest').innerHTML = ''; return; }
    $('quest').innerHTML = `<small>${v.next ? 'Next · ' : ''}${v.num ? 'Chapter ' + esc(v.num) + ' · ' : ''}${esc(v.place)}</small><h3>${esc(v.title)}</h3><ul>${v.items.map((i) => `<li class="${i.done ? 'done' : ''}">${esc(i.text)}${i.target > 1 ? ` <b>${i.n}/${i.target}${i.unit || ''}</b>` : ''}</li>`).join('')}</ul>`;
  }
  prompt(text) { const p = $('prompt'); if (text) { p.innerHTML = `<kbd>E</kbd> ${esc(text)}`; p.hidden = false; } else p.hidden = true; }
  toast(text, ms = 4200) {
    const d = document.createElement('div'); d.className = 'toast panel'; d.textContent = text; $('toasts').appendChild(d);
    setTimeout(() => d.classList.add('out'), ms); setTimeout(() => d.remove(), ms + 600);
  }
  bark(name, text, ms = 3500) {
    const b = $('bark'); b.innerHTML = `<b>${esc(name)}</b> ${esc(text)}`; b.hidden = false;
    clearTimeout(this._bt); this._bt = setTimeout(() => (b.hidden = true), ms);
  }
  async titleCard(num, title, sub) {
    $('cnum').textContent = num ? `Chapter ${num}` : ''; $('ctitle').textContent = title; $('csub').textContent = sub || '';
    const c = $('card'); c.hidden = false; c.classList.remove('out'); void c.offsetWidth; c.classList.add('in');
    await wait(2800); c.classList.add('out'); await wait(700); c.hidden = true; c.classList.remove('in', 'out');
  }
  dialogue(lines) {
    if (!lines || !lines.length) return Promise.resolve();
    return new Promise((resolve) => {
      this.dlgOpen = true; this.busy = true; $('dlg').hidden = false;
      let i = 0, typing = null, full = false;
      const showLine = () => {
        const [name, text] = lines[i];
        $('dname').textContent = name; $('dname').dataset.n = name;
        const el = $('dtext'); el.textContent = ''; full = false; let k = 0;
        clearInterval(typing);
        typing = setInterval(() => { k += 2; el.textContent = text.slice(0, k); if (k >= text.length) { clearInterval(typing); full = true; } }, 22);
      };
      this._adv = () => {
        if (!full) { clearInterval(typing); $('dtext').textContent = lines[i][1]; full = true; return; }
        i++;
        if (i >= lines.length) { clearInterval(typing); $('dlg').hidden = true; this.dlgOpen = false; this.busy = false; this._adv = null; resolve(); }
        else showLine();
      };
      showLine();
    });
  }
  async verse(text, ref, ms = 5200) {
    const v = $('verse'); v.innerHTML = `<p>${esc(text)}</p><small>${esc(ref)}</small>`; v.hidden = false; v.classList.remove('out'); void v.offsetWidth; v.classList.add('in');
    await wait(ms); v.classList.add('out'); await wait(900); v.hidden = true; v.classList.remove('in', 'out');
  }
  boss(f, name) { const b = $('boss'); if (f == null) { b.hidden = true; return; } if (name) $('bossname').textContent = name; b.hidden = false; $('bossfill').style.width = Math.max(0, f * 100) + '%'; }
  letterbox(on) { $('lb').classList.toggle('on', on); }
  async fade(on, ms = 700) { $('fade').classList.toggle('on', on); await wait(ms); }
  compass(angle, dist, label) {
    const c = $('compass');
    if (angle == null) { c.hidden = true; return; }
    c.hidden = false; $('arrow').style.transform = `rotate(${angle}rad)`; $('cdist').textContent = `${Math.round(dist)} m`;
  }
  /* ---------- mission hint ---------- */
  showHint(h, auto = false) {
    const el = $('hint');
    if (!h) { el.hidden = true; return; }
    el.innerHTML = `<b>${auto ? 'Need a hint?' : 'Mission hint'}</b>${esc(h.title)}${h.lines.length ? '<ol>' + h.lines.map((l) => `<li>${esc(l)}</li>`).join('') + '</ol>' : ''}`;
    el.hidden = false; clearTimeout(this._ht); this._ht = setTimeout(() => (el.hidden = true), auto ? 9000 : 14000);
  }
  get hintOpen() { return !$('hint').hidden; }
  /* ---------- minimap (rotates with the camera) ---------- */
  drawMini(player, camYaw, marker, extra = []) {
    this.buildMap();
    const cv = $('minic'), g = cv.getContext('2d'), S = cv.width, R = 90; // metres radius
    const px = (player.pos.x / 760 + 0.5) * 220, pz = (player.pos.z / 760 + 0.5) * 220, k = S / (2 * R / 760 * 220);
    g.save(); g.clearRect(0, 0, S, S); g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, 7); g.clip();
    g.translate(S / 2, S / 2); g.rotate(camYaw); g.scale(k, k); g.translate(-px, -pz);
    g.imageSmoothingEnabled = true; g.drawImage(this.mapBase, 0, 0);
    g.restore();
    const toS = (x, z) => { const dx = x - player.pos.x, dz = z - player.pos.z, c = Math.cos(camYaw), s = Math.sin(camYaw); return [S / 2 + (dx * c - dz * s) / R * S / 2, S / 2 + (dx * s + dz * c) / R * S / 2]; };
    for (const e of extra) { const [x, y] = toS(e.x, e.z); if (Math.hypot(x - S / 2, y - S / 2) > S / 2 - 6) continue; g.fillStyle = e.c; g.beginPath(); g.arc(x, y, e.r || 5, 0, 7); g.fill(); }
    if (marker) {
      let [x, y] = toS(marker.x, marker.z); const d = Math.hypot(x - S / 2, y - S / 2), lim = S / 2 - 16;
      if (d > lim) { x = S / 2 + (x - S / 2) / d * lim; y = S / 2 + (y - S / 2) / d * lim; }
      g.strokeStyle = '#ffd36a'; g.lineWidth = 5; g.beginPath(); g.arc(x, y, 12 + Math.sin(performance.now() / 180) * 3, 0, 7); g.stroke();
      g.fillStyle = '#ffd36a'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill();
    }
    g.save(); g.translate(S / 2, S / 2); g.rotate(camYaw - player.yaw + Math.PI);
    g.fillStyle = '#2f5fd0'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -16); g.lineTo(11, 12); g.lineTo(0, 6); g.lineTo(-11, 12); g.closePath(); g.fill(); g.stroke(); g.restore();
    const n = toS(player.pos.x, player.pos.z - R * 0.86), ne = document.querySelector('#mini .n');
    ne.style.left = (n[0] / S * 100) + '%'; ne.style.top = (n[1] / S * 100 - 4) + '%';
  }
  /* ---------- map ---------- */
  buildMap() {
    if (this.mapBase) return;
    const S = 220, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); const img = g.createImageData(S, S); const col = new THREE.Color();
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const x = (i / S - 0.5) * 760, z = (j / S - 0.5) * 760, h = terrainH(x, z);
      if (h < -0.4) col.setRGB(0.12, 0.3, 0.62); else colorAt(x, z, h, col);
      const sh = Math.max(0.6, Math.min(1.3, 1 + (terrainH(x - 3, z - 3) - h) * 0.06));
      const k = (j * S + i) * 4; img.data[k] = Math.min(255, Math.pow(col.r, 1 / 2.2) * 255 * sh); img.data[k + 1] = Math.min(255, Math.pow(col.g, 1 / 2.2) * 255 * sh); img.data[k + 2] = Math.min(255, Math.pow(col.b, 1 / 2.2) * 255 * sh); img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0); this.mapBase = c;
  }
  drawMap(player, marker, orbs, hint) {
    this.buildMap();
    const cv = $('mapc'), g = cv.getContext('2d'), W = cv.width, H = cv.height;
    g.imageSmoothingEnabled = true; g.drawImage(this.mapBase, 0, 0, W, H);
    const tx = (x) => (x / 760 + 0.5) * W, tz = (z) => (z / 760 + 0.5) * H;
    g.font = '600 15px "Alegreya Sans", sans-serif'; g.textAlign = 'center';
    const labels = [['Gokul', P.village], ['Goshala', P.goshala], ['Vrindavan', { x: 150, z: 200 }], ['Kadamba grove', P.grove], ['Kaliya pool', P.kaliya], ['Yamuna', { x: 150, z: 60 }], ['Govardhan', P.govardhan], ['Mathura', { x: 0, z: -205 }], ['Temple', P.temple], ['Banyan', P.banyan]];
    for (const [n, p] of labels) { g.fillStyle = 'rgba(16,21,61,.75)'; g.fillText(n, tx(p.x) + 1, tz(p.z) + 1); g.fillStyle = '#f7edd6'; g.fillText(n, tx(p.x), tz(p.z)); }
    for (const o of orbs) if (!o.taken) { g.fillStyle = '#ffd36a'; g.beginPath(); g.arc(tx(o.pos.x), tz(o.pos.z), 3, 0, 7); g.fill(); }
    if (marker) { g.strokeStyle = '#ffd36a'; g.lineWidth = 3; g.beginPath(); g.arc(tx(marker.x), tz(marker.z), 9 + Math.sin(performance.now() / 200) * 2, 0, 7); g.stroke(); }
    if (hint) { g.fillStyle = 'rgba(16,21,61,.82)'; g.fillRect(0, H - 54, W, 54); g.fillStyle = '#e7b24a'; g.font = '700 13px "Alegreya Sans"'; g.textAlign = 'left'; g.fillText('CURRENT MISSION', 14, H - 34); g.fillStyle = '#f7edd6'; g.font = '600 16px "Alegreya Sans"'; g.fillText(hint.title, 14, H - 14); g.textAlign = 'center'; }
    g.save(); g.translate(tx(player.pos.x), tz(player.pos.z)); g.rotate(-player.yaw + Math.PI);
    g.fillStyle = '#2f5fd0'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -10); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath(); g.fill(); g.stroke(); g.restore();
  }
}
