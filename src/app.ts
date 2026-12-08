import { AudioEngine } from './audio/audio';
import { Save } from './core/save';
import { LEVELS } from './data/levels';
import { MISSIONS, missionLevel } from './data/missions';
import type { EnemyKind, LevelDef, Variant } from './data/types';
import { Game, type GameCallbacks } from './game/game';
import { castFaces, castSheets } from './game/sprites';
import { Input } from './input/input';
import { Renderer } from './render/renderer';
import { preloadImages, uiAsset } from './ui/el';
import { Hud } from './ui/hud';
import { Screens } from './ui/screens';

const ICONS = [
  'back', 'bag', 'bolt', 'bomb', 'bow', 'close', 'coin', 'ember', 'fast', 'flag', 'gear', 'home', 'horn', 'hourglass', 'lantern', 'lock', 'music', 'pause', 'play', 'restart', 'shield', 'snuffer', 'sound', 'star', 'sword', 'up', 'watch',
  'p_watchfires', 'p_bale', 'p_fork', 'p_icewall', 'p_ferry', 'p_sun', 'p_vents', 'p_lens',
  'u_beehive', 'u_heron', 'u_hearth', 'u_harpoon', 'u_mirror', 'u_quench', 'u_orrery',
];

/** The whole programme: loads, shows the menus, runs a level, and remembers how you did. */
export class App {
  readonly r: Renderer;
  readonly audio = new AudioEngine();
  readonly save = new Save();
  readonly hud: Hud;
  readonly screens: Screens;
  readonly input: Input;
  game: Game | null = null;
  private levelIndex = 0;
  /** The Kodok mission being played, or null on the campaign. */
  private missionIndex: number | null = null;
  private variant: Variant = 'wide';
  private busy = false;
  private bossMusic = false;
  private bossSeen = false;
  private pollT = 0;
  private last = 0;
  private endTimer = 0;
  private readonly debug = new URLSearchParams(location.search).has('debug');

