import { Rng } from '../core/rng';
import { DIFFICULTY_HP, EMBER, ENEMIES, SELL_REFUND, SOLDIERS, SPELLS, START_LIVES, TOWERS, WATCH } from '../data/defs';
import type {
  DamageKind, Difficulty, EnemyDef, EnemyKind, LayoutData, LevelDef, SoldierKind, SpellKind, TowerKind, TowerLevel, Variant,
} from '../data/types';
import { Mech, type MechEvent } from './mech';
import { Path, type PathSample } from './path';

/** How far from the centre line the outermost lane runs, in map pixels. */
export const LANE_PX = 60;
export const BUILD_TIME = 1.6;
export const UPGRADE_TIME = 1.2;
const ARROW_SPEED = 17;
/** The heron's flying speed, out to its prey (it flies home at the same pace). */
export const HERON_SPEED = 10;
const HARPOON_SPEED = 26;
/** Bees: how fast a swarm flies, how often it stings, how far it will cross to the next foe of a pack. */
const SWARM_SPEED = 5.5;
const STING = 0.3;
const SWARM_HOP = 2.6;
/** Seconds a foe stays softened after it walks out of a hearth's heat. */
const HEAT_LINGER = 1.6;
/** Seconds a sun mirror's ray takes to reach its full heat on one foe. */
export const RAY_WARM = 2.5;
const ENGAGE_R = 2.1;
const CONTACT = 1.0;
/** A hopper's rhythm: one bound every HOP seconds, in the air for the middle part of it. */
export const HOP = 0.72;
const HOP_AIR: [number, number] = [0.25, 0.75];
/** Where a hopper is in its bound, 0..1. */
export function hopPhase(e: Enemy): number {
  return (e.age / HOP + e.ph) % 1;
}

/**
 * A drawn moment that holds a foe on the spot: a boss announcing itself, a boss rocked at half health, a summoning,
 * a temper lost, a healing spell, or a stagger from a blast.
 */
export type Pose = 'roar' | 'hurt' | 'summon' | 'rage' | 'cast' | 'stagger';
export const POSE_TIME: Record<Pose, number> = { roar: 1.3, hurt: 1.0, summon: 0.8, rage: 0.75, cast: 0.6, stagger: 0.38 };
/** How far down its road a boss has come when it stops to roar: far enough to be in sight. */
const ROAR_AT = 3.5;
/** Seconds from the start of a swing to the drawing where it lands; the big ones swing slower. */
export const SWING = 0.345;
export const BOSS_TEMPO = 1.25;
export const swingTime = (def: EnemyDef): number => SWING * (def.boss ? BOSS_TEMPO : 1);

export interface Enemy {
  id: number;
  kind: EnemyKind;
  def: EnemyDef;
  path: number;
  d: number;
  lane: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  flying: boolean;
  slowT: number;
  slowAmt: number;
  blocker: Soldier | null;
  /** True while stopped and trading blows with its blocker. */
  engaged: boolean;
  atkT: number;
  atkSeq: number;
  healT: number;
  healSeq: number;
  hitSeq: number;
  lastHit: DamageKind;
  age: number;
  knock: number;
  bounty: number;
  /** Came out of a split rather than through the entrance. */
  split: boolean;
  /** Slowing and extra hurt laid on it this tick by the level's own mechanism. */
  mslow: number;
  vuln: number;
  /** Seconds since it was last hurt. */
  hurtT: number;
  /** Has lost its temper (see EnemyDef.enrage). */
  mad: boolean;
  sumT: number;
  sumSeq: number;
  /** Has passed the fork in the road. */
  forked: boolean;
  /** Stopped at the ice wall, hacking at it. */
  atWall: boolean;
  /** Its own offset in any rhythm it keeps, 0..1. */
  ph: number;
  /** The drawn moment it is in, and how long that still holds it. */
  pose: Pose | null;
  poseT: number;
  poseSeq: number;
  /** A boss: has announced itself, and has been rocked at half health. */
  roared: boolean;
  shaken: boolean;
  /** Seconds until the blow it has started comes down, or -1. */
  swing: number;
  /** Armour softened by heat or cracked by cold water: how much (share of its armour), and for how long. */
  melt: number;
  meltT: number;
  /** Marked by the orrery: how much extra hurt it takes, and for how long. */
  mark: number;
  markT: number;
  /** A harpooned flyer: seconds it is still held down on the road. */
  groundT: number;
}

export interface Soldier {
  id: number;
  kind: SoldierKind;
  tower: Tower | null;
  slot: number;
  x: number;
  y: number;
  hx: number;
  hy: number;
  hp: number;
  maxHp: number;
  armor: number;
  dmg: [number, number];
  cd: number;
  atkT: number;
  atkSeq: number;
  hitSeq: number;
  /** Seconds until the blow it has started comes down, or -1. */
  swing: number;
  target: Enemy | null;
  blocking: boolean;
  state: 'walk' | 'idle' | 'engage' | 'fight';
  alive: boolean;
  /** Seconds left for summoned help; Infinity for tower soldiers. */
  life: number;
  calm: number;
  faceX: number;
  vx: number;
  vy: number;
  age: number;
}

export interface Tower {
  id: number;
  pad: number;
  kind: TowerKind;
  level: number;
  x: number;
  y: number;
  cdT: number;
  buildT: number;
  buildDur: number;
  invested: number;
  rallyX: number;
  rallyY: number;
  soldiers: (Soldier | null)[];
  respawn: number[];
  shotSeq: number;
  aimX: number;
  aimY: number;
  alive: boolean;
  /** What a sun mirror's ray is holding, and for how long it has held it. */
  beam: Enemy | null;
  beamT: number;
}

export interface Shot {
  id: number;
  kind: 'arrow' | 'shell' | 'meteor' | 'heron' | 'harpoon' | 'jet';
  sx: number;
  sy: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
  t: number;
  dur: number;
  target: Enemy | null;
  tower: Tower | null;
  dmg: number;
  splash: number;
  level: number;
  alive: boolean;
  /** Foes a harpoon has already gone through. */
  hit?: Enemy[];
}

/** A cloud of bees from a beehive: it chases one foe and stings everything packed around it. */
export interface Swarm {
  id: number;
  tower: Tower;
  x: number;
  y: number;
  target: Enemy | null;
  /** Seconds of stinging left once it has arrived. */
  life: number;
  tick: number;
  arrived: boolean;
  /** Gone home: it found nothing more to sting. */
  home: boolean;
  dmg: [number, number];
  r: number;
  level: number;
  alive: boolean;
}

