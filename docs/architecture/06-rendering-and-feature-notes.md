# Rendering layer and per-version notes

> Part of the [Architecture](README.md).

## Rendering layer notes (v0.2)

* `domain/content/floors.ts` only names materials (`FloorKind`, `WallKind`, lamp colour, darkness); `infrastructure/three/textures.ts` turns those names into procedural canvas textures. The domain never learns what a texture is.
* `LevelView` builds floors, merged walls, furniture, doors and instanced light pools from `Level` + theme.
* `Effects` is the only subscriber that turns events into particles, blood decals and `Gore.dismember(...)` calls.
* Shadows: one `DirectionalLight` (2048 map) that follows the player; materials are `MeshStandardMaterial` with ACES tone mapping.

## Notes for v0.6

* **New AI strategies**: `SnipeBehavior`, `BlinkBehavior`, `MedicBehavior`, registered in `EnemySystem` by `def.ai.kind`. `Enemy.stun` pauses the AI (used by door slams).
* **Door slam**: `PlayerSystem.slamDoor()` (called from `kick()`) is pure simulation and emits `doorSlam`; `LevelView` animates the swing-door leaves, `Effects`/audio react to the event.
* **Themes as data**: `FloorTheme.furniture` (`wall | open | post` sets) and `rug` flag select props; `LevelView` maps prop kinds to meshes.
* **Story**: `domain/content/story.ts` (data) -> `RunSession` phase `story` -> `presentation/StoryView.ts`. `storyEnabled` defaults to false so headless tests skip it.
* **Blueprint**: `Player.hasBlueprint` (domain), `presentation/Minimap.ts` and floor arrows in `EntityViews` (infrastructure) both read the same `Level`; nothing flows back.

## Notes for v0.6.1 (cartoon look)

Purely infrastructure: `toon.ts` (banded diffuse lighting), `OutlinePass` in `post.ts` (depth-based ink lines), and retuned lighting/textures. The domain and application layers are unchanged.

## Notes for v0.7

* **Soundtrack look (v0.9)**: the mix is tuned against measured reference tracks (band shares, stereo width, loudness). `docs/design/09-presentation.md` lists the targets. Tracks may set a `gate` pattern that chops the pad chords.
* **Music**: `infrastructure/audio/MusicEngine.ts` (sequencer + synth voices, distorted buses, side-chain) and `tracks.ts` (songs as data). `AudioPort.setMusic` takes a `MusicState { track, intensity, alicorn, danger }`; `GameApp` picks the track from the phase and the floor theme.
* **i18n**: `domain/i18n` holds the dictionaries as plain data (`en.ts` collects English from the content tables, `uk.ts` translates every key) and the pure template formatter with Ukrainian plural forms. `application/Locale` implements the `Translator` port; the language is saved in `SaveData.lang`, the browser language is read only in `main.ts`. Application code hands `Msg` keys (objectives, banners, upgrade texts) to the presentation, which renders them through `presentation/texts.ts`. `tests/i18n.test.ts` keeps both dictionaries in sync.
* **Casino**: `CasinoView` animates reel strips, particles (`CoinShower`, 2D canvas) and cards; `CasinoSession` emits `casinoReelStopped` / `casinoResult` for the sounds. `evaluateSpin` returns positional categories, `matched` and `wildAs` so card n visibly comes from reel n.
* **Elevator**: `RunSession` emits `elevatorEntered` and waits `ELEVATOR_CLOSE_TIME` before switching phase; `presentation/ElevatorTransition` animates the doors.
* **Floor bosses**: `LevelSpec.boss`; `ClearMode` spawns it when the building is clear; `application/ai/MiniBossBehavior` (strategy `miniboss`) holds the attack rotations; `domain/rules/bossScaling` scales boss health with the player's power. The HUD names attacks from the `bossAttack` event.
* **Game feel**: `TimeScale` decides on "cool kill" slow motion and emits `slowMotion`; the HUD vignette, audio whoosh and music dip listen to it. `infrastructure/three/outfit.ts` dresses the player model from `Player.mods`.
