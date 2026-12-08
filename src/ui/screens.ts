import type { Save } from '../core/save';
import { POWERS } from '../data/defs';
import { LEVELS } from '../data/levels';
import { BRIEFER, MISSIONS, baseIndex } from '../data/missions';
import type { Difficulty } from '../data/types';
import { h, icon, uiAsset } from './el';

export interface ScreensHost {
  save: Save;
  play(level: number): void;
  playMission(mission: number): void;
  resume(): void;
  restart(): void;
  toLevels(): void;
  toTitle(): void;
  next(): void;
  changed(): void;
  click(): void;
}

export type ScreenName = 'loading' | 'title' | 'select' | 'brief' | 'pause' | 'options' | 'result';

const DIFF: { id: Difficulty; name: string; text: string }[] = [
  { id: 'story', name: 'Story', text: 'Foes are frailer. A gentle evening by the fire.' },
  { id: 'normal', name: 'Normal', text: 'The way the tale is meant to be told.' },
  { id: 'veteran', name: 'Veteran', text: 'Foes are far tougher. Every coin counts.' },
];

// a full address: a relative one inside a CSS custom property would be read against the stylesheet, not the page
const MAPS = new URL(import.meta.env.BASE_URL + 'assets/maps/', document.baseURI).href;
const kodokFace = (who: string): string => new URL(import.meta.env.BASE_URL + `assets/ui/kodok/${who}.webp`, document.baseURI).href;

/** Everything that is not the playfield: loading, title, level choice, pause and the end-of-level card. */
export class Screens {
  private readonly el: Record<ScreenName, HTMLElement>;
  private readonly bar: HTMLElement;
  private readonly levelGrid: HTMLElement;
  /** Which list the level screen shows: the campaign or the Kodok missions. */
  mode: 'campaign' | 'missions' = 'campaign';
  private readonly selectRibbon: HTMLElement;
  private readonly modeBtns: HTMLButtonElement[] = [];
  private readonly briefBody: HTMLElement;
  private readonly diffLabel: HTMLElement;
  private readonly diffBtns: HTMLButtonElement[] = [];
  private readonly resultBody: HTMLElement;
  private readonly fader: HTMLElement;
  private readonly toggleRows: HTMLElement[] = [];
  current: ScreenName | null = null;
  private starTimers: number[] = [];

