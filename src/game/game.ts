import { clamp } from '../core/math';
import { EMBER, TOWER_ORDER, TOWERS, uniqueTower } from '../data/defs';
import { layoutFor } from '../data/levels';
import type { Difficulty, EnemyKind, LayoutData, LevelDef, SpellKind, TowerKind, Variant } from '../data/types';
import type { Renderer } from '../render/renderer';
import { World, type GameEvent, type Tower } from '../sim/world';
import { GameView, type ViewHooks } from './view';

export interface GameCallbacks extends ViewHooks {
  wave(index: number, total: number, boss: boolean, bonus: number): void;
  end(won: boolean, stars: number): void;
  foe(kind: EnemyKind): void;
  selection(): void;
  denied(what: 'gold' | 'place'): void;
}

const STEP = 1 / 60;

/** One play of one level: the simulation, its picture, the camera and what the player has selected. */
export class Game {
  readonly world: World;
  readonly view: GameView;
  readonly layout: LayoutData;
  speed = 1;
  paused = false;
  ended: { won: boolean; stars: number } | null = null;
  time = 0;
  /** A tower kind armed with keys 1-4, built on the next empty pad that is tapped. */
  armed: TowerKind | null = null;
  /** Which build option a touch player has previewed and must tap again to confirm. */
  preview: TowerKind | null = null;
  private acc = 0;
  private readonly seen = new Set<EnemyKind>();
  private fitZoom = 1;
  private fitX = 0;
  private fitY = 0;
  private play = { x0: 0, y0: 0, x1: 1, y1: 1 };
  /** Camera the player is asking for; the real one eases toward it. */
  private want = { x: 0, y: 0, zoom: 1 };
  insetTop = 64;
  insetBottom = 0;

  constructor(readonly r: Renderer, readonly level: LevelDef, readonly variant: Variant, readonly difficulty: Difficulty, private readonly cb: GameCallbacks, seed = (Date.now() & 0xffff) + 1) {
    this.layout = layoutFor(level.id, variant);
    this.world = new World(level, this.layout, difficulty, seed, variant);
    this.view = new GameView(r, this.world, this.layout, level.theme, cb);
    this.computePlayRect();
    this.resize(true);
  }

  private computePlayRect(): void {
    const L = this.layout;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    const add = (x: number, y: number, l: number, t: number, rr: number, b: number): void => {
      x0 = Math.min(x0, x - l);
      y0 = Math.min(y0, y - t);
      x1 = Math.max(x1, x + rr);
      y1 = Math.max(y1, y + b);
    };
    for (const p of L.paths) for (let i = 0; i < p.length; i += 4) add(p[i][0], p[i][1], 170, 260, 170, 150);
    for (const p of L.pads) add(p[0], p[1], 190, 430, 190, 110);
    add(L.lantern[0], L.lantern[1], 260, 300, 260, 260);
    this.play = { x0: Math.max(0, x0), y0: Math.max(0, y0), x1: Math.min(L.size[0], x1), y1: Math.min(L.size[1], y1) };
  }

  resize(snap = false): void {
    const r = this.r;
    const p = this.play;
    const availH = Math.max(120, r.vh - this.insetTop - this.insetBottom);
    const zw = r.vw / (p.x1 - p.x0);
    const zh = availH / (p.y1 - p.y0);
    this.fitZoom = Math.min(zw, zh);
    // never show less than the painting can fill: if there is room to spare, let the picture grow to cover the screen
    const cover = Math.max(r.vw / this.layout.size[0], r.vh / this.layout.size[1]);
    if (cover < this.fitZoom) this.fitZoom = Math.max(cover, this.fitZoom * 0.999);
    this.fitX = (p.x0 + p.x1) / 2;
    this.fitY = (p.y0 + p.y1) / 2 - (this.insetTop - this.insetBottom) / 2 / this.fitZoom;
    const rel = snap ? 1 : clamp(this.want.zoom / (this.fitZoom || 1), 1, 2.6);
    this.want.zoom = this.fitZoom * (snap ? 1 : rel);
    if (snap) {
      this.want.x = this.fitX;
      this.want.y = this.fitY;
      Object.assign(r.cam, this.want);
    }
    this.clampCam();
  }

  private clampCam(): void {
    const r = this.r;
    const w = this.want;
    w.zoom = clamp(w.zoom, this.fitZoom, this.fitZoom * 2.6);
    const hw = r.vw / 2 / w.zoom;
    const hh = r.vh / 2 / w.zoom;
    const fw = r.vw / 2 / this.fitZoom;
    const fh = r.vh / 2 / this.fitZoom;
    // you can look anywhere the fitted view shows, and no further
    const minX = this.fitX - fw + hw;
    const maxX = this.fitX + fw - hw;
    const minY = this.fitY - fh + hh;
    const maxY = this.fitY + fh - hh;
    w.x = minX > maxX ? this.fitX : clamp(w.x, minX, maxX);
    w.y = minY > maxY ? this.fitY : clamp(w.y, minY, maxY);
  }

