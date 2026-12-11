# Changelog

All notable changes to this project are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/), versioning: [SemVer](https://semver.org/).

## [0.5.0] - Reel holds, chaos shift, Ursa Minor

### Added
- **Reel HOLD** in the Cashier's Cage: after a spin, lock up to two reels (`Q` `W` `E` or click) for +10 bits each and re-roll only the rest. Locked reels keep their symbol, the lever shows the total price, and the holds reset after every spin.
- **Ursa Minor**, a slow 14 HP star-bear with a constellation glowing on its back. It rears up for a visible blast ring, slams, and is winded for a moment. Killing it mid-windup cancels the slam. Appears in the High Rollers' Lounge.
- **Discord's chaos shift**: stage 3 now opens with a telegraphed attack in which all pillars in the vault fly to new spots (never near the player, the boss or each other), changing the cover mid-fight. Colliders and path-finding follow immediately.
- Tests: reel holds, cover rearrangement invariants (25 random arrangements stay connected and away from the player), the stage 3 shift, and the Ursa slam cycle.

## [0.4.0] - Models, new enemies, balance

### Added
- **Parasprite Bomber**: a fast, fragile bug that lights a fuse (orange flash and a hazard ring) when it gets close and then detonates. Shooting it before the fuse ends defuses the blast.
- **Corrupted Royal Guard**: an armoured pony with a big gold shield. Ranged hits to the front deal only 15 % damage; kicks, dashes, explosions and shots from behind deal full damage. Frontal hits spark off the shield.
- Boss mercy: every time Discord enters a new stage the player gets +1 apple (banner "LUCKY APPLE") and two seconds of breathing room.
- The mute setting is now remembered between sessions.
- Tests: wing-unlock solvability over 120 seeds, bomber fuse/defuse, guard shield.

### Changed
- Pony, changeling and mage models rebuilt around a smooth lathe-turned body, curved neck, bent hind legs, fetlocks, hooves, a vest and a smaller jaunty hat; every creature gets a dark inverted-hull outline for a readable silhouette.
- Chromatic aberration reduced; scorch marks are warmer; changelings are no longer near-black.
- Slot Hall and High Rollers' Lounge now include bombers and guards; the Lobby stays gentle.

### Fixed
- **Soft-lock in level generation**: when a door lay on a room boundary, `roomAtPoint` fell back to room 0, which could place a VIP door behind its own wing (about 5 % of seeds). It now falls back to the nearest room.

## [0.3.0] - Art direction, shooting VFX, UI redesign

### Added
- Weapon-specific shooting effects: star-shaped muzzle flashes with light, flame jets, smoke puffs, ejected shell casings (shotgun, SMG), confetti cone (party cannon), sparkles (horse-shoe, horn).
- Tracer bolts with a soft additive streak behind a white-hot core; wall hits leave a flash, dust, smoke and a scorch speck; explosions have fireball flashes and smoke clouds.
- Directional camera recoil kick; dash streak and dust.
- Custom reticle that kicks with every shot and shows the dash cooldown as a ring.
- Combo call-outs ("ON A ROLL", "HOT HOOVES", ...).

### Changed
- UI redesigned as "Canterlot Deco": brass double-rule plates, Limelight / Oswald / Special Elite, left-aligned title screen with a numbered menu, floor title cards, a paper receipt on the game-over screen and playing-card upgrade cards. All glow effects and glass panels removed.
- Slot symbols redrawn with outlines and gradients.
- Pony and changeling models: bigger heads, longer horns, tighter manes and tails, changeling chitin is readable instead of pure black.
- The bot used in tests now takes an injectable seeded RNG (removes a flaky test).

## [0.2.0] - Realism and gore

### Added
- Dismemberment: creatures burst into heads, torsos, limbs, tails and wings that bounce, bleed and stay on the floor.
- Persistent blood decals and airborne blood spray; piñatas burst into confetti, wolves into splinters, Discord into chocolate.
- Weapon models, shadows (key light follows the player), warm lamp pools, wall sconces, VIP doors that swing open.
- Google Fonts (Bungee, Oswald, Special Elite) bundled via `@fontsource`.

### Changed
- All levels re-themed realistically: marble, parquet, carpets, felt, steel/concrete, wallpaper with wainscot (PBR + procedural textures, ACES tone mapping). Neon is now only used for small signs.
- Creature models rebuilt with smooth shapes, tapered legs, flowing manes/tails and insect wings.
- UI palette changed from neon pink/cyan to brass, cream and crimson; bloom, scan-lines and grain reduced.
- `enemyHit` / `enemyKilled` events carry the blow direction and a `heavy` flag.

## [0.1.0] - Playable game

### Added
- Clean-architecture TypeScript project (domain / application / infrastructure / presentation) with an automated dependency-rule test.
- Procedural BSP buildings with wings, VIP doors, checkpoints, furniture and enemy placement.
- Hotline-Miami awareness: idle / patrol / alerted enemies, alerted by sight or noise; enemies out of sight are hidden.
- Five levels per run: Canterlot Lobby, Slot Hall, a random activity (Pinkie's Party Room gallery or Roulette Pit), High Rollers' Lounge, Discord's Vault boss; endless mode afterwards.
- FULL RUN and QUICK RUN modes.
- **Lucky Streak**: live three-reel slot machine that spins on every kill (pairs, triples, alicorn mode).
- Casino between levels: free spin, upgrade cards, paid re-spins; buy-in to continue after death.
- Five weapons, dash, kick, combo and grades.
- three.js renderer with bloom and a custom post-processing shader, procedural voxel models, pooled particles.
- Procedural Web Audio sound effects and reactive synthwave music.
- DOM HUD, menus, casino UI; attract-mode autopilot; `?demo`, `?seed`, `?level` URL options.
- 58 automated tests, including headless bot playthroughs of whole levels.

## [0.0.1] - Foundation
- Project scaffold: Vite, three.js, Vitest, design documents.
