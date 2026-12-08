import { ENEMIES, POWERS, SPELLS, TOWER_ORDER, TOWERS } from '../data/defs';
import type { EnemyDef, EnemyKind, SpellKind, TowerKind, TowerLevel } from '../data/types';
import type { Game } from '../game/game';
import { faceOf, portraitKey } from '../game/sprites';
import type { Atlas } from '../render/atlas';
import type { Tower } from '../sim/world';
import { h, icon, portrait } from './el';

export interface HudHost {
  togglePause(): void;
  toggleSpeed(): void;
  sfx(name: string, pan?: number, gain?: number): void;
  /** True the first time a kind of foe is ever met; the host remembers. */
  firstMeeting(kind: EnemyKind): boolean;
  touch(): boolean;
}

const TOWER_ICON: Record<TowerKind, string> = {
  archer: 'bow', guard: 'shield', storm: 'bolt', bombard: 'bomb',
  beehive: 'u_beehive', heron: 'u_heron', hearth: 'u_hearth', harpoon: 'u_harpoon', mirror: 'u_mirror', quench: 'u_quench', orrery: 'u_orrery',
};
const SPELL_ICON: Record<SpellKind, string> = { ember: 'ember', watch: 'watch' };
const TIER = ['I', 'II', 'III'];
const DAMAGE_WORD = { physical: 'Arrows and iron', magic: 'Lightning', true: 'Burns through armour' } as const;

const fmt = (n: number): string => (Math.round(n * 10) / 10).toString();

interface MenuItem {
  btn: HTMLButtonElement;
  cost: HTMLElement | null;
  /** Refresh affordability and the like; called every frame while the menu is open. */
  sync(): void;
}

/** Everything drawn over the playfield while a level is being played. */
export class Hud {
  readonly root: HTMLElement;
  private game: Game | null = null;
  private readonly statLives: HTMLElement;
  private readonly statGold: HTMLElement;
  private readonly statWave: HTMLElement;
  private readonly statKills: HTMLElement;
  private readonly vLives: HTMLElement;
  private readonly vGold: HTMLElement;
  private readonly vWave: HTMLElement;
  private readonly vWaveOf: HTMLElement;
  private readonly vKills: HTMLElement;
  private readonly speedBtn: HTMLButtonElement;
  private readonly speedTag: HTMLElement;
  private readonly spellBtn: Record<SpellKind, HTMLButtonElement>;
  private readonly missionTag: HTMLElement;
  private readonly spellCool: Record<SpellKind, HTMLElement>;
  private readonly spellSecs: Record<SpellKind, HTMLElement>;
  private readonly spellWas: Record<SpellKind, boolean> = { ember: true, watch: true };
  /** The level's own power: the third button, and little markers on the things it works. */
  private readonly powerBtn: HTMLButtonElement;
  private readonly powerIcon: HTMLImageElement;
  private readonly powerCool: HTMLElement;
  private readonly powerSecs: HTMLElement;
  private powerWas = true;
  private readonly marks: HTMLButtonElement[] = [];
  private readonly markLayer: HTMLElement;
  private readonly waveBtn: HTMLButtonElement;
  private readonly waveFill: SVGCircleElement;
  private readonly waveInfo: HTMLElement;
  private readonly incoming: HTMLElement;
  private readonly waveTag: HTMLElement;
  private readonly menu: HTMLElement;
  private readonly card: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly hintText: HTMLElement;
  private readonly banner: HTMLElement;
  private readonly foe: HTMLElement;
  private readonly fly: HTMLElement;
  private readonly hurt: HTMLElement;
  private readonly gates: HTMLButtonElement[] = [];
  private readonly gateLayer: HTMLElement;

  private last = { lives: -1, gold: -1, wave: -2, kills: -1, speed: 0, next: -2, tag: '', hint: '' };
  private items: MenuItem[] = [];
  private menuFor: 'pad' | 'tower' | null = null;
  private confirm: string | null = null;
  private cardKey = '';
  private cardSticky = false;
  private pendingGold = 0;
  private foeQueue: EnemyKind[] = [];
  private foeTimer = 0;
  private foeShown = false;
  private gatePaths: number[] = [];

