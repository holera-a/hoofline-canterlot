/**
 * Visual themes for the floors of Canterlot Casino. After the last theme the
 * list repeats (endless mode).
 */
export interface FloorTheme {
  readonly name: string;
  readonly tagline: string;
  readonly neonA: number;
  readonly neonB: number;
  readonly carpetA: string;
  readonly carpetB: string;
  readonly background: number;
}

export const FLOORS: readonly FloorTheme[] = [
  {
    name: 'Canterlot Lobby', tagline: 'Welcome, high roller. Please check your hooves at the door.',
    neonA: 0xff2bd6, neonB: 0x19f3ff, carpetA: '#1a0733', carpetB: '#2a0f52', background: 0x0a0016,
  },
  {
    name: 'Slot Hall', tagline: 'A thousand machines, one lucky horseshoe.',
    neonA: 0xffd23f, neonB: 0xff3b6b, carpetA: '#2a0a1c', carpetB: '#42102f', background: 0x14000c,
  },
  {
    name: "High Rollers' Lounge", tagline: 'The Zap Apple Jam is on the house.',
    neonA: 0x7dff6b, neonB: 0xb96bff, carpetA: '#08261c', carpetB: '#0e3d2d', background: 0x00140e,
  },
  {
    name: "Discord's Vault", tagline: 'Chaos. Cheese. Chocolate rain. Place your bets.',
    neonA: 0xff8a1f, neonB: 0x5fd0ff, carpetA: '#2b1200', carpetB: '#47220a', background: 0x140700,
  },
];

export const themeForFloor = (floor: number): FloorTheme => FLOORS[(floor - 1) % FLOORS.length]!;
