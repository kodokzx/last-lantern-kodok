import { LEVEL_BY_ID, LEVELS } from './levels';
import type { LevelDef, LevelId, MissionRules, WaveDef } from './types';

/** Who gives the briefing: the three Kodok heroes. */
export type Briefer = 'ade' | 'irfan' | 'difda';

export const BRIEFER: Record<Briefer, { name: string; role: string }> = {
  ade: { name: 'Ade', role: 'Pemanah Api' },
  irfan: { name: 'Irfan', role: 'Penjaga Jalan' },
  difda: { name: 'Difda', role: 'Pembawa Lentera' },
};

/** A Kodok mission: one of the eight painted maps, played again under a special rule. */
export interface MissionDef {
  id: string;
  base: LevelId;
  name: string;
  /** The rule in a few words, shown on the card. */
  rule: string;
  who: Briefer;
  brief: string;
  rules: MissionRules;
  /** Foes' health on top of the level's own. */
  hp?: number;
  gold?: (base: number) => number;
  waves?: (base: WaveDef[]) => WaveDef[];
}

export const MISSIONS: MissionDef[] = [
  {
    id: 'hujan-panah', base: 'emberfall', name: 'Hujan Panah Ade', rule: 'Hanya Menara Pemanah', who: 'ade',
    brief: 'Irfan dan Difda sedang menyalakan lentera di desa bawah. Malam ini tinggal aku dan busurku. Bangun menara pemanah di mana-mana, naikkan levelnya, dan jangan biarkan satu goblin pun lewat!',
    rules: { towers: ['archer'] }, hp: 1.0, gold: (g) => g + 50,
  },
  {
    id: 'tembok-irfan', base: 'marigold', name: 'Tembok Irfan', rule: 'Pos Penjaga dan Pemanah saja', who: 'irfan',
    brief: 'Dua jalan, satu gerbang lumbung. Penjagaku menahan mereka di jalan, Ade memanah dari belakang. Tanpa menara petir, tanpa meriam. Kita tahan bersama!',
    rules: { towers: ['guard', 'archer'] }, hp: 0.72, gold: (g) => g + 90,
  },
  {
    id: 'satu-sumbu', base: 'mosswater', name: 'Satu Sumbu', rule: 'Lentera hanya punya 1 nyawa', who: 'difda',
    brief: 'Sumbu lenteraku tinggal satu. Satu musuh saja yang sampai, apinya padam. Jaga kedua jalan di sekeliling kolam, jangan ada yang lolos.',
    rules: { lives: 1 }, hp: 0.85, gold: (g) => g + 120,
  },
  {
    id: 'badai-salju', base: 'frostspire', name: 'Badai Salju', rule: 'Musuh 40% lebih kuat · koin awal +150', who: 'irfan',
    brief: 'Badai membuat mereka keras seperti es. Pukulan kita harus lebih berat. Bekal koin kita lebih banyak malam ini, jadi pakailah dengan bijak.',
    rules: {}, hp: 1.4, gold: (g) => g + 150,
  },
  {
    id: 'tanpa-sihir', base: 'saltwind', name: 'Tanpa Sihir', rule: 'Tanpa Hujan Bara dan Panggil Penjaga', who: 'difda',
    brief: 'Aku harus menjaga kapal feri, jadi malam ini tidak ada bantuan sihir. Tidak ada Hujan Bara, tidak ada Panggil Penjaga. Hanya menara dan kecerdikanmu.',
    rules: { noSpells: true }, hp: 0.85,
  },
  {
    id: 'kantong-tipis', base: 'dunehold', name: 'Kantong Tipis', rule: 'Koin awal tinggal separuh', who: 'ade',
    brief: 'Badai pasir menerbangkan separuh bekal kita. Mulai dari menara murah, panggil gelombang lebih awal untuk bonus koin, lalu naikkan level pelan-pelan.',
    rules: {}, hp: 1.0, gold: (g) => Math.round((g * 0.45) / 10) * 10,
  },
  {
    id: 'dua-raja', base: 'kilnrock', name: 'Dua Raja Tungku', rule: 'Dua bos di gelombang terakhir', who: 'irfan',
    brief: 'Kabar buruk dari tungku tua: Raja Tungku tidak datang sendirian. Di gelombang terakhir, dua raja menyerbu bersamaan. Simpan koin dan Hujan Bara untuk mereka.',
    rules: {}, hp: 1.0,
    waves: (ws) => ws.map((w, i) => {
      if (i !== ws.length - 1) return w;
      const boss = w.groups.find((g) => g.kind === 'furnaceking');
      return boss ? { ...w, groups: [...w.groups, { ...boss, at: boss.at + 9, path: boss.path === 0 ? 1 : 0 }] } : w;
    }),
  },
  {
    id: 'ujian-terakhir', base: 'starfall', name: 'Ujian Terakhir', rule: '5 nyawa · tanpa sihir', who: 'ade',
    brief: 'Ini ujian terakhir keluarga Kodok. Lentera hanya punya lima nyawa, dan tak ada sihir yang menolong. Tiga tangga, satu lensa. Tunjukkan semua yang sudah kamu pelajari!',
    rules: { lives: 5, noSpells: true }, hp: 0.7, gold: (g) => g + 120,
  },
];

/** The level a mission is played on: the base map with the mission's rules, purse, foes and waves. */
export function missionLevel(m: MissionDef): LevelDef {
  const base = LEVEL_BY_ID[m.base];
  return {
    ...base,
    startGold: m.gold ? m.gold(base.startGold) : base.startGold,
    hp: base.hp * (m.hp ?? 1),
    waves: m.waves ? m.waves(base.waves) : base.waves,
    rules: { ...m.rules, label: m.name + ' · ' + m.rule },
  };
}

/** Where a mission's map sits in the campaign (for its picture and power). */
export function baseIndex(m: MissionDef): number {
  return LEVELS.findIndex((l) => l.id === m.base);
}
