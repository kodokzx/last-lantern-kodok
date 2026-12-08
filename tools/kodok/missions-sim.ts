// A rough balance check for the Kodok missions: the same simple bot plays each map's campaign level and its mission.
// npx tsx tools/kodok/missions-sim.ts [difficulty] [runs]
import { TOWER_ORDER, TOWERS, uniqueTower } from '../../src/data/defs';
import { LEVEL_BY_ID, layoutFor } from '../../src/data/levels';
import { MISSIONS, missionLevel } from '../../src/data/missions';
import type { Difficulty, LevelDef, TowerKind } from '../../src/data/types';
import { World } from '../../src/sim/world';

const diff = (process.argv[2] ?? 'normal') as Difficulty;
const runs = +(process.argv[3] ?? 3);

function play(level: LevelDef, seed: number): { won: boolean; lives: number; wave: number; stars: number } {
  const layout = layoutFor(level.id, 'wide');
  const w = new World(level, layout, diff, seed, 'wide');
  const u = uniqueTower(level.id);
  let kinds: TowerKind[] = u ? [...TOWER_ORDER, u] : [...TOWER_ORDER];
  if (level.rules?.towers) kinds = kinds.filter((k) => level.rules!.towers!.includes(k));
  // pads that see the most road first
  const cover = w.pads.map((p, i) => {
    let n = 0;
    for (const path of w.paths) for (let d = 0; d < path.length; d += 0.5) {
      const s = path.at(d, { x: 0, y: 0, tx: 0, ty: 0 } as never) as unknown as { x: number; y: number };
      if (Math.hypot(s.x - p.x, s.y - p.y) < 5.5) n++;
    }
    return { i, n };
  }).sort((a, b) => b.n - a.n);
  // a sensible mix: guards and archers early, then spires and bombards
  const plan: TowerKind[] = ['archer', 'guard', 'archer', 'storm', 'bombard', 'guard', 'archer', 'storm', 'bombard', 'archer', 'storm', 'guard'];
  if (u) plan.splice(3, 0, u);
  let built = 0;
  const dt = 1 / 30;
  let spellT = 0;
  for (let t = 0; t < 60 * 40 && w.state === 'play'; t += dt) {
    // build or upgrade
    for (let tries = 0; tries < 3; tries++) {
      const free = cover.find((c) => !w.pads[c.i].tower);
      let want = plan[built % plan.length];
      if (!kinds.includes(want)) want = kinds[built % kinds.length];
      if (!w.canBuildKind(want)) want = kinds.find((k) => w.canBuildKind(k) && !TOWERS[k].home) ?? kinds[0];
      const upg = w.towers.filter((x) => w.upgradeCost(x) !== null).sort((a, b) => a.level - b.level)[0];
      const builtEnough = built >= Math.min(cover.length, 4 + (w.waveIndex + 1));
      if (free && !builtEnough && w.canBuildKind(want) && w.canAfford(want)) {
        if (w.build(free.i, want)) built++;
      } else if (upg && w.gold >= (w.upgradeCost(upg) ?? 1e9)) w.upgrade(upg);
      else if (free && w.canBuildKind(want) && w.canAfford(want) && w.gold > 250) {
        if (w.build(free.i, want)) built++;
      } else break;
    }
    if (w.waveIndex < 0 && t > 3) w.callWave();
    // spells on the foe nearest the lantern
    spellT -= dt;
    if (spellT <= 0 && w.enemies.length > 4) {
      const e = [...w.enemies].sort((a, b) => b.d - a.d)[0];
      if (w.canCast('ember')) w.cast('ember', e.x, e.y);
      if (w.canCast('watch')) w.cast('watch', e.x, e.y);
      spellT = 1;
    }
    w.step(dt);
    w.events.length = 0;
  }
  return { won: w.state === 'won', lives: w.lives, wave: w.waveIndex + 1, stars: w.state === 'won' ? w.starsNow() : 0 };
}

const row = (name: string, level: LevelDef): string => {
  const rs = Array.from({ length: runs }, (_, k) => play(level, 11 + k * 97));
  const wins = rs.filter((r) => r.won).length;
  return `${name.padEnd(22)} win ${wins}/${runs}  lives ${rs.map((r) => r.lives).join(',').padEnd(12)} wave ${rs.map((r) => r.wave).join(',')}/${level.waves.length}`;
};
console.log('difficulty', diff);
for (const m of MISSIONS) {
  console.log(row('  ' + m.base, LEVEL_BY_ID[m.base]));
  console.log(row('* ' + m.name, missionLevel(m)));
}