export type GameEvent =
  | { type: 'spawn'; enemy: Enemy }
  | { type: 'kill'; enemy: Enemy; bounty: number }
  | { type: 'leak'; enemy: Enemy; lives: number }
  | { type: 'shoot'; tower: Tower; shot: Shot | null }
  | { type: 'arrowEnd'; x: number; y: number; hit: boolean; enemy: Enemy | null }
  | { type: 'blast'; x: number; y: number; r: number; from: 'shell' | 'meteor' | 'jet'; level: number }
  | { type: 'strike'; tower: Tower | null; enemy: Enemy | null; x: number; y: number; hit: boolean }
  | { type: 'pierce'; enemy: Enemy }
  | { type: 'grounded'; enemy: Enemy; up: boolean }
  | { type: 'marked'; tower: Tower; targets: Enemy[] }
  | { type: 'bolt'; tower: Tower; chain: Enemy[] }
  | { type: 'build'; tower: Tower }
  | { type: 'upgrade'; tower: Tower }
  | { type: 'ready'; tower: Tower }
  | { type: 'sell'; tower: Tower; refund: number }
  | { type: 'wave'; index: number; boss: boolean; bonus: number }
  | { type: 'soldierOut'; soldier: Soldier }
  | { type: 'soldierDie'; soldier: Soldier; faded: boolean }
  | { type: 'melee'; x: number; y: number; by: 'soldier' | 'enemy' }
  | { type: 'heal'; enemy: Enemy; targets: Enemy[] }
  | { type: 'spell'; kind: SpellKind; x: number; y: number }
  | { type: 'rally'; tower: Tower }
  | { type: 'enrage'; enemy: Enemy }
  | { type: 'pose'; enemy: Enemy; pose: Pose }
  | { type: 'summon'; enemy: Enemy; helpers: Enemy[] }
  | { type: 'mech'; what: MechEvent; x: number; y: number; i: number }
  | { type: 'end'; won: boolean; stars: number };

interface Spawn {
  t: number;
  kind: EnemyKind;
  path: number;
  hpMul: number;
}

export interface Pad {
  x: number;
  y: number;
  tower: Tower | null;
  /** Rides on the harbour ferry. */
  raft?: boolean;
}

const tmp: PathSample = { x: 0, y: 0, tx: 1, ty: 0 };

export class World {
  readonly paths: Path[];
  readonly pads: Pad[];
  readonly enemies: Enemy[] = [];
  readonly soldiers: Soldier[] = [];
  readonly towers: Tower[] = [];
  readonly shots: Shot[] = [];
  readonly swarms: Swarm[] = [];
  events: GameEvent[] = [];
  gold: number;
  lives = START_LIVES;
  /** The lives the lantern started with (20, or fewer on some Kodok missions). */
  readonly startLives: number;
  kills = 0;
  time = 0;
  /** Index of the wave now arriving; -1 before the first one is called. */
  waveIndex = -1;
  /** Seconds until the next wave comes by itself, or null while one is still arriving (or before the first). */
  nextIn: number | null = null;
  nextTotal = 1;
  state: 'play' | 'won' | 'lost' = 'play';
  cooldown: Record<SpellKind, number> = { ember: 0, watch: 0 };
  readonly rng: Rng;
  private queue: Spawn[] = [];
  private ids = 1;
  private readonly hpScale: number;
  readonly ppu: number;
  readonly k: number;
  /** This level's own mechanism. */
  readonly mech: Mech;

  constructor(readonly level: LevelDef, readonly layout: LayoutData, readonly difficulty: Difficulty = 'normal', seed = 7, variant: Variant = 'wide') {
    this.ppu = layout.ppu;
    this.k = layout.k;
    this.paths = layout.paths.map((p) => new Path(p, layout.ppu, layout.k));
    this.pads = layout.pads.map((p) => ({ x: p[0] / layout.ppu, y: p[1] / (layout.ppu * layout.k), tower: null }));
    this.gold = level.startGold;
    this.lives = this.startLives = level.rules?.lives ?? START_LIVES;
    this.rng = new Rng(seed);
    // the two layouts of a level are evened out by how tough their foes are
    this.hpScale = DIFFICULTY_HP[difficulty] * (level.layoutHp?.[variant] ?? 1);
    this.mech = new Mech(this, DIFFICULTY_HP[difficulty]);
  }

  /** Stars for a win: 18+ and 6+ lives of 20 on the campaign, the same shares of the start on a mission. */
  starsNow(): number {
    if (!this.level.rules) return this.lives >= 18 ? 3 : this.lives >= 6 ? 2 : 1;
    const f = this.lives / this.startLives;
    return f >= 0.9 ? 3 : f >= 0.3 ? 2 : 1;
  }

  get totalWaves(): number {
    return this.level.waves.length;
  }

  isBossWave(i: number): boolean {
    const w = this.level.waves[i];
    return !!w && w.groups.some((g) => ENEMIES[g.kind].boss);
  }

  /** What the next wave brings, for the call-wave tooltip. */
  preview(i: number): { kind: EnemyKind; count: number; path: number }[] {
    const w = this.level.waves[i];
    if (!w) return [];
    const m = new Map<string, { kind: EnemyKind; count: number; path: number }>();
    for (const g of w.groups) {
      const key = g.kind + ':' + g.path;
      const e = m.get(key);
      if (e) e.count += g.count;
      else m.set(key, { kind: g.kind, count: g.count, path: g.path });
    }
    return [...m.values()];
  }

  // ------------------------------------------------------------------------------------------ player actions
  towerLevel(t: Tower): TowerLevel {
    return TOWERS[t.kind].levels[t.level];
  }

  canAfford(kind: TowerKind, level = 0): boolean {
    return this.gold >= TOWERS[kind].levels[level].cost;
  }

  /** Whether this kind of tower can go up here at all: a level's own tower only on that level, and one at a time. */
  canBuildKind(kind: TowerKind): boolean {
    const allow = this.level.rules?.towers;
    if (allow && !allow.includes(kind)) return false;
    const home = TOWERS[kind].home;
    return !home || (home === this.level.id && !this.towers.some((t) => t.kind === kind));
  }

  build(padIndex: number, kind: TowerKind): Tower | null {
    const pad = this.pads[padIndex];
    if (!pad || pad.tower || this.state !== 'play' || !this.canBuildKind(kind)) return null;
    const lv = TOWERS[kind].levels[0];
    if (this.gold < lv.cost) return null;
    this.gold -= lv.cost;
    const t: Tower = {
      id: this.ids++, pad: padIndex, kind, level: 0, x: pad.x, y: pad.y, cdT: 0.3, buildT: BUILD_TIME, buildDur: BUILD_TIME,
      invested: lv.cost, rallyX: pad.x, rallyY: pad.y, soldiers: [], respawn: [], shotSeq: 0, aimX: pad.x + 1, aimY: pad.y + 1, alive: true,
      beam: null, beamT: 0,
    };
    const r = this.nearestRoad(pad.x, pad.y);
    t.rallyX = r.x;
    t.rallyY = r.y;
    t.aimX = r.x;
    t.aimY = r.y;
    pad.tower = t;
    this.towers.push(t);
    this.events.push({ type: 'build', tower: t });
    return t;
  }

  upgradeCost(t: Tower): number | null {
    const next = TOWERS[t.kind].levels[t.level + 1];
    return next ? next.cost : null;
  }

  upgrade(t: Tower): boolean {
    const cost = this.upgradeCost(t);
    if (cost === null || t.buildT > 0 || this.gold < cost || this.state !== 'play' || !t.alive) return false;
    this.gold -= cost;
    t.invested += cost;
    t.level++;
    t.buildT = UPGRADE_TIME;
    t.buildDur = UPGRADE_TIME;
    this.events.push({ type: 'upgrade', tower: t });
    return true;
  }

  sellValue(t: Tower): number {
    return Math.round(t.invested * (this.waveIndex < 0 ? 1 : SELL_REFUND));
  }

  sell(t: Tower): boolean {
    if (!t.alive || this.state !== 'play') return false;
    const refund = this.sellValue(t);
    this.gold += refund;
    t.alive = false;
    for (const s of t.soldiers) if (s) this.removeSoldier(s, true);
    this.pads[t.pad].tower = null;
    this.towers.splice(this.towers.indexOf(t), 1);
    this.events.push({ type: 'sell', tower: t, refund });
    return true;
  }

