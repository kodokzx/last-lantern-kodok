export type CoreTower = 'archer' | 'bombard' | 'storm' | 'guard';
/** Each level after the first has one tower of its own, built once per game there. */
export type UniqueTower = 'beehive' | 'heron' | 'hearth' | 'harpoon' | 'mirror' | 'quench' | 'orrery';
export type TowerKind = CoreTower | UniqueTower;
export type EnemyKind =
  | 'snuffer' | 'wickrat' | 'ironlid' | 'gloombat' | 'boss'
  | 'strawjack' | 'thistlekin' | 'gourdbrute' | 'rookwing' | 'barleymow'
  | 'dampling' | 'droplet' | 'hexer' | 'bogtoad' | 'glimmermoth' | 'muckmaw'
  | 'frostling' | 'rimestoat' | 'icehelm' | 'hailwing' | 'yeti'
  | 'bilgegob' | 'scuttler' | 'shellback' | 'gullsnatch' | 'dowse'
  | 'dustcap' | 'scarabling' | 'urnback' | 'kitehawk' | 'colossus'
  | 'sootling' | 'slagskink' | 'slagback' | 'smokewing' | 'furnaceking'
  | 'shadeling' | 'duskhound' | 'nightplate' | 'umbrawing' | 'greatgloom';
export type SoldierKind = 'wickguard' | 'lamplighter';
export type DamageKind = 'physical' | 'magic' | 'true';
export type SpellKind = 'ember' | 'watch';
export type LevelId = 'emberfall' | 'marigold' | 'mosswater' | 'frostspire' | 'saltwind' | 'dunehold' | 'kilnrock' | 'starfall';
/** Each level has one mechanism of its own, worked with the third button (E). */
export type PowerKind = 'watchfires' | 'bale' | 'fork' | 'icewall' | 'ferry' | 'sun' | 'vents' | 'lens';
export type Variant = 'wide' | 'tall';
export type Difficulty = 'story' | 'normal' | 'veteran';

export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  blurb: string;
  /** Which drawn sprite set it uses, and how big it is drawn (height in metres). */
  sprite: string;
  /** The sprite set that stands in while this one's own drawings are not in the game yet. */
  fallback?: string;
  height: number;
  hp: number;
  speed: number;
  armor: number;
  mres: number;
  bounty: number;
  lives: number;
  radius: number;
  flying?: boolean;
  boss?: boolean;
  melee: { dmg: [number, number]; cd: number };
  splitInto?: { kind: EnemyKind; count: number };
  heal?: { amount: number; radius: number; cd: number };
  /** Moves in leaps: a pause to gather, then a bound. */
  hop?: boolean;
  /** 0..1: how much of any slowing it shrugs off. */
  slowRes?: number;
  /** Fraction of its health it wins back each second it goes unhurt. */
  regen?: number;
  /** Below this share of its health it loses its temper and speeds up. */
  enrage?: { at: number; speed: number };
  /** Calls up helpers as it walks. */
  summon?: { kind: EnemyKind; count: number; cd: number };
  /** Runs hot: cold water cracks its armour twice as deep. */
  hot?: boolean;
  /** Which sound it makes when it goes. */
  voice?: 'goblin' | 'squeak' | 'splash' | 'bat';
  /** Short tags shown on the "new foe" card. */
  traits: string[];
}

export interface TowerLevel {
  cost: number;
  range: number;
  cd: number;
  dmg: [number, number];
  splash?: number;
  chains?: number;
  chainRange?: number;
  slow?: number;
  slowTime?: number;
  soldiers?: number;
  soldierHp?: number;
  soldierArmor?: number;
  respawn?: number;
  /** Seconds a swarm stings, a soaking or a mark lasts. */
  dur?: number;
  /** Share of a foe's armour taken off while it is heated or soaked. */
  melt?: number;
  /** Extra damage a marked foe takes from everything (0.25 = a quarter more). */
  mark?: number;
  /** Foes marked at once. */
  targets?: number;
  /** Seconds a harpooned flyer is held down on the road. */
  ground?: number;
  /** A ray heats up to this many times its first strength the longer it holds one foe. */
  ramp?: number;
  /** Share of armour a shot goes straight through. */
  pierce?: number;
  /** One-line summary of what this tier adds, for the upgrade button. */
  note: string;
}

export interface TowerDef {
  kind: TowerKind;
  name: string;
  blurb: string;
  damage: DamageKind;
  hitsAir: boolean;
  levels: TowerLevel[];
  /** The one level this tower belongs to (built once there); core towers have none. */
  home?: LevelId;
  /** Words for the card's subtitle when the usual "damage · reach" does not say it. */
  kindWord?: string;
}