  get zoomed(): boolean {
    return this.want.zoom > this.fitZoom * 1.02;
  }

  panBy(dxCss: number, dyCss: number): void {
    this.want.x -= dxCss / this.want.zoom;
    this.want.y -= dyCss / this.want.zoom;
    this.clampCam();
  }

  zoomAt(sx: number, sy: number, factor: number): void {
    const r = this.r;
    const before = { x: (sx - r.vw / 2) / this.want.zoom + this.want.x, y: (sy - r.vh / 2) / this.want.zoom + this.want.y };
    this.want.zoom = clamp(this.want.zoom * factor, this.fitZoom, this.fitZoom * 2.6);
    this.want.x = before.x - (sx - r.vw / 2) / this.want.zoom;
    this.want.y = before.y - (sy - r.vh / 2) / this.want.zoom;
    this.clampCam();
  }

  // ------------------------------------------------------------------------------------------- frame
  frame(dt: number): void {
    const r = this.r;
    this.time += dt;
    let simDt = 0;
    if (!this.paused) {
      this.acc += Math.min(dt, 0.1) * this.speed;
      let guard = 0;
      while (this.acc >= STEP && guard++ < 12) {
        this.acc -= STEP;
        this.world.step(STEP);
        simDt += STEP;
        if (this.world.events.length) this.consume(this.world.events);
      }
    }
    const k = Math.min(1, dt * 14);
    r.cam.x += (this.want.x - r.cam.x) * k;
    r.cam.y += (this.want.y - r.cam.y) * k;
    r.cam.zoom += (this.want.zoom - r.cam.zoom) * k;
    this.view.update(this.paused ? 0 : dt, simDt);
    this.view.draw();
    r.render(this.time);
  }

  private consume(events: GameEvent[]): void {
    this.view.handle(events);
    for (const e of events) {
      if (e.type === 'wave') this.cb.wave(e.index, this.world.totalWaves, e.boss, e.bonus);
      else if (e.type === 'end') {
        this.ended = { won: e.won, stars: e.stars };
        this.deselect();
        this.cb.end(e.won, e.stars);
      } else if (e.type === 'spawn') {
        if (!this.seen.has(e.enemy.kind) && !e.enemy.split) {
          this.seen.add(e.enemy.kind);
          this.cb.foe(e.enemy.kind);
        }
      } else if (e.type === 'sell' && this.view.sel.tower === e.tower) this.deselect();
    }
    events.length = 0;
  }

  // ------------------------------------------------------------------------------------------- selection + actions
  get sel(): GameView['sel'] {
    return this.view.sel;
  }

  deselect(): void {
    const s = this.sel;
    s.pad = -1;
    s.tower = null;
    s.ghost = null;
    s.rally = false;
    s.spell = null;
    this.preview = null;
    this.cb.selection();
  }

  selectPad(i: number): void {
    const p = this.world.pads[i];
    if (!p) return;
    const s = this.sel;
    s.spell = null;
    s.rally = false;
    s.ghost = null;
    this.preview = null;
    if (p.tower) {
      s.tower = p.tower;
      s.pad = -1;
    } else {
      s.tower = null;
      s.pad = i;
    }
    this.cb.sfx('select');
    this.cb.selection();
  }

  hover(sx: number, sy: number): void {
    const m = this.r.toMap(sx, sy);
    const s = this.sel;
    s.pointerX = m.x;
    s.pointerY = m.y;
    s.hoverPad = this.view.padAt(m.x, m.y);
    const g = this.view.ground(m.x, m.y);
    if (s.spell === 'watch') s.spellOk = this.world.nearestRoad(g.x, g.y).dist <= 1.8;
    else s.spellOk = true;
    // the lens follows the pointer for as long as it burns
    if (!this.ended && !this.paused) this.world.mech.steer(g.x, g.y);
  }

  /** A tap or click on the playfield at CSS pixel (sx, sy). */
  tap(sx: number, sy: number): void {
    if (this.ended) return;
    const m = this.r.toMap(sx, sy);
    const s = this.sel;
    const g = this.view.ground(m.x, m.y);
    s.pointerX = m.x;
    s.pointerY = m.y;
    if (s.spell) {
      const ok = s.spell === 'power' ? this.world.mech.use(g.x, g.y) : this.world.cast(s.spell, g.x, g.y);
      if (ok) {
        this.consume(this.world.events);
        s.spell = null;
        this.cb.selection();
      } else this.cb.denied('place');
      return;
    }
    if (s.rally && s.tower) {
      if (this.world.setRally(s.tower, g.x, g.y)) {
        s.rally = false;
        this.cb.selection();
      } else this.cb.denied('place');
      return;
    }
    const pad = this.view.padAt(m.x, m.y);
    if (pad >= 0) {
      const p = this.world.pads[pad];
      if (!p.tower && this.armed) {
        const kind = this.armed;
        this.armed = null;
        s.pad = pad;
        this.build(kind);
        return;
      }
      if ((p.tower && s.tower === p.tower) || (!p.tower && s.pad === pad)) this.deselect();
      else this.selectPad(pad);
      return;
    }
    if (s.pad >= 0 || s.tower) this.deselect();
  }

