// Data-driven story engine: any content pack (Krishna today, other universes later) plugs in here.
export class Story {
  constructor(ctx, pack, saved) {
    this.ctx = ctx; this.pack = pack;
    this.done = new Set(saved?.done || []);
    this.active = null; this.st = null; this.starting = false;
  }
  get chapters() { return this.pack.chapters; }
  get current() { return this.chapters.find((c) => !this.done.has(c.id)) || null; }
  get finished() { return !this.current; }
  init() {
    for (const ch of this.chapters) ch.init?.(this.ctx, this.done.has(ch.id));
    for (const ch of this.chapters) {
      if (ch.giverPoint) {
        this.ctx.addInteract({
          pos: () => ch.giverPoint, r: 4,
          label: () => ch.giverPoint.label,
          enabled: () => !this.active && !this.starting && this.current === ch,
          act: () => this.begin(ch), priority: 2,
        });
      }
    }
    this.ctx.ui.setQuest(this.view());
  }
  isGiver(npcId) { const c = this.current; return !this.active && !this.starting && c && c.giver === npcId; }
  async begin(ch = this.current) {
    if (!ch || this.active || this.starting) return;
    const { ui } = this.ctx;
    this.starting = true;
    this.st = { prog: {}, t: 0 };
    ch.objectives.forEach((o) => (this.st.prog[o.id] = 0));
    this.ctx.audio.fanfare();
    await ui.titleCard(ch.num, ch.title, ch.sub);
    await ui.dialogue(ch.intro);
    this.active = ch; this.starting = false;
    await ch.setup?.(this.ctx, this.st);
    ui.setQuest(this.view());
  }
  progress(id, n = 1) {
    const ch = this.active; if (!ch || this.st.finishing) return;
    const o = ch.objectives.find((x) => x.id === id); if (!o) return;
    const before = this.st.prog[id];
    this.st.prog[id] = Math.min(o.target, before + n);
    if (this.st.prog[id] !== before && !o.silent) this.ctx.audio.chime(this.st.prog[id]);
    this.ctx.ui.setQuest(this.view());
    if (ch.objectives.every((x) => this.st.prog[x.id] >= x.target)) this.finish();
  }
  is(id) { const o = this.active?.objectives.find((x) => x.id === id); return !!o && this.st.prog[id] >= o.target; }
  async finish() {
    const ch = this.active, st = this.st; st.finishing = true;
    await ch.finish?.(this.ctx, st);
    if (ch.outro?.length) await this.ctx.ui.dialogue(ch.outro);
    this.done.add(ch.id); this.active = null; this.st = null;
    ch.reward?.(this.ctx);
    this.ctx.audio.fanfare();
    this.ctx.world.petals?.set(1); this.ctx.after?.(10, () => this.ctx.world.petals?.set(0));
    this.ctx.save();
    if (!this.current) this.ctx.onComplete?.();
    else this.ctx.ui.toast(`Chapter ${ch.num} complete. ${this.current.hint}`);
    this.ctx.ui.setQuest(this.view());
  }
  update(dt) { if (this.active && !this.st.finishing) { this.st.t += dt; this.active.update?.(this.ctx, this.st, dt); } }
  marker() {
    if (this.active) return this.st.finishing ? null : this.active.marker?.(this.ctx, this.st) ?? null;
    const c = this.current; if (!c) return null;
    if (c.giverPoint) return c.giverPoint;
    const n = this.ctx.npcs.byId[c.giver]; return n ? n.pos : null;
  }
  hint() {
    const H = this.pack.hints || {};
    if (this.active) {
      const o = this.active.objectives.find((o) => !(this.st.prog[o.id] >= o.target));
      return o ? { title: o.text, lines: H[o.id] || [] } : null;
    }
    const c = this.current; if (!c) return { title: 'The journey is complete', lines: ['Gather the remaining lights (gold dots on the map) and offer them at Mathura’s altar.'] };
    return { title: c.hint, lines: H._giver || [] };
  }
  view() {
    if (this.active) {
      const ch = this.active, st = this.st;
      return { num: ch.num, title: ch.title, place: ch.place, items: ch.objectives.map((o) => ({ text: o.text, n: st.prog[o.id], target: o.target, unit: o.unit, done: st.prog[o.id] >= o.target })) };
    }
    const c = this.current;
    if (!c) return { num: '', title: 'The journey is complete', place: 'Vraj', items: [{ text: 'Wander Vraj freely and gather the remaining lights', n: 0, target: 0, done: false }] };
    return { num: c.num, title: c.title, place: c.place, items: [{ text: c.hint, n: 0, target: 0, done: false }], next: true };
  }
}