export interface SpellDef {
  kind: SpellKind;
  name: string;
  blurb: string;
  cooldown: number;
}

export interface WaveGroup {
  kind: EnemyKind;
  count: number;
  gap: number;
  at: number;
  path: number;
  hpMul?: number;
}

export interface WaveDef {
  groups: WaveGroup[];
  /** Seconds between the last spawn of this wave and the next wave arriving by itself. */
  next: number;
}

export interface Light {
  /** Map pixels, and height above the ground in metres. */
  x: number;
  y: number;
  h: number;
  r: number;
  color: [number, number, number];
  power: number;
}

export interface LayoutData {
  size: [number, number];
  ppu: number;
  k: number;
  roadHalf: number;
  paths: number[][][];
  pads: number[][];
  entrances: number[][];
  exit: number[];
  lantern: number[];
  /** Height of the painted flame inside the lantern, map pixels. */
  flameH: number;
  /** Metres before the end of the road at which a foe reaches the keep's doorway and springs at the lantern. */
  gate: number;
  lights: Light[];
  occluders: number[][][];
  fires: number[][];
  /** Where the level's own mechanism stands on the painting (map pixels). */
  extras: {
    braziers?: number[][];
    fork?: number[];
    wall?: number[];
    raft?: { y: number; stops: number[] };
    vents?: number[][];
    lens?: number[];
  };
}

export interface PowerDef {
  kind: PowerKind;
  name: string;
  blurb: string;
  /** What to do, in a few words, for the hint line. */
  how: string;
  cooldown: number;
  /** True when the player picks a spot on the field for it. */
  aim: boolean;
  icon: string;
}

export interface LevelTheme {
  /** Colour model for cels away from any fire (multiplied over the drawn colours). */
  ambient: [number, number, number];
  /** Colour of fire light on cels and on the painting. */
  warm: [number, number, number];
  /** How much dynamic firelight shows on the painting (night levels: a lot; daylight: a little). */
  lightGain: number;
  /** Direction the key light comes from on screen, for cast shadows. */
  shadowDir: [number, number];
  shadowLen: number;
  shadowColor: [number, number, number];
  shadowAlpha: number;
  /** Final colour grade, over the whole frame. */
  grade: { lift: [number, number, number]; gain: [number, number, number]; sat: number };
  /**
   * The painting alone, before anything is drawn on it, so the cast stands off it the way cels stand off a painted
   * background. `wb` multiplies every colour; `lo` and `hi` multiply in on top toward the darkest and the brightest
   * parts (to take a yellow wash out of shadows, skies and pale stone and leave the middle tones be); `sat` is its
   * saturation.
   */
  bg: { wb: [number, number, number]; lo: [number, number, number]; hi: [number, number, number]; sat: number };
  /**
   * The cast against the painting: `own` is how much of its own paint a figure keeps away from fire (the rest takes
   * the ambient colour), `ink` how dark the line drawn round its edge is (0 none, 1 the ink colour itself).
   */
  cel: { own: number; ink: number };
  backdrop: [number, number, number];
  /** Drifting bits in the air: embers, leaves, fireflies or snow. */
  weather: 'embers' | 'leaves' | 'fireflies' | 'snow' | 'petals' | 'sand' | 'stars';
  music: string;
}

export interface LevelDef {
  id: LevelId;
  index: number;
  name: string;
  tagline: string;
  startGold: number;
  /** Every foe on this level has its health multiplied by this. */
  hp: number;
  /** What a foe of the last wave pays, as a share of its bounty, falling evenly over the last third of the waves. */
  latePay?: number;
  /** And by this on one layout or the other, so both play about as hard. */
  layoutHp?: Partial<Record<Variant, number>>;
  /** The last wave's foes are this much tougher again (0.5 = half as tough again), rising evenly from the first wave. */
  ramp?: number;
  waves: WaveDef[];
  theme: LevelTheme;
  power: PowerKind;
  /** Set only on a Kodok mission: the special rules of that night. */
  rules?: MissionRules;
}

/** The rules a Kodok mission plays a level under. */
export interface MissionRules {
  /** Only these towers may be built (the level's own tower too, if it is listed). */
  towers?: TowerKind[];
  /** The lantern starts with this many lives instead of 20. */
  lives?: number;
  /** No Ember Rain and no Call the Watch. */
  noSpells?: boolean;
  /** The mission's name and rule, shown on the playfield. */
  label?: string;
}
