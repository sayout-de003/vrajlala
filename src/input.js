// Keyboard, mouse-drag camera, wheel zoom and touch controls.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.edges = new Set();
    this.mdx = 0; this.mdy = 0; this.wheel = 0;
    this.joy = { x: 0, y: 0 };
    this.lastLook = -10;
    this.handlers = {};
    addEventListener('keydown', (e) => {
      if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.edges.add(e.code);
      this.keys.add(e.code);
      this.handlers.key?.(e.code, e);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());

    let down = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      down = { x: e.clientX, y: e.clientY, t: performance.now(), lx: e.clientX, ly: e.clientY };
      canvas.setPointerCapture?.(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!down || e.pointerType === 'touch') return;
      this.mdx += e.clientX - down.lx; this.mdy += e.clientY - down.ly; down.lx = e.clientX; down.ly = e.clientY;
      this.lastLook = performance.now() / 1000;
    });
    canvas.addEventListener('pointerup', (e) => {
      if (!down || e.pointerType === 'touch') return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t;
      if (moved < 6 && dt < 300) this.edges.add('Click');
      down = null;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });

    // touch
    this.isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    if (this.isTouch) this.setupTouch(canvas);
  }
  setupTouch(canvas) {
    const ui = document.getElementById('touch'); if (!ui) return;
    ui.hidden = false;
    const stick = document.getElementById('stick'), knob = document.getElementById('knob');
    let sid = null, sx = 0, sy = 0, lid = null, lx = 0, ly = 0;
    stick.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; sid = t.identifier; const r = stick.getBoundingClientRect(); sx = r.left + r.width / 2; sy = r.top + r.height / 2; e.preventDefault(); }, { passive: false });
    addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === sid) {
          let dx = t.clientX - sx, dy = t.clientY - sy; const d = Math.hypot(dx, dy), m = 50;
          if (d > m) { dx *= m / d; dy *= m / d; }
          knob.style.transform = `translate(${dx}px,${dy}px)`; this.joy.x = dx / m; this.joy.y = -dy / m;
        } else if (t.identifier === lid) { this.mdx += (t.clientX - lx) * 1.4; this.mdy += (t.clientY - ly) * 1.4; lx = t.clientX; ly = t.clientY; this.lastLook = performance.now() / 1000; }
      }
    }, { passive: true });
    addEventListener('touchend', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === sid) { sid = null; this.joy.x = this.joy.y = 0; knob.style.transform = ''; }
        if (t.identifier === lid) lid = null;
      }
    });
    canvas.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; if (lid == null) { lid = t.identifier; lx = t.clientX; ly = t.clientY; } }, { passive: true });
    for (const b of ui.querySelectorAll('[data-k]')) {
      const k = b.dataset.k;
      b.addEventListener('touchstart', (e) => { e.preventDefault(); this.edges.add(k); this.keys.add(k); }, { passive: false });
      b.addEventListener('touchend', (e) => { e.preventDefault(); this.keys.delete(k); }, { passive: false });
    }
  }
  down(...codes) { return codes.some((c) => this.keys.has(c)); }
  pressed(...codes) { let hit = false; for (const c of codes) if (this.edges.has(c)) { hit = true; } return hit; }
  consume(...codes) { const h = this.pressed(...codes); for (const c of codes) this.edges.delete(c); return h; }
  endFrame() { this.edges.clear(); }
  axis() {
    let x = (this.down('KeyD', 'ArrowRight') ? 1 : 0) - (this.down('KeyA', 'ArrowLeft') ? 1 : 0);
    let y = (this.down('KeyW', 'ArrowUp') ? 1 : 0) - (this.down('KeyS', 'ArrowDown') ? 1 : 0);
    x += this.joy.x; y += this.joy.y;
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    return { x, y };
  }
}
