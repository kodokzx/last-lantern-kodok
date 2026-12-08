import type { Difficulty, LevelId } from '../data/types';

const KEY = 'last-lantern-save-v1';

export interface SaveData {
  v: 1;
  /** Best stars per level and difficulty. */
  stars: Partial<Record<LevelId, Partial<Record<Difficulty, number>>>>;
  difficulty: Difficulty;
  music: boolean;
  sound: boolean;
  film: boolean;
  /** Best stars per Kodok mission and difficulty. */
  missions: Record<string, Partial<Record<Difficulty, number>>>;
  /** Foes whose introduction card has been shown. */
  met: string[];
}

const fresh = (): SaveData => ({ v: 1, stars: {}, difficulty: 'normal', music: true, sound: true, film: true, met: [], missions: {} });

export class Save {
  data: SaveData = fresh();

  constructor() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const d = JSON.parse(raw) as Partial<SaveData>;
        if (d && d.v === 1) this.data = { ...fresh(), ...d };
      }
    } catch {
      /* private mode or a damaged save: start clean */
    }
  }

  write(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* nowhere to keep it; play on */
    }
  }

  starsFor(level: LevelId, difficulty: Difficulty): number {
    return this.data.stars[level]?.[difficulty] ?? 0;
  }

  missionStars(id: string, difficulty: Difficulty): number {
    return this.data.missions[id]?.[difficulty] ?? 0;
  }

  recordMission(id: string, difficulty: Difficulty, stars: number): boolean {
    if (stars <= this.missionStars(id, difficulty)) return false;
    (this.data.missions[id] ??= {})[difficulty] = stars;
    this.write();
    return true;
  }

  record(level: LevelId, difficulty: Difficulty, stars: number): boolean {
    const cur = this.starsFor(level, difficulty);
    if (stars <= cur) return false;
    (this.data.stars[level] ??= {})[difficulty] = stars;
    this.write();
    return true;
  }
}