  /** Closest point of any road to a ground position. */
  nearestRoad(x: number, y: number): { x: number; y: number; dist: number; path: number; d: number } {
    let best = { x, y, dist: Infinity, path: 0, d: 0 };
    this.paths.forEach((p, i) => {
      const n = p.nearest(x, y);
      if (n.dist < best.dist) {
        p.at(n.d, tmp);
        best = { x: tmp.x, y: tmp.y, dist: n.dist, path: i, d: n.d };
      }
    });
    return best;
  }

  /** Move a guard post's soldiers. The point must be on a road and inside the post's reach. */
  setRally(t: Tower, x: number, y: number): boolean {
    if (t.kind !== 'guard' || !t.alive) return false;
    const r = this.nearestRoad(x, y);
    if (r.dist > 1.5) return false;
    if (Math.hypot(r.x - t.x, r.y - t.y) > this.towerLevel(t).range) return false;
    // keep a little of the sideways offset the player asked for, so the flag lands where they pointed
    const p = this.paths[r.path];
    const side = clampAbs((x - r.x) * -p.at(r.d, tmp).ty + (y - r.y) * tmp.tx, 0.35);
    t.rallyX = r.x + -tmp.ty * side;
    t.rallyY = r.y + tmp.tx * side;
    this.placeSlots(t);
    this.events.push({ type: 'rally', tower: t });
    return true;
  }

  callWave(): boolean {
    if (this.state !== 'play') return false;
    const next = this.waveIndex + 1;
    if (next >= this.level.waves.length) return false;
    if (this.waveIndex >= 0 && this.nextIn === null) return false;
    let bonus = 0;
    if (this.waveIndex >= 0 && this.nextIn !== null) {
      bonus = Math.max(0, Math.ceil(this.nextIn));
      this.gold += bonus;
      this.cooldown.ember = Math.max(0, this.cooldown.ember - this.nextIn);
      this.cooldown.watch = Math.max(0, this.cooldown.watch - this.nextIn);
      this.mech.cooldown = Math.max(0, this.mech.cooldown - this.nextIn);
    }
    this.startWave(next, bonus);
    return true;
  }

  canCast(kind: SpellKind): boolean {
    return this.state === 'play' && !this.level.rules?.noSpells && this.cooldown[kind] <= 0;
  }

  cast(kind: SpellKind, x: number, y: number): boolean {
    if (!this.canCast(kind)) return false;
    if (kind === 'ember') {
      for (let i = 0; i < EMBER.count; i++) {
        const a = this.rng.range(0, Math.PI * 2);
        const r = Math.sqrt(this.rng.next()) * EMBER.radius * (i === 0 ? 0 : 1);
        const tx = x + Math.cos(a) * r;
        const ty = y + Math.sin(a) * r;
        this.shots.push({
          id: this.ids++, kind: 'meteor', sx: tx, sy: ty, x: tx, y: ty, tx, ty, t: -(i / EMBER.count) * EMBER.over, dur: EMBER.fall,
          target: null, tower: null, dmg: this.rng.range(EMBER.dmg[0], EMBER.dmg[1]), splash: EMBER.splash, level: 0, alive: true,
        });
      }
    } else {
      const r = this.nearestRoad(x, y);
      if (r.dist > 1.8) return false;
      const p = this.paths[r.path];
      p.at(r.d, tmp);
      const fx = -tmp.tx;
      const fy = -tmp.ty;
      for (let i = 0; i < WATCH.count; i++) {
        const side = (i - (WATCH.count - 1) / 2) * 0.8;
        const sx = r.x + -fy * side;
        const sy = r.y + fx * side;
        const s = this.makeSoldier('lamplighter', null, i, sx, sy, WATCH.hp, 0, WATCH.dmg, WATCH.cd);
        s.hx = sx;
        s.hy = sy;
        s.life = WATCH.life;
        s.faceX = fx >= 0 ? 1 : -1;
        this.events.push({ type: 'soldierOut', soldier: s });
      }
      x = r.x;
      y = r.y;
    }
    this.cooldown[kind] = SPELLS[kind].cooldown;
    this.events.push({ type: 'spell', kind, x, y });
    return true;
  }

  // ------------------------------------------------------------------------------------------ waves
  /** How much tougher wave `i` is than the first: a level's foes harden as the night goes on. */
  swell(i: number): number {
    const n = this.level.waves.length;
    return 1 + (this.level.ramp ?? 0) * (n > 1 ? Math.max(0, Math.min(i, n - 1)) / (n - 1) : 0);
  }

  private startWave(i: number, bonus: number): void {
    this.waveIndex = i;
    this.nextIn = null;
    const w = this.level.waves[i];
    for (const g of w.groups) {
      for (let k = 0; k < g.count; k++) {
        this.queue.push({ t: this.time + g.at + k * g.gap, kind: g.kind, path: Math.min(g.path, this.paths.length - 1), hpMul: (g.hpMul ?? 1) * this.swell(i) });
      }
    }
    this.queue.sort((a, b) => a.t - b.t);
    this.events.push({ type: 'wave', index: i, boss: this.isBossWave(i), bonus });
  }

  /** A foe's bounty on the wave now arriving: some levels pay less over their last few waves, when all is built. */
  private payFor(bounty: number): number {
    const late = this.level.latePay;
    if (late === undefined || this.waveIndex <= 0) return bounty;
    const u = Math.max(0, (this.waveIndex / Math.max(1, this.level.waves.length - 1) - 0.65) / 0.35);
    return Math.max(1, Math.round(bounty * (1 + (late - 1) * u)));
  }

  spawnEnemy(kind: EnemyKind, path: number, d: number, lane: number, hpMul: number, split = false): Enemy {
    const def = ENEMIES[kind];
    const hp = Math.round(def.hp * hpMul * this.hpScale * this.level.hp);
    const e: Enemy = {
      id: this.ids++, kind, def, path, d, lane, x: 0, y: 0, tx: 1, ty: 0, hp, maxHp: hp, alive: true, flying: !!def.flying,
      slowT: 0, slowAmt: 0, blocker: null, engaged: false, atkT: def.melee.cd * 0.5, atkSeq: 0, healT: def.heal ? def.heal.cd * 0.6 : 0,
      healSeq: 0, hitSeq: 0, lastHit: 'physical', age: 0, knock: 0, bounty: this.payFor(def.bounty), split,
      mslow: 0, vuln: 1, hurtT: 9, mad: false, sumT: def.summon ? def.summon.cd * 0.7 : 0, sumSeq: 0, forked: false, atWall: false, ph: (this.ids * 0.377) % 1,
      pose: null, poseT: 0, poseSeq: 0, roared: false, shaken: false, swing: -1, melt: 0, meltT: 0, mark: 0, markT: 0, groundT: 0,
    };
    this.place(e);
    this.enemies.push(e);
    this.events.push({ type: 'spawn', enemy: e });
    return e;
  }

  private place(e: Enemy): void {
    const p = this.paths[e.path];
    p.sample(e.d, e.lane * LANE_PX, tmp);
    e.x = tmp.x;
    e.y = tmp.y;
    e.tx = tmp.tx;
    e.ty = tmp.ty;
  }

