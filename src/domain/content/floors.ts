/**
 * Visual themes ("decor packs") for the levels of Canterlot Casino.
 */
export type ThemeId = 'lobby' | 'slotHall' | 'party' | 'roulette' | 'menagerie' | 'vault' | 'home';

/** Material families the renderer knows how to paint (pure names: the domain stays free of graphics code). */
export type FloorKind = 'marble' | 'parquet' | 'carpetBurgundy' | 'carpetTeal' | 'carpetGreen' | 'concrete' | 'felt' | 'steel' | 'partyWood' | 'moss' | 'cobble';
export type WallKind = 'ivory' | 'wood' | 'pastel' | 'emerald' | 'burgundy' | 'concrete' | 'hedge';

export interface FloorTheme {
  /** Floor materials that rooms pick from (by room id) so a building does not look uniform. */
  readonly floors: readonly FloorKind[];
  readonly wall: WallKind;
  /** Colour of the warm interior lighting. */
  readonly lamp: number;
  /** 0..1 how dark the level is. */
  readonly darkness: number;
  readonly id: ThemeId;
  readonly neonA: number;
  readonly neonB: number;
  readonly carpetA: string;
  readonly carpetB: string;
  readonly background: number;
  /** Rugs in big rooms (palace and casino only). */
  readonly rug: boolean;
  /** Which furniture the generator scatters (see FURNITURE). */
  readonly furniture: FurnitureSet;
}

/** The three roles furniture plays in a room, filled differently by each location. */
export interface FurnitureSet {
  /** Long object snapped to a wall. */
  readonly wall: 'machine' | 'sofa' | 'cage';
  /** Squarish object standing in the open. */
  readonly open: 'table' | 'planter' | 'hay';
  /** Slim post (cover that is easy to walk around). */
  readonly post: 'pillar' | 'tree';
}

/** `neonA` / `neonB` are the colours of signs and small accents only; the rest of a level is realistic. */
export const THEMES: Readonly<Record<ThemeId, FloorTheme>> = {
  lobby: {
    id: 'lobby', floors: ['marble', 'carpetBurgundy', 'marble'], wall: 'ivory', lamp: 0xffd9a0, darkness: 0.35,
    neonA: 0xffc857, neonB: 0xd62839, carpetA: '#5a1a22', carpetB: '#6e2430', background: 0x0b0806, rug: true,
    furniture: { wall: 'sofa', open: 'planter', post: 'pillar' },
  },
  slotHall: {
    id: 'slotHall', floors: ['carpetBurgundy', 'carpetTeal'], wall: 'burgundy', lamp: 0xffc070, darkness: 0.5,
    neonA: 0xffd23f, neonB: 0xff3b5c, carpetA: '#3a1218', carpetB: '#4c1a22', background: 0x0a0506, rug: true,
    furniture: { wall: 'machine', open: 'table', post: 'pillar' },
  },
  party: {
    id: 'party', floors: ['partyWood'], wall: 'pastel', lamp: 0xfff0c8, darkness: 0.2,
    neonA: 0xff6ad5, neonB: 0xffe14d, carpetA: '#7a5a3a', carpetB: '#8a6a44', background: 0x120a10, rug: false,
    furniture: { wall: 'machine', open: 'table', post: 'pillar' },
  },
  roulette: {
    id: 'roulette', floors: ['parquet'], wall: 'wood', lamp: 0xffcf8a, darkness: 0.45,
    neonA: 0xff3030, neonB: 0x7dff6b, carpetA: '#3a2412', carpetB: '#4a2e18', background: 0x070504, rug: false,
    furniture: { wall: 'machine', open: 'table', post: 'pillar' },
  },
  menagerie: {
    id: 'menagerie', floors: ['moss', 'cobble', 'moss'], wall: 'hedge', lamp: 0xc8ffb0, darkness: 0.5,
    neonA: 0xa6e86a, neonB: 0xffb347, carpetA: '#1a3a1c', carpetB: '#244a26', background: 0x040804, rug: false,
    furniture: { wall: 'cage', open: 'hay', post: 'tree' },
  },
  home: {
    id: 'home', floors: ['parquet'], wall: 'wood', lamp: 0xffd9a0, darkness: 0.4,
    neonA: 0xffc857, neonB: 0xd62839, carpetA: '#5a2a3a', carpetB: '#6a3448', background: 0x0b0806, rug: true,
    furniture: { wall: 'sofa', open: 'table', post: 'pillar' },
  },
  vault: {
    id: 'vault', floors: ['steel', 'concrete'], wall: 'concrete', lamp: 0xff9a4a, darkness: 0.6,
    neonA: 0xff8a1f, neonB: 0xffd23f, carpetA: '#262626', carpetB: '#333333', background: 0x060504, rug: false,
    furniture: { wall: 'machine', open: 'table', post: 'pillar' },
  },
};