  constructor(canvas: HTMLCanvasElement, ui: HTMLElement) {
    this.r = new Renderer(canvas);
    this.screens = new Screens(ui, {
      save: this.save,
      play: (i) => void this.startLevel(i),
      playMission: (i) => void this.startMission(i),
      resume: () => this.setPaused(false),
      restart: () => void (this.missionIndex !== null ? this.startMission(this.missionIndex) : this.startLevel(this.levelIndex)),
      toLevels: () => void this.toMenu('select'),
      toTitle: () => void this.toMenu('title'),
      next: () => void (this.missionIndex !== null ? this.startMission(Math.min(MISSIONS.length - 1, this.missionIndex + 1)) : this.startLevel(Math.min(LEVELS.length - 1, this.levelIndex + 1))),
      changed: () => this.applySettings(),
      click: () => this.audio.sfx('click'),
    });
    this.hud = new Hud(ui, this.r.atlas, {
      togglePause: () => this.togglePause(),
      toggleSpeed: () => this.toggleSpeed(),
      sfx: (n, pan, gain) => this.audio.sfx(n, pan, gain),
      firstMeeting: (kind) => this.firstMeeting(kind),
      touch: () => this.input.lastPointer !== 'mouse',
    });
    // the HUD sits above the screens in the document, so move it beneath them
    ui.insertBefore(this.hud.root, ui.firstChild);
    this.input = new Input(canvas, {
      game: () => this.game,
      togglePause: () => this.togglePause(),
      toggleSpeed: () => this.toggleSpeed(),
      back: () => this.back(),
      blocked: () => this.blocked(),
      menu: (dir) => this.menuNav(dir),
    });
    const unlock = (): void => this.audio.unlock();
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('keydown', unlock, { capture: true });
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => window.setTimeout(() => this.resize(), 250));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && !this.debug && this.game && !this.game.ended && !this.screens.current) this.setPaused(true);
    });
    this.applySettings();
  }

  async boot(): Promise<void> {
    this.r.resize();
    let done = 0;
    const total = 14;
    const tick = (): void => this.screens.progress(Math.min(1, ++done / total));
    const fonts = document.fonts
      ? Promise.all([document.fonts.load("400 20px 'Berkshire Swash'"), document.fonts.load("700 20px 'Alegreya'"), document.fonts.load("800 20px 'Alegreya'"), document.fonts.load("500 20px 'Alegreya'")]).catch(() => [])
      : Promise.resolve([]);
    await Promise.all([
      this.r.init(() => tick()),
      fonts.then(tick),
      preloadImages([...['button', 'plank', 'panel', 'ribbon', 'title_wide', 'title_tall'].map(uiAsset), ...ICONS.map((n) => uiAsset('icons/' + n))]).then(tick),
    ]);
    this.screens.progress(1);
    this.audio.music('menu');
    this.screens.show('title');
    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
    if (this.debug) {
      const errors: string[] = [];
      window.addEventListener('error', (e) => errors.push(String(e.message)));
      window.addEventListener('unhandledrejection', (e) => errors.push('rejection: ' + String(e.reason)));
      const ce = console.error.bind(console);
      console.error = (...a: unknown[]) => {
        errors.push(a.map(String).join(' ').slice(0, 300));
        ce(...a);
      };
      void import('./debug/fit');
      void import('./debug/grade');
      Object.assign(window as unknown as Record<string, unknown>, {
        ll: this,
        llErrors: errors,
        /** Run the game forward by hand, for testing in a tab the browser is not animating (a hidden one, say). */
        llStep: (frames = 60, dt = 1 / 60) => {
          for (let i = 0; i < frames; i++) this.frame(dt);
          return this.game ? { t: +this.game.world.time.toFixed(2), wave: this.game.world.waveIndex, lives: this.game.world.lives, gold: this.game.world.gold, foes: this.game.world.enemies.length, state: this.game.world.state } : null;
        },
        /** Look closely at a spot on the ground (metres), for checking how a prop sits. */
        llLook: (gx: number, gy: number, zoom = 1) => {
          if (!this.game) return;
          const w = this.game.world;
          Object.assign(this.r.cam, { x: gx * w.ppu, y: gy * w.ppu * w.k, zoom });
          this.frame(1 / 60);
        },
      });
    }
  }

  private applySettings(): void {
    const d = this.save.data;
    this.audio.setSwitches(d.music, d.sound);
    this.r.film = d.film ? 1 : 0;
  }

  private firstMeeting(kind: EnemyKind): boolean {
    const met = this.save.data.met;
    if (met.includes(kind)) return false;
    met.push(kind);
    this.save.write();
    return true;
  }

  private pickVariant(): Variant {
    return this.r.vw / this.r.vh < 0.8 ? 'tall' : 'wide';
  }

  // ------------------------------------------------------------------------------------------- moving between screens
  async startLevel(index: number): Promise<void> {
    if (this.busy) return;
    this.missionIndex = null;
    this.levelIndex = index;
    this.screens.mode = 'campaign';
    await this.run(LEVELS[index]);
  }

  /** A Kodok mission: one of the painted maps under that mission's special rules. */
  async startMission(index: number): Promise<void> {
    if (this.busy) return;
    const m = MISSIONS[index];
    this.missionIndex = index;
    this.screens.mode = 'missions';
    this.levelIndex = LEVELS.findIndex((l) => l.id === m.base);
    await this.run(missionLevel(m));
  }

  private async run(level: LevelDef): Promise<void> {
    this.busy = true;
    window.clearTimeout(this.endTimer);
    await this.screens.fade(true);
    this.screens.show(null);
    this.hud.show(false);
    this.variant = this.pickVariant();
    const cb: GameCallbacks = {
      sfx: (name, mapX, gain) => this.audio.sfx(name, mapX === undefined ? 0 : this.pan(mapX), gain),
      coin: (x, y, amount) => this.hud.coin(x, y, amount),
      wave: (i, total, boss, bonus) => {
        this.hud.onWave(i, total, boss, bonus);
        this.audio.sfx('horn');
        if (boss) {
          this.bossMusic = true;
          this.bossSeen = false;
          this.audio.music('boss');
          window.setTimeout(() => this.audio.sfx('boss_roar'), 1800);
        }
      },
      end: (won, stars) => this.onEnd(won, stars),
      foe: (kind) => this.hud.onFoe(kind),
      lifeLost: (x, y, lives) => this.hud.onLifeLost(x, y, lives),
      selection: () => this.hud.onSelection(),
      denied: (what) => this.hud.onDenied(what),
    };
    // the old game must stop drawing before its cast is let go
    this.game = null;
    this.hud.detach();
    const tier = this.r.mapTier === 'half' ? '@half' : '';
    await Promise.all([this.r.atlas.useCast(castSheets(this.r.atlas, level)), preloadImages(castFaces(this.r.atlas, level))]);
    const game = new Game(this.r, level, this.variant, this.save.data.difficulty, cb);
    await this.r.setMap(`${import.meta.env.BASE_URL}assets/maps/${level.id}_${this.variant}${tier}.webp`, game.layout, level.theme);
    this.game = game;
    this.bossMusic = false;
    this.hud.attach(game);
    game.insetTop = this.hud.topInset;
    game.resize(true);
    game.frame(0);
    this.audio.music(level.theme.music);
    this.hud.show(true);
    await this.screens.fade(false);
    this.busy = false;
  }

  async toMenu(which: 'select' | 'title'): Promise<void> {
    if (this.busy) return;
    if (!this.game) {
      this.screens.show(which);
      return;
    }
    this.busy = true;
    window.clearTimeout(this.endTimer);
    await this.screens.fade(true);
    this.hud.show(false);
    this.hud.detach();
    this.game = null;
    this.r.clearMap();
    this.audio.music('menu');
    this.screens.show(which);
    await this.screens.fade(false);
    this.busy = false;
  }

  private onEnd(won: boolean, stars: number): void {
    const g = this.game;
    if (!g) return;
    const level = LEVELS[this.levelIndex];
    const mi = this.missionIndex;
    const diff = this.save.data.difficulty;
    const best = !won ? false : mi !== null ? this.save.recordMission(MISSIONS[mi].id, diff, stars) : this.save.record(level.id, diff, stars);
    this.audio.music(null);
    this.endTimer = window.setTimeout(
      () => {
        if (this.game !== g) return;
        this.audio.sfx(won ? 'victory' : 'defeat');
        this.screens.result({
          won, stars, level: this.levelIndex, kills: g.world.kills, lives: g.world.lives, best, startLives: g.world.startLives, mission: mi,
          hasNext: mi !== null ? mi < MISSIONS.length - 1 : this.levelIndex < LEVELS.length - 1,
          onStar: () => this.audio.sfx('star'),
        });
      },
      won ? 1500 : 2200,
    );
  }

  // ------------------------------------------------------------------------------------------- controls shared by keys, pad and buttons
  private blocked(): boolean {
    return !this.game || this.busy || this.screens.current !== null;
  }

  private setPaused(on: boolean): void {
    const g = this.game;
    if (!g || g.ended || this.busy) return;
    if (on && this.screens.current) return;
    g.paused = on;
    this.screens.show(on ? 'pause' : null);
  }

  togglePause(): void {
    const g = this.game;
    if (!g) return;
    if (this.screens.current === 'pause') this.setPaused(false);
    else if (!this.screens.current) this.setPaused(true);
  }

  toggleSpeed(): void {
    const g = this.game;
    if (!g) return;
    g.speed = g.speed > 1 ? 1 : 2;
    this.audio.sfx('click');
  }

  /** Escape, B, or the back gesture: close whatever is on top. */
  private back(): boolean {
    const cur = this.screens.current;
    if (cur === 'pause') {
      this.setPaused(false);
      return true;
    }
    if (cur === 'options') {
      this.screens.show('title');
      return true;
    }
    if (cur === 'brief') {
      this.screens.show('select');
      return true;
    }
    if (cur === 'select') {
      this.screens.show('title');
      return true;
    }
    if (cur) return true;
    const g = this.game;
    if (g) {
      const s = g.sel;
      if (s.pad >= 0 || s.tower || s.spell || s.rally || g.armed) {
        g.armed = null;
        g.deselect();
        return true;
      }
    }
    return false;
  }

  private menuNav(dir: 'l' | 'r' | 'u' | 'd' | 'ok'): void {
    const list = this.screens.focusables();
    if (!list.length) return;
    const cur = list.indexOf(document.activeElement as HTMLElement);
    if (dir === 'ok') {
      (cur >= 0 ? list[cur] : (list.find((b) => b.classList.contains('primary')) ?? list[0])).click();
      return;
    }
    const step = dir === 'l' || dir === 'u' ? -1 : 1;
    const next = cur < 0 ? (list.findIndex((b) => b.classList.contains('primary')) + list.length) % list.length : (cur + step + list.length) % list.length;
    list[next].focus({ preventScroll: true });
    list[next].scrollIntoView({ block: 'nearest' });
  }

  private pan(mapX: number): number {
    const s = this.r.toScreen(mapX, 0);
    return (s.x / this.r.vw) * 2 - 1;
  }

  private resize(): void {
    this.r.resize();
    const g = this.game;
    if (!g) return;
    // a phone turned on its side before anything is built: quietly swap to the layout painted for that shape
    if (this.pickVariant() !== this.variant && g.world.waveIndex < 0 && g.world.towers.length === 0 && !this.busy && !g.ended) {
      void (this.missionIndex !== null ? this.startMission(this.missionIndex) : this.startLevel(this.levelIndex));
      return;
    }
    g.insetTop = this.hud.topInset;
    g.resize();
  }

  // ------------------------------------------------------------------------------------------- the frame
  private loop(now: number): void {
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.frame(dt);
    requestAnimationFrame((t) => this.loop(t));
  }

  frame(dt: number): void {
    this.input.poll(dt);
    const g = this.game;
    if (!g) return;
    g.frame(dt);
    this.hud.update(dt);
    this.pollT -= dt;
    if (this.pollT <= 0) {
      this.pollT = 0.5;
      const w = g.world;
      if (this.bossMusic && !g.ended) {
        const here = w.enemies.some((e) => e.def.boss);
        if (here) this.bossSeen = true;
        else if (this.bossSeen) {
          // the big one is down, or through: back to the level's own tune
          this.bossMusic = false;
          this.bossSeen = false;
          this.audio.music(g.level.theme.music);
        }
      }
    }
  }
}