  // ------------------------------------------------------------------------------------------ combat helpers
  /** Hurt a foe. `pierce` is the share of its armour the blow goes straight through. */
  damage(e: Enemy, amount: number, kind: DamageKind, pierce = 0): void {
    if (!e.alive) return;
    let res = kind === 'physical' ? e.def.armor : kind === 'magic' ? e.def.mres : 0;
    if (kind === 'physical') res *= (1 - pierce) * (e.meltT > 0 ? 1 - e.melt : 1);
    const dmg = Math.max(1, amount * (1 - res) * e.vuln * (e.markT > 0 ? 1 + e.mark : 1));
    e.hp -= dmg;
    e.hitSeq++;
    e.hurtT = 0;
    e.lastHit = kind;
    if (e.hp <= 0) {
      this.kill(e);
      return;
    }
    const rage = e.def.enrage;
    if (rage && !e.mad && e.hp <= e.maxHp * rage.at) {
      e.mad = true;
      this.events.push({ type: 'enrage', enemy: e });
      this.startPose(e, 'rage');
    } else if (e.def.boss && !e.shaken && e.hp <= e.maxHp * 0.5) {
      e.shaken = true;
      this.startPose(e, 'hurt');
    }
  }

  /** Hold a foe on the spot for one of its drawn moments. Whatever blow it had started does not land. */
  private startPose(e: Enemy, pose: Pose): void {
    e.pose = pose;
    e.poseT = POSE_TIME[pose];
    e.poseSeq++;
    e.swing = -1;
    this.events.push({ type: 'pose', enemy: e, pose });
  }

  /** A blast or a shove rocks a foe back on its heels, unless it is already in the middle of something bigger. */
  private stagger(e: Enemy): void {
    if (!e.def.boss && !e.pose) this.startPose(e, 'stagger');
  }

  /** Throw a walker back down its road, out of any fight it was in. */
  shove(e: Enemy, metres: number): void {
    if (e.blocker) this.release(e.blocker);
    for (const s of this.soldiers) if (s.target === e) this.release(s);
    e.knock = Math.max(e.knock, metres);
    this.stagger(e);
  }

  /** Soften a foe's armour for a while (heat or cold water); the deeper of two softenings wins. */
  soften(e: Enemy, amount: number, secs: number): void {
    if (e.meltT <= 0) e.melt = 0;
    e.melt = Math.max(e.melt, amount);
    e.meltT = Math.max(e.meltT, secs);
  }

  /** A harpooned flyer is dragged down to the road, where guards can stop it and shells can reach it. */
  private ground(e: Enemy, secs: number): void {
    if (e.def.boss || !e.def.flying) return;
    if (e.flying) this.events.push({ type: 'grounded', enemy: e, up: false });
    e.flying = false;
    e.groundT = Math.max(e.groundT, secs);
  }

  private liftOff(e: Enemy): void {
    e.groundT = 0;
    e.flying = true;
    if (e.blocker) this.release(e.blocker);
    for (const s of this.soldiers) if (s.target === e) this.release(s);
    this.events.push({ type: 'grounded', enemy: e, up: true });
  }

  /** The ferry has moved the tower that stands on it. */
  carry(t: Tower, x: number, y: number, docked: boolean): void {
    t.x = x;
    t.y = y;
    if (!docked) return;
    const r = this.nearestRoad(x, y);
    t.rallyX = r.x;
    t.rallyY = r.y;
    t.aimX = r.x;
    t.aimY = r.y;
    this.placeSlots(t);
  }

  private kill(e: Enemy): void {
    e.alive = false;
    e.hp = 0;
    if (e.blocker) this.release(e.blocker);
    for (const s of this.soldiers) if (s.target === e) this.release(s);
    this.gold += e.bounty;
    this.kills++;
    this.events.push({ type: 'kill', enemy: e, bounty: e.bounty });
    const sp = e.def.splitInto;
    if (sp) {
      for (let i = 0; i < sp.count; i++) {
        const lane = clampAbs(e.lane + (i === 0 ? -0.45 : 0.45), 1);
        const c = this.spawnEnemy(sp.kind, e.path, Math.max(0, e.d + (i === 0 ? -0.25 : 0.3)), lane, e.maxHp / (e.def.hp * this.hpScale * this.level.hp), true);
        c.age = 0.5;
        c.forked = e.forked;
      }
    }
  }

  private release(s: Soldier): void {
    const e = s.target;
    if (e && s.blocking && e.blocker === s) {
      e.blocker = null;
      e.engaged = false;
    }
    s.target = null;
    s.blocking = false;
  }

  private makeSoldier(kind: SoldierKind, tower: Tower | null, slot: number, x: number, y: number, hp: number, armor: number, dmg: [number, number], cd: number): Soldier {
    const s: Soldier = {
      id: this.ids++, kind, tower, slot, x, y, hx: x, hy: y, hp, maxHp: hp, armor, dmg, cd, atkT: cd * 0.4, atkSeq: 0, hitSeq: 0, swing: -1,
      target: null, blocking: false, state: 'walk', alive: true, life: Infinity, calm: 99, faceX: 1, vx: 0, vy: 0, age: 0,
    };
    this.soldiers.push(s);
    return s;
  }

  private removeSoldier(s: Soldier, faded: boolean): void {
    if (!s.alive) return;
    s.alive = false;
    this.release(s);
    const i = this.soldiers.indexOf(s);
    if (i >= 0) this.soldiers.splice(i, 1);
    if (s.tower && s.tower.alive) {
      s.tower.soldiers[s.slot] = null;
      s.tower.respawn[s.slot] = this.towerLevel(s.tower).respawn ?? 10;
    }
    this.events.push({ type: 'soldierDie', soldier: s, faded });
  }

  /** Work out where each soldier of a guard post stands, in a small wedge facing up the road. */
  private placeSlots(t: Tower): void {
    const r = this.nearestRoad(t.rallyX, t.rallyY);
    this.paths[r.path].at(r.d, tmp);
    const fx = -tmp.tx;
    const fy = -tmp.ty;
    const form = [[0.45, 0], [-0.3, 0.6], [-0.3, -0.6]];
    for (let i = 0; i < t.soldiers.length; i++) {
      const s = t.soldiers[i];
      if (!s) continue;
      const [a, b] = form[i % form.length];
      s.hx = t.rallyX + fx * a + -fy * b;
      s.hy = t.rallyY + fy * a + fx * b;
    }
  }

  private pick(t: Tower, range: number, air: boolean): Enemy | null {
    let best: Enemy | null = null;
    let bestRem = Infinity;
    const r2 = range * range;
    for (const e of this.enemies) {
      if (!e.alive || (e.flying && !air) || e.d < 0.4) continue;
      const dx = e.x - t.x;
      const dy = e.y - t.y;
      if (dx * dx + dy * dy > r2) continue;
      const rem = this.paths[e.path].length - e.d;
      if (rem < bestRem) {
        bestRem = rem;
        best = e;
      }
    }
    return best;
  }

  private roll(d: [number, number]): number {
    return this.rng.range(d[0], d[1]);
  }

  speedOf(e: Enemy): number {
    const slow = Math.max(e.slowT > 0 ? e.slowAmt : 0, e.mslow) * (1 - (e.def.slowRes ?? 0));
    return e.def.speed * (e.mad && e.def.enrage ? e.def.enrage.speed : 1) * (1 - slow);
  }