  constructor(parent: HTMLElement, private readonly atlas: Atlas, private readonly host: HudHost) {
    const stat = (cls: string, ic: string, ...kids: (HTMLElement | string)[]): HTMLElement => h('div.stat.' + cls, icon(ic), ...kids);
    this.vLives = h('b', '20');
    this.vGold = h('b', '0');
    this.vWave = h('b', '0');
    this.vWaveOf = h('i', '/10');
    this.vKills = h('b', '0');
    this.statLives = stat('lives', 'lantern', this.vLives);
    this.statGold = stat('gold', 'coin', this.vGold);
    this.statWave = stat('wave', 'horn', this.vWave, this.vWaveOf);
    this.statKills = stat('kills', 'sword', this.vKills);
    this.statLives.title = 'Lantern flame';
    this.statGold.title = 'Gold';
    this.statWave.title = 'Wave';
    this.statKills.title = 'Foes snuffed out';

    this.speedTag = h('span.tag', '×2');
    this.speedBtn = h<'button'>('button.rbtn', { 'aria-label': 'Game speed', onClick: () => this.host.toggleSpeed() }, icon('fast'), this.speedTag);
    const pauseBtn = h<'button'>('button.rbtn', { 'aria-label': 'Pause', onClick: () => this.host.togglePause() }, icon('pause'));

    const mkSpell = (kind: SpellKind, key: string): HTMLButtonElement => {
      const b = h<'button'>('button.rbtn.big.spell', { 'aria-label': SPELLS[kind].name }, icon(SPELL_ICON[kind]), h('span.cool'), h('span.secs'), h('span.key', key));
      b.addEventListener('click', () => {
        this.game?.armSpell(kind);
      });
      b.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'mouse') this.showSpellCard(kind);
      });
      b.addEventListener('pointerleave', () => this.hideCard());
      return b;
    };
    this.spellBtn = { ember: mkSpell('ember', 'Q'), watch: mkSpell('watch', 'W') };
    this.spellCool = { ember: this.spellBtn.ember.querySelector('.cool')!, watch: this.spellBtn.watch.querySelector('.cool')! };
    this.spellSecs = { ember: this.spellBtn.ember.querySelector('.secs')!, watch: this.spellBtn.watch.querySelector('.secs')! };

    this.powerIcon = icon('lantern');
    this.powerCool = h('span.cool');
    this.powerSecs = h('span.secs');
    this.powerBtn = h<'button'>('button.rbtn.big.spell.power', { 'aria-label': 'Level power' }, this.powerIcon, this.powerCool, this.powerSecs, h('span.key', 'E'));
    this.powerBtn.addEventListener('click', () => this.game?.usePower());
    this.powerBtn.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse') this.showPowerCard();
    });
    this.powerBtn.addEventListener('pointerleave', () => this.hideCard());
    this.markLayer = h('div');

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    const mkC = (cls: string): SVGCircleElement => {
      const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      c.setAttribute('cx', '50');
      c.setAttribute('cy', '50');
      c.setAttribute('r', '46');
      c.setAttribute('class', cls);
      c.setAttribute('pathLength', '100');
      svg.appendChild(c);
      return c;
    };
    mkC('track');
    this.waveFill = mkC('fill');
    this.waveFill.setAttribute('stroke-dasharray', '100 100');
    this.waveBtn = h<'button'>('button.rbtn.big.wavebtn', { 'aria-label': 'Call the next wave' }, icon('horn'), h('span.key', '␣'));
    this.waveBtn.appendChild(svg);
    this.waveBtn.addEventListener('click', () => this.callWave(this.waveBtn));
    this.incoming = h('div.incoming');
    this.waveTag = h('div.plank.wave-tag');
    this.waveInfo = h('div.wave-info', this.incoming, this.waveTag);

    this.menu = h('div.tmenu');
    this.card = h('div.panel.thin.card.hide');
    this.hintText = h('span');
    this.hint = h('div.plank.hint.hide', this.hintText);
    this.banner = h('div.banner');
    this.missionTag = h('div.mtag');
    this.foe = h('div.panel.thin.foe.hide');
    this.foe.addEventListener('click', () => this.nextFoe());
    this.fly = h('div');
    this.hurt = h('div.hurt');
    this.gateLayer = h('div');
    Object.assign(this.fly.style, { position: 'absolute', inset: '0' });
    Object.assign(this.gateLayer.style, { position: 'absolute', inset: '0' });
    Object.assign(this.markLayer.style, { position: 'absolute', inset: '0' });

    this.root = h(
      'div.hud',
      this.hurt,
      this.gateLayer,
      this.markLayer,
      this.menu,
      h('div.hud-top', h('div.plank.stats', this.statLives, this.statGold, this.statWave, this.statKills), h('div.top-buttons', this.speedBtn, pauseBtn)),
      h('div.hud-bottom', h('div.spells', this.spellBtn.ember, this.spellBtn.watch, this.powerBtn), h('div.wavebox', this.waveInfo, this.waveBtn)),
      this.hint,
      this.banner,
      this.missionTag,
      this.foe,
      this.card,
      this.fly,
    );
    parent.appendChild(this.root);
  }

  show(on: boolean): void {
    this.root.classList.toggle('on', on);
  }

  /** Height the top bar takes, so the camera can keep the field clear of it. */
  get topInset(): number {
    const bar = this.root.querySelector('.hud-top') as HTMLElement;
    return bar.offsetTop + bar.offsetHeight + 6;
  }

  attach(game: Game): void {
    this.game = game;
    this.last = { lives: -1, gold: -1, wave: -2, kills: -1, speed: 0, next: -2, tag: '', hint: '' };
    this.pendingGold = 0;
    this.items = [];
    this.menuFor = null;
    this.confirm = null;
    this.menu.replaceChildren();
    this.fly.replaceChildren();
    this.hideCard(true);
    this.foeQueue = [];
    this.foeShown = false;
    this.foe.classList.add('hide');
    this.banner.className = 'banner';
    this.vWaveOf.textContent = '/' + game.world.totalWaves;
    // a Kodok mission may take the two spells away
    for (const b of Object.values(this.spellBtn)) b.style.display = game.level.rules?.noSpells ? 'none' : '';
    this.missionTag.textContent = game.level.rules?.label ? 'Misi Kodok: ' + game.level.rules.label : '';
    this.missionTag.style.display = game.level.rules?.label ? '' : 'none';
    this.gateLayer.replaceChildren();
    this.gates.length = 0;
    const n = game.layout.entrances.length;
    for (let i = 0; i < n; i++) {
      const b = h<'button'>('button.rbtn.gate.hide', { 'aria-label': 'Call the next wave' }, icon('horn'));
      b.addEventListener('click', () => this.callWave(b));
      this.gates.push(b);
      this.gateLayer.appendChild(b);
    }
    // the power button wears this level's emblem, and the things it works on the field get a marker each
    const mech = game.world.mech;
    this.powerIcon.src = icon(mech.def.icon).src;
    this.powerBtn.setAttribute('aria-label', mech.def.name);
    this.powerWas = true;
    this.markLayer.replaceChildren();
    this.marks.length = 0;
    const count = mech.kind === 'watchfires' ? mech.braziers.length : mech.kind === 'ferry' ? (mech.raft?.stops.length ?? 0) : mech.kind === 'fork' ? 1 : 0;
    for (let i = 0; i < count; i++) {
      const b = h<'button'>('button.rbtn.gate.mark.hide', { 'aria-label': mech.def.name }, icon(mech.def.icon));
      b.addEventListener('click', () => this.game?.usePower(mech.kind === 'fork' ? -1 : i));
      this.marks.push(b);
      this.markLayer.appendChild(b);
    }
    this.update(0);
  }

  detach(): void {
    this.game = null;
  }

  private callWave(from: HTMLElement): void {
    const g = this.game;
    if (!g) return;
    const before = g.world.gold;
    if (!g.callWave()) return;
    const bonus = g.world.gold - before;
    if (bonus > 0) {
      const r = from.getBoundingClientRect();
      this.flyText('+' + bonus, r.left + r.width / 2, r.top);
      this.flyCoins(r.left + r.width / 2, r.top + r.height / 2, bonus, 3);
    }
  }

  // ------------------------------------------------------------------------------------------- per frame
  update(dt: number): void {
    const g = this.game;
    if (!g) return;
    const w = g.world;
    const L = this.last;
    // a life is counted off when its taker reaches the flame, not when it slips through the gate
    const lives = Math.max(0, w.lives + g.view.livesInFlight);
    if (lives !== L.lives) {
      this.vLives.textContent = String(lives);
      this.statLives.classList.toggle('low', lives <= 5);
      L.lives = lives;
    }
    const gold = Math.max(0, Math.round(w.gold - this.pendingGold));
    if (gold !== L.gold) {
      this.vGold.textContent = String(gold);
      L.gold = gold;
    }
    if (w.waveIndex !== L.wave) {
      this.vWave.textContent = String(Math.max(0, w.waveIndex + 1));
      L.wave = w.waveIndex;
    }
    if (w.kills !== L.kills) {
      this.vKills.textContent = String(w.kills);
      L.kills = w.kills;
    }
    if (g.speed !== L.speed) {
      L.speed = g.speed;
      this.speedBtn.classList.toggle('lit', g.speed > 1);
      this.speedTag.style.display = g.speed > 1 ? '' : 'none';
    }

    // --- spells
    for (const kind of ['ember', 'watch'] as const) {
      const left = w.cooldown[kind];
      const ready = left <= 0;
      const b = this.spellBtn[kind];
      this.spellCool[kind].style.setProperty('--cd', ready ? '0' : (left / SPELLS[kind].cooldown).toFixed(3));
      const secs = ready ? '' : String(Math.ceil(left));
      if (this.spellSecs[kind].textContent !== secs) this.spellSecs[kind].textContent = secs;
      b.classList.toggle('armed', g.sel.spell === kind);
      b.classList.toggle('off', !ready);
      if (ready && !this.spellWas[kind]) {
        b.classList.remove('ready-pop');
        void b.offsetWidth;
        b.classList.add('ready-pop');
      }
      this.spellWas[kind] = ready;
    }

    // --- the level's own power
    {
      const m = w.mech;
      const wait = m.wait;
      const ready = wait <= 0 && w.state === 'play';
      this.powerCool.style.setProperty('--cd', ready ? '0' : Math.min(1, wait / m.total).toFixed(3));
      const secs = ready || wait < 0.6 ? '' : String(Math.ceil(wait));
      if (this.powerSecs.textContent !== secs) this.powerSecs.textContent = secs;
      this.powerBtn.classList.toggle('armed', g.sel.spell === 'power');
      this.powerBtn.classList.toggle('off', !ready);
      this.powerBtn.classList.toggle('lit', m.active);
      if (ready && !this.powerWas) {
        this.powerBtn.classList.remove('ready-pop');
        void this.powerBtn.offsetWidth;
        this.powerBtn.classList.add('ready-pop');
      }
      this.powerWas = ready;
      const busy = !!g.sel.spell || g.sel.rally || this.menuFor !== null || w.state !== 'play';
      for (let i = 0; i < this.marks.length; i++) {
        const b = this.marks[i];
        let on = false;
        let gx = 0;
        let gy = 0;
        let up = 1.5;
        if (m.kind === 'watchfires') {
          const bz = m.braziers[i];
          on = bz.lit <= 0 && bz.rest <= 0;
          gx = bz.x;
          gy = bz.y;
        } else if (m.kind === 'ferry' && m.raft) {
          on = !m.raft.moving && m.cooldown <= 0 && i !== m.raft.at;
          gx = m.raft.stops[i].x;
          gy = m.raft.stops[i].y;
          up = 0.5;
        } else if (m.kind === 'fork' && m.fork) {
          on = m.cooldown <= 0;
          gx = m.fork.x;
          gy = m.fork.y;
          up = 2.3;
        }
        on = on && !busy;
        b.classList.toggle('hide', !on);
        if (on) {
          const s = g.screenOf(gx, gy, up);
          const mg = 26;
          const x = Math.max(mg, Math.min(g.r.vw - mg, s.x));
          const y = Math.max(this.topInset + mg, Math.min(g.r.vh - mg - 70, s.y));
          b.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        }
      }
    }

    // --- the next wave
    const next = w.waveIndex + 1;
    const more = next < w.totalWaves && w.state === 'play';
    const callable = more && (w.waveIndex < 0 || w.nextIn !== null);
    if (next !== L.next) {
      L.next = next;
      this.incoming.replaceChildren();
      this.gatePaths = [];
      if (next < w.totalWaves) {
        const sum = new Map<EnemyKind, number>();
        for (const p of w.preview(next)) {
          sum.set(p.kind, (sum.get(p.kind) ?? 0) + p.count);
          const gate = Math.min(p.path, this.gates.length - 1);
          if (!this.gatePaths.includes(gate)) this.gatePaths.push(gate);
        }
        for (const [kind, count] of sum) {
          const def = ENEMIES[kind];
          const img = this.foeImage(def, def.name);
          this.incoming.appendChild(h('div.chip' + (def.boss ? '.boss' : ''), { title: def.name }, img, def.boss ? def.name : '×' + count));
        }
      }
    }
    this.waveBtn.classList.toggle('off', !callable);
    this.waveBtn.classList.toggle('call', callable && w.waveIndex < 0);
    this.waveBtn.disabled = !callable;
    this.waveInfo.classList.toggle('hide', !callable);
    let tag = '';
    if (callable) {
      if (w.waveIndex < 0) tag = 'start';
      else tag = String(Math.ceil(w.nextIn ?? 0));
    }
    if (tag !== L.tag) {
      L.tag = tag;
      if (tag === 'start') this.waveTag.replaceChildren(h('span', 'Sound the horn'));
      else if (tag) this.waveTag.replaceChildren(h('span', 'Next in ' + tag), h('span.bonus', '+' + tag, icon('coin')));
    }
    const frac = callable && w.waveIndex >= 0 && w.nextIn !== null ? Math.max(0, Math.min(1, w.nextIn / (w.nextTotal || 1))) : callable ? 1 : 0;
    this.waveFill.setAttribute('stroke-dasharray', `${(frac * 100).toFixed(1)} 100`);
    for (let i = 0; i < this.gates.length; i++) {
      const b = this.gates[i];
      const on = callable && this.gatePaths.includes(i) && !g.sel.spell && !g.sel.rally;
      b.classList.toggle('hide', !on);
      if (on) {
        const e = g.layout.entrances[i];
        const s = g.r.toScreen(e[0], e[1]);
        const m = 30;
        const x = Math.max(m, Math.min(g.r.vw - m, s.x));
        const y = Math.max(this.topInset + m, Math.min(g.r.vh - m - 70, s.y - 40 * g.r.cam.zoom));
        b.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      }
    }

    // --- hint line
    let hint = '';
    if (g.sel.spell === 'ember') hint = 'Choose where the embers fall';
    else if (g.sel.spell === 'watch') hint = 'Choose a stretch of road for the Watch';
    else if (g.sel.spell === 'power') hint = w.mech.def.how;
    else if (g.sel.rally) hint = 'Choose where the guards should stand';
    else if (g.armed) hint = TOWERS[g.armed].name + ': choose a pad';
    else if (w.waveIndex < 0 && this.menuFor === null && w.state === 'play') hint = `${w.mech.def.name}: ${w.mech.def.how}`;
    if (hint !== L.hint) {
      L.hint = hint;
      if (hint) this.hintText.textContent = hint;
      this.hint.classList.toggle('hide', !hint);
    }

    // --- the ring menu follows its pad as the camera moves
    if (this.menuFor) {
      const s = g.sel;
      const pad = this.menuFor === 'pad' ? w.pads[s.pad] : s.tower ? w.pads[s.tower.pad] : null;
      if (!pad) this.closeMenu();
      else {
        const lift = this.menuFor === 'tower' && s.tower ? g.towerHeight(s.tower) * 0.42 : 0.35;
        const p = g.screenOf(pad.x, pad.y, lift);
        const btn = this.menu.querySelector('.rbtn') as HTMLElement | null;
        const size = btn ? btn.offsetWidth : 56;
        // the level's own tower makes five on the ring: spread them a little wider
        const r = size * (this.items.length > 4 ? 1.62 : 1.42);
        const m = r + size * 0.62;
        const x = Math.max(m, Math.min(g.r.vw - m, p.x));
        const y = Math.max(this.topInset + m - 8, Math.min(g.r.vh - m - size * 0.3, p.y));
        this.menu.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        this.menu.style.setProperty('--r', r.toFixed(1) + 'px');
        for (const it of this.items) it.sync();
      }
    }

    // --- introductions queue up and take turns
    if (this.foeShown) {
      this.foeTimer -= dt;
      if (this.foeTimer <= 0) this.nextFoe();
    } else if (this.foeQueue.length) this.nextFoe();
  }

  // ------------------------------------------------------------------------------------------- ring menu
  onSelection(): void {
    const g = this.game;
    if (!g) return;
    const s = g.sel;
    this.confirm = null;
    if (s.spell || s.rally) {
      this.closeMenu();
      return;
    }
    if (s.pad >= 0) this.openPadMenu();
    else if (s.tower) this.openTowerMenu(s.tower);
    else this.closeMenu();
  }

  private closeMenu(): void {
    if (!this.menuFor && !this.items.length) return;
    this.menuFor = null;
    this.items = [];
    this.menu.replaceChildren();
    this.hideCard(true);
  }

  private place(el: HTMLElement, angleDeg: number, index: number): void {
    const a = (angleDeg * Math.PI) / 180;
    el.style.setProperty('--x', `calc(var(--r) * ${Math.cos(a).toFixed(4)})`);
    el.style.setProperty('--y', `calc(var(--r) * ${Math.sin(a).toFixed(4)})`);
    el.style.setProperty('--d', (index * 0.035).toFixed(3) + 's');
  }

  private openPadMenu(): void {
    const g = this.game!;
    const w = g.world;
    this.menu.replaceChildren(h('div.tm-ring'));
    this.items = [];
    this.menuFor = 'pad';
    // the core four on the diagonals, the level's own tower on top
    const angles = [-135, -45, 135, 45, -90];
    const kinds = g.buildKinds;
    kinds.forEach((kind, i) => {
      const cost = TOWERS[kind].levels[0].cost;
      const costEl = h('span.cost', icon('coin'), String(cost));
      const own = !!TOWERS[kind].home;
      const btn = h<'button'>('button.rbtn' + (own ? '.own' : ''), { 'aria-label': `${TOWERS[kind].name}, ${cost} gold` }, icon(TOWER_ICON[kind]), h('span.key', String(i + 1)), costEl);
      const wrap = h('div.tm-item', btn);
      this.place(wrap, angles[i], i);
      const preview = (): void => {
        g.preview = kind;
        g.sel.ghost = kind;
        this.showTowerCard(kind, 0, null);
        for (const it of this.items) it.btn.classList.toggle('picked', it.btn === btn);
      };
      btn.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'mouse') preview();
      });
      btn.addEventListener('pointerleave', (e) => {
        if (e.pointerType === 'mouse' && g.preview === kind) {
          g.preview = null;
          g.sel.ghost = null;
          btn.classList.remove('picked');
          this.hideCard();
        }
      });
      btn.addEventListener('click', (e) => {
        const touch = (e as PointerEvent).pointerType ? (e as PointerEvent).pointerType !== 'mouse' : this.host.touch();
        if (touch && g.preview !== kind) {
          preview();
          this.host.sfx('select');
          return;
        }
        g.build(kind);
      });
      this.items.push({
        btn,
        cost: costEl,
        sync: () => {
          const taken = !w.canBuildKind(kind);
          const cant = taken || w.gold < cost;
          btn.classList.toggle('cant', cant);
          costEl.classList.toggle('cant', cant);
          costEl.classList.toggle('taken', taken);
        },
      });
      this.menu.appendChild(wrap);
    });
    if (g.preview) {
      const i = kinds.indexOf(g.preview);
      this.items[i]?.btn.classList.add('picked');
      this.showTowerCard(g.preview, 0, null);
    }
  }

  private openTowerMenu(t: Tower): void {
    const g = this.game!;
    const w = g.world;
    this.menu.replaceChildren(h('div.tm-ring'));
    this.items = [];
    this.menuFor = 'tower';
    this.showTowerCard(t.kind, t.level, null, true);
    const add = (angle: number, ic: string, label: string, key: string, tag: HTMLElement | null, onHover: () => void, act: () => void, sync: (btn: HTMLButtonElement) => void, needConfirm: boolean): void => {
      const btn = h<'button'>('button.rbtn', { 'aria-label': label }, icon(ic), h('span.key', key), tag);
      const wrap = h('div.tm-item', btn);
      this.place(wrap, angle, this.items.length);
      btn.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'mouse') onHover();
      });
      btn.addEventListener('pointerleave', (e) => {
        if (e.pointerType === 'mouse') {
          if (this.confirm === label) {
            this.confirm = null;
            btn.classList.remove('picked');
          }
          this.showTowerCard(t.kind, t.level, null, true);
        }
      });
      btn.addEventListener('click', (e) => {
        const touch = (e as PointerEvent).pointerType ? (e as PointerEvent).pointerType !== 'mouse' : this.host.touch();
        if ((touch || needConfirm) && this.confirm !== label) {
          this.confirm = label;
          for (const it of this.items) it.btn.classList.toggle('picked', it.btn === btn);
          onHover();
          this.host.sfx('select');
          return;
        }
        act();
      });
      this.items.push({ btn, cost: tag, sync: () => sync(btn) });
      this.menu.appendChild(wrap);
    };

    const upCost = w.upgradeCost(t);
    if (upCost !== null) {
      const tag = h('span.cost', icon('coin'), String(upCost));
      add(-90, 'up', `Upgrade, ${upCost} gold`, 'U', tag, () => this.showTowerCard(t.kind, t.level, t.level + 1), () => g.upgrade(), (btn) => {
        const cant = w.gold < upCost || t.buildT > 0;
        btn.classList.toggle('cant', cant);
        tag.classList.toggle('cant', w.gold < upCost);
      }, false);
    } else {
      const tag = h('span.cost.plain', 'Finest');
      add(-90, 'star', 'Fully upgraded', '', tag, () => this.showTowerCard(t.kind, t.level, null, true), () => {}, (btn) => btn.classList.add('cant'), false);
    }
    const sellTag = h('span.cost', icon('coin'), String(w.sellValue(t)));
    add(90, 'bag', 'Sell', 'X', sellTag, () => this.showSellCard(t), () => g.sell(), () => {
      const v = this.confirm === 'Sell' ? 'Sure?' : String(w.sellValue(t));
      if (sellTag.lastChild!.textContent !== v) sellTag.lastChild!.textContent = v;
    }, true);
    if (t.kind === 'guard') {
      add(0, 'flag', 'Move the guards', 'R', null, () => this.showPlainCard('Move the guards', 'Pick any spot on the road inside the ring and the guards will hold it.'), () => g.startRally(), () => {}, false);
    }
  }

  // ------------------------------------------------------------------------------------------- info card
  private statRow(kind: TowerKind, lv: TowerLevel, next: TowerLevel | null): HTMLElement {
    const row = h('div.row');
    const cell = (label: string, cur: string, nx: string | null): void => {
      const s = h('span', h('em', label), cur);
      if (nx !== null && nx !== cur) s.appendChild(h('span.up', ' → ' + nx));
      row.appendChild(s);
    };
    const dmg = (l: TowerLevel): string => `${l.dmg[0]}–${l.dmg[1]}`;
    const pct = (v: number | undefined): string => Math.round((v ?? 0) * 100) + '%';
    const n = next;
    if (kind === 'beehive') {
      cell('Sting', dmg(lv), n ? dmg(n) : null);
      cell('Swarm', fmt(lv.dur ?? 0) + 's', n ? fmt(n.dur ?? 0) + 's' : null);
      cell('Cloud', fmt(lv.splash ?? 0), n ? fmt(n.splash ?? 0) : null);
      cell('Range', fmt(lv.range), n ? fmt(n.range) : null);
      return row;
    }
    if (kind === 'hearth') {
      cell('Melts', pct(lv.melt), n ? pct(n.melt) : null);
      cell('Singe', dmg(lv), n ? dmg(n) : null);
      cell('Heat', fmt(lv.range), n ? fmt(n.range) : null);
      return row;
    }
    if (kind === 'mirror') {
      const dps = (l: TowerLevel): string => `${l.dmg[0]}→${Math.round(l.dmg[0] * (l.ramp ?? 3))}/s`;
      cell('Burn', dps(lv), n ? dps(n) : null);
      cell('Range', fmt(lv.range), n ? fmt(n.range) : null);
      return row;
    }
    if (kind === 'quench') {
      cell('Cracks', pct(lv.melt), n ? pct(n.melt) : null);
      cell('Slows', pct(lv.slow), n ? pct(n.slow) : null);
      cell('Spray', fmt(lv.splash ?? 0), n ? fmt(n.splash ?? 0) : null);
      cell('Range', fmt(lv.range), n ? fmt(n.range) : null);
      return row;
    }
    if (kind === 'orrery') {
      cell('Marks', String(lv.targets ?? 2), n ? String(n.targets ?? 2) : null);
      cell('Extra hurt', '+' + pct(lv.mark), n ? '+' + pct(n.mark) : null);
      cell('Range', fmt(lv.range), n ? fmt(n.range) : null);
      return row;
    }
    if (kind === 'guard') {
      cell('Guards', String(lv.soldiers ?? 3), next ? String(next.soldiers ?? 3) : null);
      cell('Health', String(lv.soldierHp ?? 0), next ? String(next.soldierHp ?? 0) : null);
      cell('Blow', dmg(lv), next ? dmg(next) : null);
      cell('Reach', fmt(lv.range), next ? fmt(next.range) : null);
    } else {
      cell('Damage', dmg(lv), next ? dmg(next) : null);
      cell('Reload', fmt(lv.cd) + 's', next ? fmt(next.cd) + 's' : null);
      cell('Range', fmt(lv.range), next ? fmt(next.range) : null);
      if (lv.chains) cell('Jumps', String(lv.chains), next ? String(next.chains) : null);
      if (lv.splash) cell('Blast', fmt(lv.splash), next ? fmt(next.splash ?? 0) : null);
    }
    return row;
  }

  private setCard(key: string, sticky: boolean, build: () => HTMLElement[]): void {
    const g = this.game;
    if (this.cardKey !== key) {
      this.cardKey = key;
      this.card.replaceChildren(...build());
    }
    this.cardSticky = sticky;
    // keep the card away from the pad it is talking about
    let top = false;
    if (g) {
      const s = g.sel;
      const pad = s.pad >= 0 ? g.world.pads[s.pad] : s.tower ? g.world.pads[s.tower.pad] : null;
      if (pad) top = g.screenOf(pad.x, pad.y).y > g.r.vh * 0.56;
    }
    this.card.classList.toggle('top', top);
    this.card.classList.remove('hide');
  }

  private showTowerCard(kind: TowerKind, level: number, nextLevel: number | null, sticky = false): void {
    const def = TOWERS[kind];
    const lv = def.levels[level];
    const nx = nextLevel !== null ? def.levels[nextLevel] : null;
    const shown = nextLevel ?? level;
    this.setCard(`t:${kind}:${level}:${nextLevel}`, sticky, () => [
      h(
        'div.flex',
        h<'img'>('img', { src: portrait(this.atlas, `tower.${kind}_${shown + 1}`), alt: '' }),
        h(
          'div',
          h('h3', nx ? `${def.name} ${TIER[shown]}` : level > 0 || sticky ? `${def.name} ${TIER[level]}` : def.name, h('small', `${def.kindWord ?? DAMAGE_WORD[def.damage]} · ${def.hitsAir ? 'reaches flyers' : 'ground only'}${def.home ? ' · one per road' : ''}`)),
          h('p', nx ? nx.note : sticky ? lv.note : def.blurb),
          this.statRow(kind, lv, nx),
        ),
      ),
    ]);
  }

  private showSellCard(t: Tower): void {
    const g = this.game!;
    const full = g.world.waveIndex < 0;
    this.setCard('sell:' + t.id + ':' + full, false, () => [
      h('h3', 'Sell this ' + TOWERS[t.kind].name),
      h('p', full ? 'Nothing has marched yet, so you get every coin back.' : `You get back ${g.world.sellValue(t)} gold, a little over half of what it cost. Click again to confirm.`),
    ]);
  }

  private showPlainCard(title: string, text: string): void {
    this.setCard('p:' + title, false, () => [h('h3', title), h('p', text)]);
  }

  private showSpellCard(kind: SpellKind): void {
    const d = SPELLS[kind];
    this.setCard('s:' + kind, false, () => [h('h3', d.name, h('small', `ready every ${d.cooldown}s`)), h('p', d.blurb)]);
  }

  private showPowerCard(): void {
    const g = this.game;
    if (!g) return;
    const d = g.world.mech.def;
    this.setCard('pw:' + d.kind, false, () => [h('h3', d.name, h('small', 'only on this road')), h('p', d.blurb)]);
  }

  private hideCard(force = false): void {
    if (!force && this.menuFor === 'tower' && this.game?.sel.tower) {
      const t = this.game.sel.tower;
      this.showTowerCard(t.kind, t.level, null, true);
      return;
    }
    this.cardSticky = false;
    this.card.classList.add('hide');
  }

  // ------------------------------------------------------------------------------------------- events
  onWave(index: number, total: number, boss: boolean, bonus: number): void {
    const last = index === total - 1;
    // the big one is announced by name
    const groups = this.game?.level.waves[index]?.groups ?? [];
    const chief = groups.map((gr) => ENEMIES[gr.kind]).find((d) => d.boss);
    const title = boss && chief ? chief.name + '!' : last ? 'The Last Wave' : `Wave ${index + 1}`;
    const kids: HTMLElement[] = [h('div.ribbon', title)];
    if (boss) kids.push(h('div.sub', last ? 'The last and the worst of them' : 'Hold the road to the lantern'));
    else if (index === 0) kids.push(h('div.sub', 'Keep the lantern burning'));
    this.banner.replaceChildren(...kids);
    this.banner.className = 'banner' + (boss ? ' boss' : '');
    void this.banner.offsetWidth;
    this.banner.classList.add('show');
    void bonus;
  }

  onFoe(kind: EnemyKind): void {
    if (kind === 'droplet') return;
    if (!this.host.firstMeeting(kind)) return;
    this.foeQueue.push(kind);
  }

  /** A foe's close-up if it has one drawn, else a frame of its walk. */
  private foeImage(def: EnemyDef, alt: string): HTMLImageElement {
    const face = faceOf(this.atlas, def);
    return h<'img'>(face ? 'img.face' : 'img', { src: face ?? portrait(this.atlas, portraitKey(this.atlas, def), 1), alt });
  }

  private nextFoe(): void {
    const kind = this.foeQueue.shift();
    if (!kind) {
      this.foeShown = false;
      this.foe.classList.add('hide');
      return;
    }
    const d = ENEMIES[kind];
    this.foe.replaceChildren(
      h(
        'div.flex',
        this.foeImage(d, ''),
        h('div', h('div.new', 'New foe'), h('h3', d.name), h('p', d.blurb), h('ul', ...d.traits.map((t) => h('li', t)))),
      ),
    );
    this.foe.classList.remove('hide');
    this.foeShown = true;
    this.foeTimer = 7.5;
  }

  /** The lantern has been hit at a point on the map. */
  onLifeLost(mapX: number, mapY: number, lives: number): void {
    this.pulse(this.statLives, 'bad');
    this.pulse(this.hurt, 'on');
    const g = this.game;
    if (!g) return;
    const s = g.r.toScreen(mapX, mapY);
    this.flyText('\u2212' + lives, s.x, s.y, 'loss');
  }

  onDenied(what: 'gold' | 'place'): void {
    if (what === 'gold') this.pulse(this.statGold, 'bad');
    this.host.sfx('deny');
  }

  private pulse(el: HTMLElement, cls: string): void {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  // ------------------------------------------------------------------------------------------- flying coins
  /** Bounty from a foe that fell at a point on the map. */
  coin(mapX: number, mapY: number, amount: number): void {
    const g = this.game;
    if (!g) return;
    const s = g.r.toScreen(mapX, mapY);
    this.flyCoins(s.x, s.y - 20, amount, amount >= 100 ? 7 : amount >= 12 ? 2 : 1);
  }

  private flyCoins(x: number, y: number, amount: number, n: number): void {
    if (this.fly.childElementCount > 26) n = 1;
    const target = this.statGold.querySelector('.ico')!.getBoundingClientRect();
    const tx = target.left + target.width / 2;
    const ty = target.top + target.height / 2;
    this.pendingGold += amount;
    const each = amount / n;
    for (let i = 0; i < n; i++) {
      const c = icon('coin', 'fly-coin');
      c.className = 'fly-coin';
      this.fly.appendChild(c);
      const ox = (Math.random() - 0.5) * 46;
      const hop = 26 + Math.random() * 30;
      const mx = x + ox + (tx - x) * 0.18;
      const my = y - hop;
      const dur = 620 + Math.random() * 220 + i * 70;
      const anim = c.animate(
        [
          { transform: `translate(${x}px, ${y}px) scale(0.5)`, offset: 0, easing: 'cubic-bezier(.2,.8,.4,1)' },
          { transform: `translate(${mx}px, ${my}px) scale(1.05)`, offset: 0.3, easing: 'cubic-bezier(.5,0,.8,.5)' },
          { transform: `translate(${tx}px, ${ty}px) scale(0.7)`, offset: 1 },
        ],
        { duration: dur, delay: i * 60, fill: 'both' },
      );
      const done = (): void => {
        c.remove();
        this.pendingGold = Math.max(0, this.pendingGold - each);
        if (this.pendingGold < 0.5) this.pendingGold = 0;
        this.pulse(this.statGold, 'bump');
        this.host.sfx('coin', -0.6);
      };
      anim.onfinish = done;
      anim.oncancel = done;
    }
  }

  private flyText(text: string, x: number, y: number, cls = ''): void {
    const el = h('div.fly-text', { class: cls }, text);
    this.fly.appendChild(el);
    const a = el.animate(
      [
        { transform: `translate(${x}px, ${y}px) translate(-50%, -100%)`, opacity: 0 },
        { transform: `translate(${x}px, ${y - 22}px) translate(-50%, -100%)`, opacity: 1, offset: 0.2 },
        { transform: `translate(${x}px, ${y - 60}px) translate(-50%, -100%)`, opacity: 0 },
      ],
      { duration: 1100, easing: 'ease-out', fill: 'both' },
    );
    a.onfinish = () => el.remove();
  }
}