  constructor(parent: HTMLElement, private readonly host: ScreensHost) {
    const click = <T extends () => void>(fn: T) => (): void => {
      host.click();
      fn();
    };

    // --- loading
    this.bar = h('i');
    const loading = h('div.screen.loading.on', icon('lantern'), h('p', 'Lighting the lantern…'), h('div.barrel', this.bar));

    // --- title
    const title = h(
      'div.screen.title',
      h('div.corner', h<'button'>('button.rbtn.small', { 'aria-label': 'Options', onClick: click(() => this.show('options')) }, icon('gear'))),
      h<'button'>('button.pbtn.wide.primary', { onClick: click(() => host.toLevels()) }, icon('play'), 'Play'),
      this.orientButton(),
      this.orientHint,
    );

    // --- level select
    this.levelGrid = h('div.levels');
    this.diffLabel = h('div.label');
    const seg = h('div.seg');
    for (const d of DIFF) {
      const b = h<'button'>('button.pbtn.sm', {
        onClick: click(() => {
          host.save.data.difficulty = d.id;
          host.save.write();
          this.refreshLevels();
        }),
      }, d.name);
      this.diffBtns.push(b);
      seg.appendChild(b);
    }
    this.selectRibbon = h('div.ribbon', 'Choose Your Stand');
    const tabs = h('div.seg.modes');
    for (const [id, label] of [['campaign', 'Kampanye'], ['missions', 'Misi Kodok']] as const) {
      const b = h<'button'>('button.pbtn.sm', {
        onClick: click(() => {
          this.mode = id;
          this.refreshLevels();
        }),
      }, label);
      this.modeBtns.push(b);
      tabs.appendChild(b);
    }
    const select = h(
      'div.screen.select',
      h('header', h<'button'>('button.rbtn', { 'aria-label': 'Back', onClick: click(() => host.toTitle()) }, icon('back')), this.selectRibbon),
      tabs,
      this.levelGrid,
      h('footer', seg, this.diffLabel),
    );

    // --- pause and options share their switches
    const pause = h(
      'div.screen.veil',
      h(
        'div.panel.dialog',
        h('div.ribbon', 'Paused'),
        h(
          'div.col',
          h<'button'>('button.pbtn.primary', { onClick: click(() => host.resume()) }, icon('play'), 'Resume'),
          h<'button'>('button.pbtn', { onClick: click(() => host.restart()) }, icon('restart'), 'Start Over'),
          h<'button'>('button.pbtn', { onClick: click(() => host.toLevels()) }, icon('home'), 'Leave'),
        ),
        this.toggles(),
        h(
          'div.keys',
          h('b', '1 2 3 4'), h('span', 'build archer, guards, spire, bombard'),
          h('b', 'Space'), h('span', 'sound the horn early'),
          h('b', 'U · X · R'), h('span', 'upgrade · sell · move guards'),
          h('b', 'Q · W'), h('span', 'Ember Rain · Call the Watch'),
          h('b', 'F · P'), h('span', 'double speed · pause'),
          h('b', 'Wheel, drag'), h('span', 'zoom and look around'),
        ),
      ),
    );
    const options = h(
      'div.screen.veil',
      h('div.panel.dialog', h('div.ribbon', 'Options'), this.toggles(), this.fullscreenButton(), this.orientButton(), h<'button'>('button.pbtn.primary', { onClick: click(() => this.show(this.optionsBack)) }, 'Done')),
    );

    // --- a mission's briefing, given by one of the Kodok heroes
    this.briefBody = h('div.panel.dialog.brief');
    const brief = h('div.screen.veil', this.briefBody);

    // --- result
    this.resultBody = h('div.panel.dialog');
    const result = h('div.screen.veil', this.resultBody);

    this.fader = h('div.fader');
    this.el = { loading, title, select, brief, pause, options, result };
    parent.append(title, select, brief, pause, options, result, loading, this.fader);
    this.current = 'loading';
    this.syncArt();
    window.addEventListener('resize', () => this.syncArt());
    const sync = (): void => this.syncOrient();
    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', () => window.setTimeout(sync, 250));
    document.addEventListener('fullscreenchange', sync);
    this.syncOrient();
  }

  // ------------------------------------------------------------------------------------- landscape on a phone
  private readonly orientBtns: HTMLButtonElement[] = [];
  private readonly orientHint = h('div.orienthint', 'Turn your phone sideways to play in landscape');
  private hintTimer = 0;
  /** True while this page has the screen locked to landscape. */
  private locked = false;

  /** A phone held upright gets a button that goes full screen and turns the game sideways (where the browser allows). */
  private orientButton(): HTMLButtonElement {
    const glyph = h('span.ico.rot', {
      html:
        '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<rect x="3" y="8" width="18" height="11" rx="2"/><path d="M7 4h5a5 5 0 0 1 5 5"/><path d="M15 7l2 2 2-2"/></svg>',
    });
    const label = h('span', 'Landscape');
    const b = h<'button'>('button.pbtn.sm.orient', { onClick: () => void this.toggleOrient() }, glyph, label);
    this.orientBtns.push(b);
    return b;
  }