  // ------------------------------------------------------------------------------------------ the step
  step(dt: number): void {
    if (this.state !== 'play') return;
    this.time += dt;
    for (const k of ['ember', 'watch'] as const) if (this.cooldown[k] > 0) this.cooldown[k] = Math.max(0, this.cooldown[k] - dt);

    // arrivals
    while (this.queue.length && this.queue[0].t <= this.time) {
      const s = this.queue.shift()!;
      this.spawnEnemy(s.kind, s.path, -0.6, this.rng.range(-1, 1), s.hpMul);
    }
    if (this.waveIndex >= 0 && this.nextIn === null && this.queue.length === 0 && this.waveIndex < this.level.waves.length - 1) {
      this.nextIn = this.level.waves[this.waveIndex].next;
      this.nextTotal = this.nextIn;
    }
    if (this.nextIn !== null) {
      this.nextIn -= dt;
      if (this.nextIn <= 0) this.startWave(this.waveIndex + 1, 0);
    }

    this.mech.step(dt);
    this.stepEnemies(dt);
    this.stepSoldiers(dt);
    this.stepTowers(dt);
    this.stepShots(dt);
    this.stepSwarms(dt);

    // sweep the dead
    for (let i = this.enemies.length - 1; i >= 0; i--) if (!this.enemies[i].alive) this.enemies.splice(i, 1);
    for (let i = this.shots.length - 1; i >= 0; i--) if (!this.shots[i].alive) this.shots.splice(i, 1);
    for (let i = this.swarms.length - 1; i >= 0; i--) if (!this.swarms[i].alive) this.swarms.splice(i, 1);

    if (this.lives <= 0) {
      this.lives = 0;
      this.state = 'lost';
      this.events.push({ type: 'end', won: false, stars: 0 });
    } else if (this.waveIndex === this.level.waves.length - 1 && this.queue.length === 0 && this.enemies.length === 0) {
      this.state = 'won';
      this.events.push({ type: 'end', won: true, stars: this.starsNow() });
    }
  }

