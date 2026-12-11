/**
 * Visual themes ("decor packs") for the levels of Canterlot Casino.
 */
export type ThemeId = 'lobby' | 'slotHall' | 'party' | 'roulette' | 'lounge' | 'vault';

export interface FloorTheme {
  readonly id: ThemeId;
  readonly neonA: number;
  readonly neonB: number;
  readonly carpetA: string;
  readonly carpetB: string;
  readonly background: number;
}

export const THEMES: Readonly<Record<ThemeId, FloorTheme>> = {
  lobby: {
    id: 'lobby', neonA: 0xff2bd6, neonB: 0x19f3ff, carpetA: '#1a0733', carpetB: '#2a0f52', background: 0x0a0016,
  },
  slotHall: {
    id: 'slotHall', neonA: 0xffd23f, neonB: 0xff3b6b, carpetA: '#2a0a1c', carpetB: '#42102f', background: 0x14000c,
  },
  party: {
    id: 'party', neonA: 0xff6ad5, neonB: 0xffe14d, carpetA: '#3a0a40', carpetB: '#561460', background: 0x1a0020,
  },
  roulette: {
    id: 'roulette', neonA: 0xff2b3a, neonB: 0x7dff6b, carpetA: '#0a1a10', carpetB: '#10301c', background: 0x04100a,
  },
  lounge: {
    id: 'lounge', neonA: 0x7dff6b, neonB: 0xb96bff, carpetA: '#08261c', carpetB: '#0e3d2d', background: 0x00140e,
  },
  vault: {
    id: 'vault', neonA: 0xff8a1f, neonB: 0x5fd0ff, carpetA: '#2b1200', carpetB: '#47220a', background: 0x140700,
  },
};