  private async toggleOrient(): Promise<void> {
    this.host.click();
    type Lockable = ScreenOrientation & { lock?: (o: string) => Promise<void>; unlock?: () => void };
    const so = screen.orientation as Lockable | undefined;
    if (this.locked) {
      // back to holding it upright
      try {
        so?.unlock?.();
      } catch {
        /* nothing to undo */
      }
      this.locked = false;
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      this.syncOrient();
      return;
    }
    const root = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
    try {
      // a browser only lets a page turn the screen while it is full screen
      if (!document.fullscreenElement && root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' });
      if (!so?.lock) throw new Error('no lock');
      await so.lock('landscape');
      this.locked = true;
    } catch {
      // iPhone Safari and some others cannot be turned from a page: ask the player to turn the phone
      if (document.fullscreenElement && !this.locked) await document.exitFullscreen().catch(() => {});
      this.orientHint.classList.add('on');
      window.clearTimeout(this.hintTimer);
      this.hintTimer = window.setTimeout(() => this.orientHint.classList.remove('on'), 3200);
    }
    this.syncOrient();
  }

  private syncOrient(): void {
    const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;
    const upright = window.innerHeight > window.innerWidth;
    if (!document.fullscreenElement) this.locked = false;
    if (!upright) this.orientHint.classList.remove('on');
    for (const b of this.orientBtns) {
      b.hidden = !phone || (!upright && !this.locked);
      b.lastElementChild!.textContent = this.locked ? 'Portrait' : 'Landscape';
    }
  }

  private optionsBack: ScreenName = 'title';

  private toggles(): HTMLElement {
    const row = h('div.toggles');
    const mk = (key: 'music' | 'sound' | 'film', ic: string, label: string): void => {
      const btn = h<'button'>('button.rbtn.small', { 'aria-label': label }, icon(ic));
      const state = h('span');
      const wrap = h('div.toggle', btn, state);
      wrap.dataset.key = key;
      wrap.dataset.label = label;
      btn.addEventListener('click', () => {
        this.host.save.data[key] = !this.host.save.data[key];
        this.host.save.write();
        this.host.changed();
        this.host.click();
        this.syncToggles();
      });
      row.appendChild(wrap);
    };
    mk('music', 'music', 'Music');
    mk('sound', 'sound', 'Sound');
    mk('film', 'hourglass', 'Film look');
    this.toggleRows.push(row);
    return row;
  }

  private fullscreenButton(): HTMLElement | null {
    const root = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
    if (!root.requestFullscreen && !root.webkitRequestFullscreen) return null;
    return h<'button'>('button.pbtn.sm', {
      onClick: () => {
        this.host.click();
        if (document.fullscreenElement) void document.exitFullscreen();
        else if (root.requestFullscreen) void root.requestFullscreen().catch(() => {});
        else root.webkitRequestFullscreen?.();
      },
    }, 'Full Screen');
  }

  private syncToggles(): void {
    const d = this.host.save.data;
    for (const row of this.toggleRows) {
      for (const wrap of Array.from(row.children) as HTMLElement[]) {
        const key = wrap.dataset.key as 'music' | 'sound' | 'film';
        const on = d[key];
        wrap.querySelector('button')!.classList.toggle('off', !on);
        wrap.querySelector('span')!.textContent = `${wrap.dataset.label}: ${on ? 'on' : 'off'}`;
      }
    }
  }

  /** The title painting comes in two shapes; use the one that fits the window. */
  private syncArt(): void {
    const tall = window.innerWidth / window.innerHeight < 0.9;
    const url = `url(${uiAsset(tall ? 'title_tall' : 'title_wide')})`;
    this.el.title.style.backgroundImage = url;
    this.el.select.style.setProperty('--art', url);
    this.el.title.style.backgroundPosition = tall ? 'center 30%' : 'center';
  }

  progress(p: number): void {
    this.bar.parentElement!.style.setProperty('--p', p.toFixed(3));
  }

  show(name: ScreenName | null): void {
    if (name === 'options' && this.current && this.current !== 'options') this.optionsBack = this.current;
    for (const [k, el] of Object.entries(this.el)) el.classList.toggle('on', k === name);
    this.current = name;
    if (name === 'select') this.refreshLevels();
    if (name === 'pause' || name === 'options') this.syncToggles();
    if (name !== 'result') {
      for (const t of this.starTimers) clearTimeout(t);
      this.starTimers = [];
    }
    // put the keyboard and gamepad on the obvious choice
    const first = name ? (this.el[name].querySelector('.primary') as HTMLElement | null) : null;
    if (first && matchMedia('(hover: hover) and (pointer: fine)').matches) first.focus({ preventScroll: true });
    else (document.activeElement as HTMLElement | null)?.blur?.();
  }

  fade(on: boolean): Promise<void> {
    this.fader.classList.toggle('on', on);
    return new Promise((res) => window.setTimeout(res, 380));
  }

  /** Buttons of the screen that is up, in reading order, for arrow keys and gamepads. */
  focusables(): HTMLElement[] {
    if (!this.current) return [];
    return (Array.from(this.el[this.current].querySelectorAll('button')) as HTMLButtonElement[]).filter((b) => !b.disabled && b.offsetParent !== null && !b.classList.contains('locked'));
  }

  refreshLevels(): void {
    const save = this.host.save;
    const diff = save.data.difficulty;
    DIFF.forEach((d, i) => {
      this.diffBtns[i].classList.toggle('chosen', d.id === diff);
      this.diffBtns[i].classList.toggle('dim', d.id !== diff);
      if (d.id === diff) this.diffLabel.textContent = d.text;
    });
    this.levelGrid.replaceChildren();
    const missions = this.mode === 'missions';
    this.modeBtns.forEach((b, i) => {
      b.classList.toggle('chosen', (i === 1) === missions);
      b.classList.toggle('dim', (i === 1) !== missions);
    });
    this.selectRibbon.textContent = missions ? 'Misi Kodok' : 'Choose Your Stand';
    this.levelGrid.classList.toggle('missions', missions);
    if (missions) {
      let first = true;
      MISSIONS.forEach((m, i) => {
        const lv = LEVELS[baseIndex(m)];
        const got = save.missionStars(m.id, diff);
        const frame = h('div.frame');
        frame.style.setProperty('--img', `url(${MAPS}${lv.id}_wide@thumb.webp)`);
        frame.appendChild(h('img.who', { src: kodokFace(m.who), alt: '' }));
        frame.appendChild(h('div.rule', m.rule));
        const primary = got === 0 && first;
        if (primary) first = false;
        const card = h<'button'>(
          'button.lv.mission' + (primary ? '.primary' : ''),
          { 'aria-label': m.name },
          frame,
          h('h3', m.name),
          h('div.stars', ...[0, 1, 2].map((k) => icon('star', k < got ? '' : 'empty'))),
          h('p', lv.name + ' · ' + BRIEFER[m.who].name),
        );
        card.addEventListener('click', () => {
          this.host.click();
          this.brief(i);
        });
        this.levelGrid.appendChild(card);
      });
      return;
    }
    LEVELS.forEach((lv, i) => {
      const got = save.starsFor(lv.id, diff);
      const frame = h('div.frame');
      frame.style.setProperty('--img', `url(${MAPS}${lv.id}_wide@thumb.webp)`);
      frame.appendChild(h('div.pw', { title: POWERS[lv.power].name }, icon(POWERS[lv.power].icon)));
      const stars = h('div.stars', ...[0, 1, 2].map((k) => icon('star', k < got ? '' : 'empty')));
      const card = h<'button'>(
        'button.lv' + (got === 0 ? '.primary' : ''),
        { 'aria-label': lv.name },
        frame,
        h('h3', lv.name),
        stars,
        h('p', lv.tagline),
      );
      card.addEventListener('click', () => {
        this.host.click();
        this.host.play(i);
      });
      this.levelGrid.appendChild(card);
    });
  }

  /** The briefing card before a mission: who speaks, what they say, and the rule of the night. */
  brief(i: number): void {
    const m = MISSIONS[i];
    const who = BRIEFER[m.who];
    const lv = LEVELS[baseIndex(m)];
    const click = (fn: () => void) => (): void => {
      this.host.click();
      fn();
    };
    this.briefBody.replaceChildren(
      h('div.ribbon', m.name),
      h('div.say', h('img.face', { src: kodokFace(m.who), alt: who.name }), h('div.words', h('b', who.name + ' · ' + who.role), h('p', m.brief))),
      h('div.rulebox', h('span', 'Aturan malam ini'), h('b', m.rule)),
      h('p.soft', 'Peta: ' + lv.name + ' · ' + POWERS[lv.power].name),
      h(
        'div.buttons',
        h<'button'>('button.pbtn.sm', { onClick: click(() => this.show('select')) }, icon('back'), 'Kembali'),
        h<'button'>('button.pbtn.sm.primary', { onClick: click(() => this.host.playMission(i)) }, icon('play'), 'Mulai Misi'),
      ),
    );
    this.show('brief');
  }

  result(o: { won: boolean; stars: number; level: number; kills: number; lives: number; best: boolean; hasNext: boolean; startLives?: number; mission?: number | null; onStar(): void }): void {
    const ms = o.mission != null ? MISSIONS[o.mission] : null;
    const kids: (HTMLElement | null)[] = [h('div.ribbon', ms ? (o.won ? 'Misi Berhasil!' : 'Lenteranya Padam') : o.won ? 'Victory!' : 'The Light Is Out')];
    const starEls: HTMLElement[] = [];
    if (o.won) {
      const row = h('div.stars');
      for (let k = 0; k < 3; k++) {
        const s = icon('star', 'empty');
        starEls.push(s);
        row.appendChild(s);
      }
      kids.push(row);
      const lastLevel = o.level === LEVELS.length - 1;
      const line = ms
        ? o.mission === MISSIONS.length - 1
          ? 'Ujian terakhir lulus. Ade, Irfan, dan Difda bangga padamu!'
          : o.stars === 3
            ? 'Sempurna! Keluarga Kodok bersorak.'
            : 'Misi selesai. Lentera masih menyala.'
        : lastLevel
        ? 'The Grand Snuffer is beaten. Every lamp in the land can be lit from this one.'
        : o.stars === 3
          ? 'Hardly a flicker lost. The lantern burns bright.'
          : o.stars === 2
            ? 'The lantern still burns, and the road is quiet.'
            : 'A narrow thing, but the flame lives.';
      kids.push(h('p.line', line));
      if (o.best) kids.push(h('p.soft', ms ? 'Rekor baru untuk ' + ms.name + '.' : 'A new best for ' + LEVELS[o.level].name + '.'));
    } else if (ms) {
      kids.push(h('p.line', 'Musuh sampai ke lentera.'), h('p.soft', 'Aturan malam ini: ' + ms.rule + '. Susun ulang menaramu, atau pilih tingkat Story.'));
    } else {
      kids.push(h('p.line', 'The Gloom reached the lantern.'), h('p.soft', 'Tip: guards hold a crowd in place while archers and spires work. Upgrades beat extra towers.'));
    }
    kids.push(h('div.tally', h('span', icon('sword'), String(o.kills)), h('span', icon('lantern'), `${Math.max(0, o.lives)}/${o.startLives ?? 20}`)));
    const click = (fn: () => void) => (): void => {
      this.host.click();
      fn();
    };
    const buttons = h('div.buttons');
    buttons.appendChild(h<'button'>('button.pbtn.sm', { onClick: click(() => this.host.toLevels()) }, icon('home'), ms ? 'Misi' : 'Levels'));
    buttons.appendChild(h<'button'>('button.pbtn.sm' + (o.won && o.hasNext ? '' : '.primary'), { onClick: click(() => this.host.restart()) }, icon('restart'), ms ? (o.won ? 'Ulangi' : 'Coba Lagi') : o.won ? 'Again' : 'Try Again'));
    if (o.won && o.hasNext) buttons.appendChild(h<'button'>('button.pbtn.sm.primary', { onClick: click(() => this.host.next()) }, icon('play'), ms ? 'Misi Berikutnya' : 'Onward'));
    kids.push(buttons);
    this.resultBody.replaceChildren(...(kids.filter(Boolean) as HTMLElement[]));
    this.show('result');
    starEls.forEach((s, k) => {
      if (k >= o.stars) return;
      this.starTimers.push(
        window.setTimeout(() => {
          s.classList.remove('empty');
          s.classList.add('pop');
          o.onStar();
        }, 550 + k * 420),
      );
    });
  }
}