  private stepEnemies(dt: number): void {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.age += dt;
      if (e.slowT > 0) e.slowT -= dt;
      if (e.meltT > 0) e.meltT -= dt;
      if (e.markT > 0) e.markT -= dt;
      if (e.groundT > 0) {
        e.groundT -= dt;
        if (e.groundT <= 0) this.liftOff(e);
      }
      if (e.knock > 0) {
        const back = Math.min(e.knock, 5 * dt);
        e.d = Math.max(0, e.d - back);
        e.knock -= back;
      }
      if (e.poseT > 0) {
        e.poseT -= dt;
        if (e.poseT <= 0) {
          e.poseT = 0;
          e.pose = null;
        }
      }
      const b = e.blocker;
      if (b && !b.alive) {
        e.blocker = null;
        e.engaged = false;
      }
      // the big one stops to announce itself once it is in sight
      if (e.def.boss && !e.roared && e.d >= ROAR_AT && !e.engaged && e.poseT <= 0) {
        e.roared = true;
        this.startPose(e, 'roar');
      }
      if (e.swing > 0) {
        e.swing -= dt;
        if (e.swing <= 0) this.landBlow(e);
      }
      const posing = e.poseT > 0;
      if (e.blocker && e.engaged) {
        if (!posing) {
          e.atkT -= dt;
          if (e.atkT <= 0) {
            e.atkT = e.def.melee.cd;
            this.swingAt(e);
          }
        }
      } else {
        this.mech.route(e);
        const stop = this.mech.wallStop(e);
        if (stop !== Infinity && e.d >= stop - 1e-3) {
          // the ice is in the way: stand and hack at it
          e.atWall = true;
          if (!posing) {
            e.atkT -= dt;
            if (e.atkT <= 0) {
              e.atkT = e.def.melee.cd;
              this.swingAt(e);
            }
          }
        } else {
          e.atWall = false;
          if (!posing) {
            let go = this.speedOf(e) * dt;
            if (e.def.hop) {
              const ph = hopPhase(e);
              go = ph >= HOP_AIR[0] && ph < HOP_AIR[1] ? go / (HOP_AIR[1] - HOP_AIR[0]) : 0;
            }
            e.d = Math.min(e.d + go, stop);
          }
        }
        if (e.d >= this.paths[e.path].length - this.layout.gate) {
          e.alive = false;
          if (e.blocker) this.release(e.blocker);
          this.lives -= e.def.lives;
          this.events.push({ type: 'leak', enemy: e, lives: e.def.lives });
          continue;
        }
      }
      e.hurtT += dt;
      const regen = e.def.regen;
      if (regen && e.hurtT > 2.5 && e.hp < e.maxHp && e.markT <= 0) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * regen * dt);
      const sm = e.def.summon;
      if (sm && !posing) {
        e.sumT -= dt;
        if (e.sumT <= 0 && e.d > 3 && e.d < this.paths[e.path].length - 4) {
          e.sumT = sm.cd;
          e.sumSeq++;
          this.startPose(e, 'summon');
          const helpers: Enemy[] = [];
          for (let i = 0; i < sm.count; i++) {
            const lane = clampAbs(e.lane + (i - (sm.count - 1) / 2) * 0.7, 1);
            const c = this.spawnEnemy(sm.kind, e.path, Math.max(0, e.d - 1.1 - (i % 2) * 0.5), lane, this.swell(this.waveIndex), true);
            c.forked = e.forked;
            c.bounty = Math.max(1, Math.round(c.bounty * 0.4));
            helpers.push(c);
          }
          this.events.push({ type: 'summon', enemy: e, helpers });
        }
      }
      const h = e.def.heal;
      if (h && e.poseT <= 0) {
        e.healT -= dt;
        if (e.healT <= 0) {
          const got: Enemy[] = [];
          for (const o of this.enemies) {
            if (o === e || !o.alive || o.hp >= o.maxHp) continue;
            if (Math.hypot(o.x - e.x, o.y - e.y) <= h.radius) {
              o.hp = Math.min(o.maxHp, o.hp + h.amount * (o.def.boss ? 3 : 1));
              got.push(o);
            }
          }
          if (got.length) {
            e.healT = h.cd;
            e.healSeq++;
            this.events.push({ type: 'heal', enemy: e, targets: got });
            this.startPose(e, 'cast');
          } else e.healT = 0.5;
        }
      }
      this.place(e);
    }
  }

  private swingAt(e: Enemy): void {
    e.atkSeq++;
    e.swing = swingTime(e.def);
  }

  /** The drawn blow comes down: whoever is still in front of it takes it. */
  private landBlow(e: Enemy): void {
    e.swing = -1;
    if (e.blocker && e.engaged) {
      const s = e.blocker;
      s.hp -= this.roll(e.def.melee.dmg) * (1 - s.armor);
      s.hitSeq++;
      s.calm = 0;
      this.events.push({ type: 'melee', x: s.x, y: s.y, by: 'enemy' });
      if (s.hp <= 0) this.removeSoldier(s, false);
    } else if (e.atWall) {
      this.mech.hitWall(this.roll(e.def.melee.dmg) * (e.def.boss ? 4 : 1.6));
    }
  }

  private stepSoldiers(dt: number): void {
    for (let i = this.soldiers.length - 1; i >= 0; i--) {
      const s = this.soldiers[i];
      s.age += dt;
      s.calm += dt;
      if (s.life !== Infinity) {
        s.life -= dt;
        if (s.life <= 0) {
          this.removeSoldier(s, true);
          continue;
        }
      }
      if (s.swing > 0) {
        s.swing -= dt;
        if (s.swing <= 0) {
          s.swing = -1;
          const t = s.target;
          if (t && t.alive && Math.hypot(t.x - s.x, t.y - s.y) <= CONTACT + 0.3) {
            this.events.push({ type: 'melee', x: t.x, y: t.y, by: 'soldier' });
            this.damage(t, this.roll(s.dmg), 'physical');
          }
        }
      }
      let e = s.target;
      if (e && (!e.alive || (s.blocking && e.blocker !== s) || (!s.blocking && !e.engaged))) {
        this.release(s);
        e = null;
      }
      if (!e) {
        // first choice: someone nobody is holding yet (the one nearest the lantern); otherwise help a friend
        let best: Enemy | null = null;
        let bestRem = Infinity;
        let help: Enemy | null = null;
        let helpD = Infinity;
        for (const o of this.enemies) {
          if (!o.alive || o.flying || o.d < 0.2) continue;
          const dd = Math.hypot(o.x - s.hx, o.y - s.hy);
          if (dd > ENGAGE_R) continue;
          if (!o.blocker) {
            const rem = this.paths[o.path].length - o.d;
            if (rem < bestRem) {
              bestRem = rem;
              best = o;
            }
          } else if (o.engaged && dd < helpD) {
            helpD = dd;
            help = o;
          }
        }
        if (best) {
          best.blocker = s;
          s.target = best;
          s.blocking = true;
          e = best;
        } else if (help) {
          s.target = help;
          s.blocking = false;
          e = help;
        }
      }
      let gx = s.hx;
      let gy = s.hy;
      if (e) {
        if (s.blocking) {
          gx = e.x + e.tx * 0.78;
          gy = e.y + e.ty * 0.78;
        } else {
          const side = s.slot % 2 === 0 ? 1 : -1;
          gx = e.x + e.tx * 0.25 + -e.ty * 0.75 * side;
          gy = e.y + e.ty * 0.25 + e.tx * 0.75 * side;
        }
      }
      const dx = gx - s.x;
      const dy = gy - s.y;
      const dist = Math.hypot(dx, dy);
      const sp = SOLDIERS[s.kind].speed;
      if (dist > 0.06) {
        const step = Math.min(dist, sp * dt);
        s.vx = (dx / dist) * sp;
        s.vy = (dy / dist) * sp;
        s.x += (dx / dist) * step;
        s.y += (dy / dist) * step;
        if (Math.abs(dx) > 0.05) s.faceX = dx > 0 ? 1 : -1;
        s.state = e ? 'engage' : 'walk';
      } else {
        s.vx = 0;
        s.vy = 0;
        s.state = 'idle';
      }
      if (e) {
        const de = Math.hypot(e.x - s.x, e.y - s.y);
        if (de <= CONTACT) {
          if (s.blocking) e.engaged = true;
          if (dist <= 0.3) s.state = 'fight';
          if (Math.abs(e.x - s.x) > 0.05) s.faceX = e.x > s.x ? 1 : -1;
          s.atkT -= dt * (s.tower ? this.mech.hasteOf(s.tower) : 1);
          if (s.atkT <= 0) {
            s.atkT = s.cd;
            s.atkSeq++;
            s.swing = SWING;
          }
        }
      } else if (s.state === 'idle' && s.calm > 3 && s.hp < s.maxHp) {
        s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.12 * dt);
      }
    }
  }

  private stepTowers(dt: number): void {
    for (const t of this.towers) {
      if (t.buildT > 0) {
        t.buildT -= dt;
        if (t.buildT > 0) continue;
        t.buildT = 0;
        const lv = this.towerLevel(t);
        if (t.kind === 'guard') {
          const n = lv.soldiers ?? 3;
          for (let i = 0; i < n; i++) {
            const s = t.soldiers[i];
            if (s) {
              // promoted on the spot
              s.maxHp = lv.soldierHp ?? 50;
              s.hp = s.maxHp;
              s.armor = lv.soldierArmor ?? 0;
              s.dmg = lv.dmg;
              s.cd = lv.cd;
            } else if (t.respawn[i] === undefined) {
              t.soldiers[i] = null;
              t.respawn[i] = 0.15 + i * 0.35;
            }
          }
        }
        this.events.push({ type: 'ready', tower: t });
        continue;
      }
      const lv = this.towerLevel(t);
      if (t.kind === 'guard') {
        for (let i = 0; i < t.soldiers.length; i++) {
          if (t.soldiers[i]) continue;
          t.respawn[i] -= dt * this.mech.hasteOf(t);
          if (t.respawn[i] <= 0) {
            const s = this.makeSoldier('wickguard', t, i, t.x, t.y + 0.35, lv.soldierHp ?? 50, lv.soldierArmor ?? 0, lv.dmg, lv.cd);
            t.soldiers[i] = s;
            this.placeSlots(t);
            this.events.push({ type: 'soldierOut', soldier: s });
          }
        }
        continue;
      }
      if (t.kind === 'hearth') {
        this.stepHearth(t, lv, dt);
        continue;
      }
      if (t.kind === 'mirror') {
        this.stepMirror(t, lv, dt);
        continue;
      }
      t.cdT -= dt * this.mech.hasteOf(t);
      if (t.cdT > 0) continue;
      const def = TOWERS[t.kind];
      if (t.kind === 'orrery') {
        const got = this.markFoes(t, lv);
        t.cdT = got.length ? lv.cd : 0.1;
        if (got.length) {
          t.shotSeq++;
          this.events.push({ type: 'marked', tower: t, targets: got });
        }
        continue;
      }
      const e = t.kind === 'heron' ? this.pickHeron(t, lv.range) : t.kind === 'beehive' ? this.pickPack(t, lv.range) : this.pick(t, lv.range, def.hitsAir);
      if (!e) {
        t.cdT = 0.08;
        continue;
      }
      t.cdT = lv.cd;
      t.shotSeq++;
      t.aimX = e.x;
      t.aimY = e.y;
      if (t.kind === 'archer') {
        const dist = Math.hypot(e.x - t.x, e.y - t.y);
        const shot: Shot = {
          id: this.ids++, kind: 'arrow', sx: t.x, sy: t.y, x: t.x, y: t.y, tx: e.x, ty: e.y, t: 0, dur: Math.max(0.2, dist / ARROW_SPEED),
          target: e, tower: t, dmg: this.roll(lv.dmg), splash: 0, level: t.level, alive: true,
        };
        this.shots.push(shot);
        this.events.push({ type: 'shoot', tower: t, shot });
      } else if (t.kind === 'bombard' || t.kind === 'quench') {
        const dist = Math.hypot(e.x - t.x, e.y - t.y);
        const dur = t.kind === 'quench' ? 0.45 + dist * 0.04 : 0.8 + dist * 0.05;
        // lead the target: where will it be when the shell comes down?
        let ax = e.x;
        let ay = e.y;
        if (!e.engaged) {
          const p = this.paths[e.path];
          p.sample(Math.min(p.length, e.d + this.speedOf(e) * dur), e.lane * LANE_PX, tmp);
          ax = tmp.x;
          ay = tmp.y;
        }
        t.aimX = ax;
        t.aimY = ay;
        const shot: Shot = {
          id: this.ids++, kind: t.kind === 'quench' ? 'jet' : 'shell', sx: t.x, sy: t.y, x: t.x, y: t.y, tx: ax, ty: ay, t: 0, dur, target: null, tower: t,
          dmg: this.roll(lv.dmg), splash: lv.splash ?? 1.5, level: t.level, alive: true,
        };
        this.shots.push(shot);
        this.events.push({ type: 'shoot', tower: t, shot });
      } else if (t.kind === 'heron') {
        const dist = Math.hypot(e.x - t.x, e.y - t.y);
        const shot: Shot = {
          id: this.ids++, kind: 'heron', sx: t.x, sy: t.y, x: t.x, y: t.y, tx: e.x, ty: e.y, t: 0, dur: Math.max(0.25, dist / HERON_SPEED),
          target: e, tower: t, dmg: this.roll(lv.dmg), splash: 0, level: t.level, alive: true,
        };
        this.shots.push(shot);
        this.events.push({ type: 'shoot', tower: t, shot });
      } else if (t.kind === 'harpoon') {
        // aim where the foe will be, and fly on past it through whatever else is in the line
        let ax = e.x;
        let ay = e.y;
        if (!e.engaged) {
          const p = this.paths[e.path];
          p.sample(Math.min(p.length, e.d + this.speedOf(e) * (Math.hypot(e.x - t.x, e.y - t.y) / HARPOON_SPEED)), e.lane * LANE_PX, tmp);
          ax = tmp.x;
          ay = tmp.y;
        }
        const a = Math.atan2(ay - t.y, ax - t.x);
        const len = lv.range + 1.5;
        t.aimX = ax;
        t.aimY = ay;
        const shot: Shot = {
          id: this.ids++, kind: 'harpoon', sx: t.x, sy: t.y, x: t.x, y: t.y, tx: t.x + Math.cos(a) * len, ty: t.y + Math.sin(a) * len, t: 0,
          dur: len / HARPOON_SPEED, target: e, tower: t, dmg: this.roll(lv.dmg), splash: 0, level: t.level, alive: true, hit: [],
        };
        this.shots.push(shot);
        this.events.push({ type: 'shoot', tower: t, shot });
      } else if (t.kind === 'beehive') {
        this.swarms.push({
          id: this.ids++, tower: t, x: t.x, y: t.y, target: e, life: lv.dur ?? 3, tick: 0, arrived: false, home: false, dmg: lv.dmg, r: lv.splash ?? 1.1,
          level: t.level, alive: true,
        });
        this.events.push({ type: 'shoot', tower: t, shot: null });
      } else {
        // storm spire: the bolt lands at once and leaps on
        const chain: Enemy[] = [e];
        let cur = e;
        const hops = lv.chains ?? 2;
        const cr = lv.chainRange ?? 2.4;
        for (let i = 0; i < hops; i++) {
          let nb: Enemy | null = null;
          let nd = cr;
          for (const o of this.enemies) {
            if (!o.alive || chain.includes(o)) continue;
            const dd = Math.hypot(o.x - cur.x, o.y - cur.y);
            if (dd < nd) {
              nd = dd;
              nb = o;
            }
          }
          if (!nb) break;
          chain.push(nb);
          cur = nb;
        }
        this.events.push({ type: 'bolt', tower: t, chain: chain.slice() });
        this.events.push({ type: 'shoot', tower: t, shot: null });
        const base = this.roll(lv.dmg);
        chain.forEach((o, i) => {
          const slow = (lv.slow ?? 0.25) * (o.def.boss ? 0.5 : 1);
          if (slow >= o.slowAmt || o.slowT <= 0) o.slowAmt = slow;
          o.slowT = lv.slowTime ?? 1.2;
          this.damage(o, base * Math.pow(0.78, i), 'magic');
        });
      }
    }
  }

  /** A hearth's heat is always on: armour softens on everything near it, and every half second it singes them. */
  private stepHearth(t: Tower, lv: TowerLevel, dt: number): void {
    t.cdT -= dt * this.mech.hasteOf(t);
    const tick = t.cdT <= 0;
    if (tick) t.cdT = lv.cd;
    const r2 = lv.range * lv.range;
    let any = false;
    for (const e of this.enemies) {
      if (!e.alive || e.flying || e.d < 0.4) continue;
      const dx = e.x - t.x;
      const dy = e.y - t.y;
      if (dx * dx + dy * dy > r2) continue;
      this.soften(e, lv.melt ?? 0.4, HEAT_LINGER);
      if (tick) {
        this.damage(e, this.roll(lv.dmg), 'magic');
        any = true;
      }
    }
    if (any) t.shotSeq++;
  }

  /** A sun mirror holds its ray on one foe, hotter the longer it holds, and only lets go when the foe does. */
  private stepMirror(t: Tower, lv: TowerLevel, dt: number): void {
    const b = t.beam;
    if (b && (!b.alive || Math.hypot(b.x - t.x, b.y - t.y) > lv.range + 0.3)) t.beam = null;
    if (!t.beam) {
      t.beam = this.pick(t, lv.range, true);
      t.beamT = 0;
      if (t.beam) t.shotSeq++;
    }
    const e = t.beam;
    if (!e) return;
    t.beamT += dt;
    t.aimX = e.x;
    t.aimY = e.y;
    t.cdT -= dt * this.mech.hasteOf(t);
    if (t.cdT > 0) return;
    t.cdT = lv.cd;
    const heat = 1 + ((lv.ramp ?? 3) - 1) * Math.min(1, t.beamT / RAY_WARM);
    this.damage(e, lv.dmg[0] * lv.cd * heat, 'true');
  }

  /** The orrery marks the foes nearest the lantern (the ones every tower is shooting at), bosses first, that are not already marked. */
  private markFoes(t: Tower, lv: TowerLevel): Enemy[] {
    const r2 = lv.range * lv.range;
    const cand: Enemy[] = [];
    for (const e of this.enemies) {
      if (!e.alive || e.d < 0.4 || e.markT > 1) continue;
      const dx = e.x - t.x;
      const dy = e.y - t.y;
      if (dx * dx + dy * dy <= r2) cand.push(e);
    }
    const rem = (e: Enemy): number => (e.def.boss ? -1000 : 0) + this.paths[e.path].length - e.d;
    cand.sort((a, b) => rem(a) - rem(b));
    const got = cand.slice(0, lv.targets ?? 2);
    for (const e of got) {
      e.mark = Math.max(e.markT > 0 ? e.mark : 0, lv.mark ?? 0.25);
      e.markT = lv.dur ?? 4;
    }
    return got;
  }

  /** The heron goes for healers first, then whatever is nearest the lantern. */
  private pickHeron(t: Tower, range: number): Enemy | null {
    let best: Enemy | null = null;
    let bestScore = -Infinity;
    const r2 = range * range;
    for (const e of this.enemies) {
      if (!e.alive || e.d < 0.4) continue;
      const dx = e.x - t.x;
      const dy = e.y - t.y;
      if (dx * dx + dy * dy > r2) continue;
      const score = (e.def.heal ? 2000 : 0) - (this.paths[e.path].length - e.d);
      if (score > bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  /** Bees go for the thickest knot of foes that no other swarm is already on. */
  private pickPack(t: Tower, range: number): Enemy | null {
    let best: Enemy | null = null;
    let bestScore = -Infinity;
    const r2 = range * range;
    for (const e of this.enemies) {
      if (!e.alive || e.d < 0.4) continue;
      const dx = e.x - t.x;
      const dy = e.y - t.y;
      if (dx * dx + dy * dy > r2) continue;
      let n = 0;
      for (const o of this.enemies) if (o.alive && Math.hypot(o.x - e.x, o.y - e.y) < 1.6) n++;
      for (const sw of this.swarms) if (sw.alive && sw.target === e) n -= 3;
      const score = n * 10 - (this.paths[e.path].length - e.d) * 0.1;
      if (score > bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  /** True while a hopper is in the air. */
  midLeap(e: Enemy): boolean {
    if (!e.def.hop) return false;
    const ph = hopPhase(e);
    return ph >= HOP_AIR[0] && ph < HOP_AIR[1];
  }

  private stepSwarms(dt: number): void {
    for (const s of this.swarms) {
      if (!s.alive) continue;
      let e = s.target;
      if (!s.home && (!e || !e.alive)) {
        // its foe is gone: on to the nearest of the pack, or home if there is none
        e = null;
        let nd = SWARM_HOP;
        for (const o of this.enemies) {
          if (!o.alive || o.d < 0.4) continue;
          const d = Math.hypot(o.x - s.x, o.y - s.y);
          if (d < nd) {
            nd = d;
            e = o;
          }
        }
        s.target = e;
        if (!e) s.home = true;
      }
      const gx = s.home ? s.tower.x : e!.x;
      const gy = s.home ? s.tower.y : e!.y;
      const dx = gx - s.x;
      const dy = gy - s.y;
      const d = Math.hypot(dx, dy);
      const stepLen = SWARM_SPEED * dt;
      if (d > stepLen) {
        s.x += (dx / d) * stepLen;
        s.y += (dy / d) * stepLen;
      } else {
        s.x = gx;
        s.y = gy;
      }
      if (s.home) {
        if (d <= stepLen || !s.tower.alive) s.alive = false;
        continue;
      }
      if (!s.arrived && d < 0.6) s.arrived = true;
      if (!s.arrived) continue;
      s.life -= dt;
      s.tick -= dt;
      if (s.tick <= 0) {
        s.tick = STING;
        for (const o of this.enemies) {
          if (!o.alive || Math.hypot(o.x - s.x, o.y - s.y) - o.def.radius * 0.5 > s.r) continue;
          this.damage(o, this.roll(s.dmg), 'physical');
        }
      }
      if (s.life <= 0) s.home = true;
    }
  }

  private stepShots(dt: number): void {
    for (const s of this.shots) {
      if (!s.alive) continue;
      s.t += dt;
      if (s.t < 0) continue;
      const u = Math.min(1, s.t / s.dur);
      if (s.kind === 'arrow' || s.kind === 'heron') {
        const e = s.target;
        if (e && e.alive) {
          s.tx = e.x;
          s.ty = e.y;
        }
        s.x = s.sx + (s.tx - s.sx) * u;
        s.y = s.sy + (s.ty - s.sy) * u;
        if (u >= 1) {
          s.alive = false;
          let hit = !!e && e.alive;
          if (s.kind === 'heron') {
            // its prey fell before it got there: it takes the nearest one beside it instead
            let prey = hit ? e : null;
            if (!prey) {
              let nd = 1.6;
              for (const o of this.enemies) {
                const d = Math.hypot(o.x - s.tx, o.y - s.ty);
                if (o.alive && d < nd) {
                  nd = d;
                  prey = o;
                }
              }
              hit = !!prey;
            }
            this.events.push({ type: 'strike', tower: s.tower, enemy: prey, x: prey ? prey.x : s.tx, y: prey ? prey.y : s.ty, hit });
            // healers are what it hunts, and a hopper in mid-leap cannot dodge
            if (prey) this.damage(prey, s.dmg * (prey.def.heal || this.midLeap(prey) ? 2 : 1), 'physical');
          } else {
            this.events.push({ type: 'arrowEnd', x: s.tx, y: s.ty, hit, enemy: hit ? e : null });
            if (hit) this.damage(e!, s.dmg, 'physical');
          }
        }
      } else if (s.kind === 'harpoon') {
        const px = s.x;
        const py = s.y;
        s.x = s.sx + (s.tx - s.sx) * u;
        s.y = s.sy + (s.ty - s.sy) * u;
        const lv = TOWERS[s.tower?.kind ?? 'harpoon'].levels[s.level];
        const hit = s.hit!;
        for (const e of this.enemies) {
          if (!e.alive || e.d < 0.4 || hit.includes(e)) continue;
          if (segDist(px, py, s.x, s.y, e.x, e.y) > e.def.radius + 0.3) continue;
          hit.push(e);
          this.events.push({ type: 'pierce', enemy: e });
          if (e.flying) this.ground(e, lv.ground ?? 3);
          this.damage(e, s.dmg * Math.pow(0.82, hit.length - 1), 'physical', lv.pierce ?? 0.5);
        }
        if (u >= 1) s.alive = false;
      } else if (s.kind === 'jet') {
        s.x = s.sx + (s.tx - s.sx) * u;
        s.y = s.sy + (s.ty - s.sy) * u;
        if (u >= 1) {
          s.alive = false;
          const lv = TOWERS.quench.levels[s.level];
          this.events.push({ type: 'blast', x: s.tx, y: s.ty, r: s.splash, from: 'jet', level: s.level });
          for (const e of this.enemies) {
            if (!e.alive || e.flying) continue;
            if (Math.hypot(e.x - s.tx, e.y - s.ty) - e.def.radius * 0.6 > s.splash) continue;
            const slow = (lv.slow ?? 0.3) * (e.def.boss ? 0.5 : 1);
            if (slow >= e.slowAmt || e.slowT <= 0) e.slowAmt = slow;
            e.slowT = Math.max(e.slowT, lv.slowTime ?? 2);
            // slag cools brittle
            this.soften(e, Math.min(0.9, (lv.melt ?? 0.4) * (e.def.hot ? 1.6 : 1)), lv.dur ?? 4);
            this.damage(e, s.dmg, 'physical');
          }
        }
      } else {
        s.x = s.sx + (s.tx - s.sx) * u;
        s.y = s.sy + (s.ty - s.sy) * u;
        if (u >= 1) {
          s.alive = false;
          const meteor = s.kind === 'meteor';
          this.events.push({ type: 'blast', x: s.tx, y: s.ty, r: s.splash, from: s.kind, level: s.level });
          for (const e of this.enemies) {
            if (!e.alive || (e.flying && !meteor)) continue;
            const dd = Math.hypot(e.x - s.tx, e.y - s.ty) - e.def.radius * 0.6;
            if (dd > s.splash) continue;
            const f = 1 - 0.5 * Math.max(0, dd) / s.splash;
            if (!e.def.boss && !e.engaged) {
              e.knock = Math.max(e.knock, 0.35 * f);
              this.stagger(e);
            }
            this.damage(e, s.dmg * f, meteor ? 'true' : 'physical');
          }
        }
      }
    }
  }
}

/** Distance from point (x, y) to the segment from (ax, ay) to (bx, by). */
function segDist(ax: number, ay: number, bx: number, by: number, x: number, y: number): number {
  const vx = bx - ax;
  const vy = by - ay;
  const l2 = vx * vx + vy * vy;
  const u = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / l2)) : 0;
  return Math.hypot(ax + vx * u - x, ay + vy * u - y);
}

function clampAbs(v: number, m: number): number {
  return v < -m ? -m : v > m ? m : v;
}