  build(kind: TowerKind): boolean {
    const s = this.sel;
    if (s.pad < 0) return false;
    if (!this.world.canBuildKind(kind)) {
      this.cb.denied('place');
      return false;
    }
    if (!this.world.canAfford(kind)) {
      this.cb.denied('gold');
      return false;
    }
    const t = this.world.build(s.pad, kind);
    if (!t) return false;
    this.consume(this.world.events);
    this.deselect();
    return true;
  }

  upgrade(): boolean {
    const t = this.sel.tower;
    if (!t) return false;
    const cost = this.world.upgradeCost(t);
    if (cost === null || t.buildT > 0) return false;
    if (this.world.gold < cost) {
      this.cb.denied('gold');
      return false;
    }
    const ok = this.world.upgrade(t);
    if (ok) {
      this.consume(this.world.events);
      this.deselect();
    }
    return ok;
  }

  sell(): boolean {
    const t = this.sel.tower;
    if (!t) return false;
    const ok = this.world.sell(t);
    if (ok) this.consume(this.world.events);
    this.deselect();
    return ok;
  }

  startRally(): void {
    const s = this.sel;
    if (s.tower && s.tower.kind === 'guard') {
      s.rally = true;
      this.cb.selection();
    }
  }

  callWave(): boolean {
    const ok = this.world.callWave();
    if (ok) this.consume(this.world.events);
    return ok;
  }

  armSpell(kind: SpellKind): void {
    const s = this.sel;
    if (!this.world.canCast(kind)) {
      this.cb.denied('place');
      return;
    }
    const was = s.spell;
    this.deselect();
    s.spell = was === kind ? null : kind;
    this.cb.selection();
  }

  /**
   * The level's own power (E, or its button; `index` when one particular brazier or mooring was tapped).
   * The ones that need a spot are armed like a spell and go off on the next tap.
   */
  usePower(index = -1): void {
    if (this.ended || this.paused) return;
    const m = this.world.mech;
    const s = this.sel;
    if (m.def.aim) {
      if (!m.ready) {
        this.cb.denied('place');
        return;
      }
      const was = s.spell;
      this.deselect();
      s.spell = was === 'power' ? null : 'power';
      this.cb.selection();
      return;
    }
    if (m.use(0, 0, index)) this.consume(this.world.events);
    else this.cb.denied('place');
  }

  /** The towers on offer here: the core four, and this level's own (key 5). */
  get buildKinds(): TowerKind[] {
    const u = uniqueTower(this.level.id);
    const all = u ? [...TOWER_ORDER, u] : TOWER_ORDER;
    const allow = this.level.rules?.towers;
    return allow ? all.filter((k) => allow.includes(k)) : all;
  }

  /** Keys 1-5: build on the open pad, or on the pad under the pointer, or arm for the next pad tapped. */
  pickKind(index: number): void {
    const kind = this.buildKinds[index];
    if (!kind || this.ended) return;
    const s = this.sel;
    if (s.pad >= 0) {
      this.build(kind);
      return;
    }
    if (s.hoverPad >= 0 && !this.world.pads[s.hoverPad].tower && !s.tower) {
      s.pad = s.hoverPad;
      this.build(kind);
      return;
    }
    this.armed = this.armed === kind ? null : kind;
    this.cb.selection();
  }

  /** Move the pad cursor with arrow keys or a gamepad: the nearest pad in that direction. */
  stepPad(dx: number, dy: number): void {
    const w = this.world;
    const s = this.sel;
    const cur = s.tower ? s.tower.pad : s.pad >= 0 ? s.pad : s.hoverPad;
    if (cur < 0) {
      this.selectPad(0);
      return;
    }
    const c = w.pads[cur];
    let best = -1;
    let bs = Infinity;
    for (let i = 0; i < w.pads.length; i++) {
      if (i === cur) continue;
      const p = w.pads[i];
      const vx = p.x - c.x;
      const vy = (p.y - c.y) * this.layout.k;
      const along = vx * dx + vy * dy;
      if (along <= 0.2) continue;
      const across = Math.abs(vx * dy - vy * dx);
      const score = along + across * 2.2;
      if (score < bs) {
        bs = score;
        best = i;
      }
    }
    if (best >= 0) this.selectPad(best);
  }

  /** Screen position (CSS pixels) of a point given in ground metres, lifted by `up` metres. */
  screenOf(gx: number, gy: number, up = 0): { x: number; y: number } {
    return this.r.toScreen(gx * this.layout.ppu, gy * this.layout.ppu * this.layout.k - up * this.layout.ppu);
  }

  towerHeight(t: Tower): number {
    return this.r.atlas.towers[t.kind + '_' + (t.level + 1)].height;
  }

  get spellRadius(): number {
    return EMBER.radius;
  }

  costOf(kind: TowerKind): number {
    return TOWERS[kind].levels[0].cost;
  }
}
