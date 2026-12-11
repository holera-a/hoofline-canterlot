# Changelog

All notable changes to this project are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/), versioning: [SemVer](https://semver.org/).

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
