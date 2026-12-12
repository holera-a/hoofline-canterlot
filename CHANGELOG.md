# Changelog

All notable changes to this project are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/), versioning: [SemVer](https://semver.org/).

## [0.12.1] - Hero back to her classic proportions

- Lucky Streak is slim again (the first versions' body, head, ears and horn), keeping the new animations, glowing horn tip, cutie marks and alicorn wings. The chibi look stays for enemy ponies. The top hat sits straight, and the floating weapon prop beside the hero is no longer drawn (weapons, muzzle flashes and bolts work as before).

## [0.12.0] - Ponies that read as ponies

- New chibi pony model: a fat barrel body, a head wider than the body with a muzzle, big shiny eyes with highlights and eyebrows, large pointed ears tilted outwards, stubby splayed legs with feathered fetlock tufts, a mane and tail made of overlapping locks, and cutie marks (golden horseshoe for Lucky Streak) on both flanks. The horn tip glows. From the high camera the hero and every pony enemy now read as ponies instead of long tubes.
- Animation rewrite (`animateRig` with a reusable `AnimState`): idle breathing, ear twitch, tail swish, mane and tail follow-through that grows with speed, trot into gallop, dash stretch, rear-up kick, flinch when hurt, recoil and horn spark when shooting, alert reaction (head snaps up, ears pin back, frown), look-around while patrolling.
- Alicorn mode: feathered wings unfold, the mane and tail cycle through the rainbow, a rainbow bead trail follows Lucky. A jackpot or a cleared level makes her hop for joy.
- One signature animation per enemy: changeling wing buzz, mage orbs, medic heal sparkles, sniper rifle and beam flicker, timberwolf growl, Ursa stomp, windigo mist, guard shield thrust, bomber sac, piñata wobble, Discord twist.
- Debug page `/?models` shows every model in a row (see docs/design/09-presentation.md). The game entry is now `src/boot.ts`, which loads the game or the gallery.
- Gameplay, hitboxes and the simulation are unchanged.

## [0.11.1] - Far less slow motion

- Slow motion and hit-stop were firing on almost every action. Now: ordinary kills, explosions and Lucky Streak effects never slow time; hit-stop only on heavy kills and when you are hurt (short, at most once per 0.6 s); "cool kill" slow motion only for a four-kill burst, an Ursa kill or every 20th combo kill, at most once per 8 s and a bit shorter and milder. Cleared wings (shorter), the boss kill, a cleared level and your death still get their slow motion.

## [0.11.0] - A dirtier home before every floor

- Lucky's cottage (the live top-down home scene between floors) now gets filthier with every floor. Four stages from `clutterLevel(homeIndex)` in `domain/content/story.ts`: tidy-ish (floor 1), messy (floors 2-3), filthy (floor 4), wrecked (floor 5 and the epilogue). Each home keeps everything from the one before and adds more.
- The items are fixed data in `domain/content/homeClutter.ts` (hand-placed pieces plus scatter groups seeded from the item number, so the room is identical on every load): bottles and cans, pizza boxes and takeaway cartons, overflowing ashtrays, crumpled paper and receipts, poker chips and playing cards, spent shell casings, bloody towels and boots, a dish pile with mould, black bin bags, overturned chairs, cobwebs, and floor stains (spilled drinks, dirt, blood, a scorch mark). Planters die from stage 2.
- Rendered by `infrastructure/three/HomeClutter.ts` from a few shared geometries and materials. Flies circle the garbage (from home 3), cockroaches dash along the walls (from home 4), and the lamp starts to stutter (from home 4).
- Mood: the light gets dimmer and sickly yellow-green, the vignette closes in, and the post shader has a new film grain and tint (`uGrain`, `uTint`) that only the home scenes use.
- Story: a few extra narration and dialogue lines that comment on the mess (English and Ukrainian).
- Tests: `tests/homeClutter.test.ts` (stages, accumulation, determinism, nothing inside the furniture).

## [0.10.0] - Licensed tracks option

- Settings: new toggle "Licensed tracks" (on by default). When on, recorded music plays instead of the built-in synth soundtrack: HOUSE at home before floors 1-3, HOUSELate at home after the third mission (and in the epilogue), a random FIGHT1-8 on every fight level (picked when the level starts, never the same as on the previous level), BOSS1 on boss floors, ENDING on the victory screen. Menu, casino and game over keep the synth music.
- The audio files are copyrighted and are not committed. `npm run licensed -- "<folder>"` copies them into the git-ignored `public/licensed/` (see its README). Without the files, or when a file fails to load, the synth music plays as before.
- New pure rules `domain/rules/soundtrack.ts` (which cue for which moment), `LicensedPlayer` adapter (streamed `<audio>` elements, crossfade, loop), `AudioPort.setLicensed`, `MusicState.cue`.

## [0.9.2] - Buttons that always click, pricier slots

- Fix: buttons sometimes ignored mouse clicks. The casino and game-over screens rewrote the buttons' inner HTML every frame, so a pressed child element could be replaced before the mouse was released and the browser dropped the click. A new `setHtml` helper only writes when the text really changed.
- Casino: a paid spin now starts at `20 + 8 x floor` bits (28 on floor 1) and every further spin in the same visit costs 30% more than the last (28, 36, 47, 61, 79 ...). Holding a reel costs 15 bits.

## [0.9.1] - A less polished, more human title screen

- Title screen: tilted ticket-style buttons, a handwritten marker note under the logo (Caveat font, Cyrillic included), a sticky-note high score, paper grain on the panel, plainer wording for the hints in English and Ukrainian.

## [0.9.0] - Last words

### Added
- **Floor bosses talk when they die.** About a second after the kill the fight freezes and the boss gets a few last lines with Lucky (`domain/content/bossTalk.ts`, English and Ukrainian). Each one knows something Lucky does not want to hear: the pit boss says her sister never came to the casino, Lucky did, and pawned the jar herself; the bandit remembers every coin she fed it; the hive queen found nothing in her to eat. Enter / click goes on, Esc skips; turned off together with the story scenes in the settings.
- **Beaten-up boss portraits** (`presentation/bossArt.ts`, original designs): an old croupier with a gouged-out eye and a slashed muzzle, a slot-machine head with smashed glass, torn wires and a bleeding coin slot, a pale moth-like hive queen with a burst eye and a snapped antenna. They go through the same dithered pixel-art pipeline as the other talking heads (`PixelPortrait` now takes a boss id), on a blood-red stripe palette; the HUD hides while they talk and the silent speaker sinks into the dark.

## [0.9.0] - Soundtrack in the Hotline Miami style

### Changed
- **Every track was rewritten** after studying three reference tracks (Miami Disco, Deep Cover, Silver Lights): tempo, key, groove and frequency balance were measured and the synthesizer was tuned to match (about half of the energy between 60 and 250 Hz, nothing above 4 kHz, wide stereo, steady loudness). Tracks now sit at 123 BPM F# minor (Lobby), 117 BPM D minor disco (Slot Hall), 121 BPM F major (Party Room), 98 BPM G# minor (Roulette Pit), 108 BPM B minor (Menagerie), 128 BPM E phrygian (boss), 96 BPM C# minor (menu), 117 BPM F major (casino and victory).
- Grooves follow the references: kicks that skip around beat three, backbeat on 2 and 4, sparse hats, long held lead notes.
- **Engine**: steep roll-off above ~4 kHz, a bus compressor that glues the mix, heavier low end, wide supersaw pads fanned across the stereo field, alternately panned arpeggios, thicker detuned leads with a filter sweep, rhythmic **gate** for pad chords (`gate` in `tracks.ts`), softer and darker hats, deeper kick.

- Mix balance pass: per-track `leadGain` trim (boss and victory leads no longer swamp the bass), more open bass filters for the lobby and menagerie themes, softer acid line.

## [0.8.4] - Docs by topic, unlimited casino, scarcer bits

### Changed
- **Casino**: you can keep spinning for as long as you can pay. After picking a card, *Another prize* (`B`) buys a new spin and pick, and every upgrade you took stays yours. Spin prices are now flat (`8 + 2 x floor` bits) instead of climbing 15, 24, 38, 61 ...
- **Economy**: coin drops are halved (random rounding keeps single-bit drops), Instant Payout 20 / 45 / 100, the alicorn jackpot bonus 75, buy-in starts at 35.
- **Documentation** is grouped by topic: `docs/design/` (the design document split into parts, plus the lore), `docs/architecture/`, `docs/course/`, `docs/project/`, with an index in `docs/README.md`. The README now starts with the download section.

### Added
- `.github/workflows/release.yml`: pushing a `v*` tag builds the Windows desktop zip and the static web zip and publishes a GitHub Release (notes come from this changelog).
- Tests: flat spin price, bit scaling, unlimited extra prizes.

## [0.8.3] - Healing apples, darker soundtrack

### Fixed
- **Mouse clicks in the menus**: the hidden elevator-transition layer was created without its `idle` class and sat over the whole screen, swallowing every click (only the keyboard worked). It now starts idle and only blocks input while the doors cover the screen.

### Added
- Pause screen buttons: **Resume** and **Main menu** (before, only the keys worked).
- **Windows desktop build**: `desktop/` holds an Electron shell that serves the web build via an `app://` protocol; `npm run package:win` packages it with `@electron/packager` (win32 x64). Published as a zip on GitHub Releases.

### Added
- **Healing apples**: medics drop one 30 % of the time, floor bosses always, other enemies 3 % of the time while you are hurt. Only one random apple lies on the floor at a time, with at least 25 s between random drops (three apples could fall at once before this cap). Walk over it to get +1 health (only when hurt, so it waits on the floor otherwise). Red halo, crunch-and-chime sound, green screen flash and a "+1 APPLE" popup. Rule in `domain/rules/loot.ts`; `Pickup.kind` is `'bit' | 'apple'`.
- The test bot goes for a nearby apple when it is hurt.

### Changed
- **Soundtrack rewritten as dark, hypnotic synthwave** (all original compositions): new chord loops, bass lines and melodies for the lobby, slot hall, party room, roulette pit, menagerie and the vault; slower tempos (100-132 BPM instead of 126-150), sparse melodies that only arrive in the drops, a half-time crawl in the menagerie.
- **Music engine**: much deeper side-chain pump with a slower release (`pump`), supersaw pads with up to 5 detuned voices (`padVoices`), and a worn-cassette master stage (slow pitch wobble, flutter, warm saturation, low shelf, rolled-off top, quiet tape hiss). The squelchy acid riff is now opt-in per track (`acid`) and only the final boss keeps it.

## [0.8.2] - Human dialogue, debug panel, heavier horn

### Added
- **Debug panel** (key `` ` `` or F10, any time): unlock all weapons, all weapons +1 level, +300 bits, god mode, heal, skip the floor, straight to the casino, start at floor 1-5 (`RunSession.debugStartAt`). Opening it enables the cheats without `?demo`.
- **Pixel fonts** from Google Fonts (via @fontsource): Tiny5 for the dialogue and hints (a true pixel font with clean Cyrillic: д, ж, ґ, ї, є), Press Start 2P for the portrait name plates. Pixelify Sans was tried first and dropped: its Cyrillic д reads like а.

### Changed
- **All story dialogue rewritten** in English and Ukrainian to sound like people, not a template: Lucky is dry and tired, the mail pony chats and shrugs off a new injury every time, the narrator speaks in short present-tense lines.
- **Talking heads are bigger** (up to 380 px) and Lucky now **faces the mail pony** during the dialogue (she used to keep her back to her).
- **Floor bosses are easier**: less health (Pit Boss 105, Bandit 150, Chrysalis 190), longer pauses between attacks, slower and fewer bolts, fewer mirror images and summons; boss health matches 60 % of the player's extra power (was 80 %), capped at x3.
- **Horn Bolt hits like a cannon**: 3.1 shots/s instead of 5.5, damage 2 (a drone dies in one shot), bigger bolt, stronger recoil, knock-back and screen shake, and a heavy layered sound (crack, falling zap, deep thump, tail).

## [0.8.1] - Pixel-art talking heads

### Changed
- **Dialogue portraits are real pixel art** (`presentation/PixelPortrait.ts`): the bust is rendered at 64x64, crushed to five levels per channel with 4x4 ordered (Bayer) dithering, outlined with a one-pixel ink line and lit by a coloured rim light, then drawn over scrolling dithered stripes (palette per character and mood; red and black for the skeleton) and shown 4x bigger without smoothing. Frames (mood x mouth open/closed x blink) are cached; the head twitches by a pixel at 12 fps, harder while talking. A thick black frame, scanlines and a slanted name plate finish the Hotline Miami look. `ponyBust` can now render a single frozen frame (`BustFrame`).

## [0.8.0] - Home is playable, settings

### Added
- **Playable home between floors (Hotline Miami style)**: instead of a slide show, Lucky is at home in the same top-down 3D view and can walk around (no shooting) - a new level kind `home` (`homeSpec`, `generateHome`: living room, front door, porch) run by `HomeMode`. After a few seconds the doorbell rings (`doorbell` event, ding-dong, a pulsing hint "go and open it"); walking up to the front door opens it, Postmare Parcel is standing on the porch (a friendly `npc` behaviour that looks at you), and the dialogue starts over the live scene (`RunSession.storyDialogue`) with the talking-head portraits. The ticket still plays on the night train; the epilogue happens at home too.
- **Postmare Parcel gets more battered after every floor** (`parcelWear`): a bandaged head and a plaster, then a bruised eye, a torn cap and a sling, then an eye patch and stitches, and on floor 5 and in the epilogue she is a skeleton with red pin-point eyes - in the 3D model at the door (`Enemy.variant`) and in the portraits. Lucky does not notice (two new narrator lines say so).
- **Settings screen** (main menu and pause, key `O`): master / music / effects volume with live preview sounds, mute, language, screen shake (0-100 %), slow motion on cool kills, story scenes on/off. Saved in `SaveData.settings`; `RunSession.updateSettings` emits `settingsChanged` and `main.ts` hands the values to `AudioPort.setVolumes`, `ThreeScene.shakeScale`, `TimeScale.coolKillsEnabled` and `RunSession.storyEnabled`. While it is open, keys do not reach the menus or the game.

## [0.7.2] - Coming home, talking heads

### Added
- **Coming home**: every story scene opens with an arrival. The front door (new, on the right wall) swings open and Lucky walks in, the door shuts, somepony knocks (*knock knock* bubble, the door rattles), the mail pony walks in, and only then the dialogue starts. Enter skips it. New sound cues `door` and `knock`.
- **Hotline Miami style talking heads**: a big cartoon close-up of whoever speaks pops in (with a glitch) over the dialogue: acid striped background that scrolls and shifts hue (red when angry, gold when happy, blue when sad), scanlines, jitter, a flapping mouth and a nodding head while the text types.

### Changed
- **Lucky Streak is a slim strip** under the score (vertical title, 54 px reels, caption on the side) instead of a big panel; the win effects stay. The boss bar moved up accordingly.

## [0.7.1] - Story as a film, Lucky Streak on top

### Added
- **New story scenes** (`presentation/StoryView.ts`, `storyArt.ts`, `story.css`): cinematic letterbox bars that open and close, three SVG layers per place moving with the mouse (parallax) and a slow drift, a dissolve-in for every scene and an Art Deco brass wipe between places.
  - **The cottage** lives: rain streaks and lightning (the room flashes too) at night, dust in a sunbeam at dawn, fireflies at dusk, birds and clouds by day, a crackling fire with sparks, steam from the tea, a flickering lamp, swaying curtains.
  - **The night train** for the ticket: the landscape rushes past at three speeds (hills, trees, telegraph poles and rails), the train rattles, wheels spin, smoke puffs, and the destination glows on the horizon: a domed palace, a SLOTS neon tower, party tents with balloons, a spinning roulette wheel, a hedge dome with eyes, a vault door in a cliff; a searchlight sweeps the sky.
  - **Characters act**: moods per line (`StoryLine.mood`: neutral, happy, angry, surprised, sad, smirk) change brows and mouth; idle breathing and head bob, blinking, a talking mouth while the typewriter types, a jump on surprise; the speaker steps forward.
  - **Epilogue**: sunrise, the jar on the shelf full of glowing bits, and a closing card ("THE END ...or is it?" with the cast).
- **Lucky Streak at the top centre**, bigger (92 px reels), with a lever that is pulled on every spin, light rays behind a win, coin bursts (and coin showers for triples / alicorn) and coloured screen-edge flashes.

### Fixed
- **Floor bosses no longer attack across the map**: they start an attack only with a line of sight within 22 units, their bolts fade after 2.1 s, they are a little slimmer (radius 1.1-1.15) and hop forward along their path when wedged in a doorway (the One-Armed Bandit used to get stuck and shoot from one spot).
- The story character "Lucky" no longer picks up the HUD panel styles.

## [0.7.0] - Sound, casino, Ukrainian, bosses

### Added
- **New soundtrack engine** (`infrastructure/audio/MusicEngine.ts`, tracks as data in `tracks.ts`): synthesized tracks for the menu, story, casino, victory, game over, every location and the boss.
  Drum kit (kick, snare, clap, hats, toms, crash), side-chained bass, pads with reverb, arpeggios with echo, chord stabs, a lead with vibrato.
  Songs are built from 4-bar sections (intro, A, B, break, build, drop) with snare-roll builds, risers, tom fills and crashes on the drop.
- **The music follows the game**: the combo opens the filter and fades in layers, the boss fight gets hotter as Discord loses health, and alicorn mode adds a sparkle layer and +6 % tempo.
- **Full-screen Cashier's Cage**: a slot cabinet with chasing marquee bulbs, long reel strips with motion blur that stop one after another and overshoot, screen shake, a big result banner, coin and confetti particles, a lever, cards dealt face-down that flip over, and a rolling bit counter.
- Casino sounds are driven by the `casinoSpin`, `casinoReelStopped` and `casinoResult` events.
- **Slow motion on cool kills** (`TimeScale`): multi-kills (3 within 0.35 s), big enemies (Ursa, Guard, Timberwolf), every 10th combo kill, brutal overkills and cleared wings slow time down (rate-limited). A `slowMotion` event darkens the screen edges, plays a falling whoosh and a heartbeat, and sinks the music under a low-pass filter.
- **Harder-hitting sound effects**: effects go through a soft-clipping drive; every shot has a transient crack and a low thump, enemy hits are meaty thwacks (louder on crits), kills crunch with a bass punch, explosions have a sub drop and debris.

- **Ukrainian localization** (Українська) next to English. Language switch in the main menu and on the pause screen (`L`), saved with the settings; the first visit follows the browser language (`?lang=uk|en` forces one).
  Clean design: dictionaries are plain data in `domain/i18n` (`en.ts` collects the English content from the content tables, `uk.ts` translates every key), templates support Ukrainian plural forms (`{n|біт|біти|бітів}`),
  the `Locale` service implements the `Translator` port, and the application layer hands `Msg` keys (objectives, banners, upgrade texts) to the presentation layer.
  Cyrillic display fonts: Yeseva One and PT Mono stand in for Limelight and Special Elite, which have no Cyrillic letters.
  `tests/i18n.test.ts` checks that both languages have the same keys and placeholders, that every key used in the code exists, the plural rules, and that no Russian-only letters slip into Ukrainian.
- **Casino cards follow the reels**: card n comes from reel n, the reels that made the combination light up, a wild crown shows which symbol it became ("WILD = ★"), and hovering a card highlights its reel.

- **Golden elevator transition** (`presentation/ElevatorTransition.ts`): stepping into the elevator closes two brass Art Deco doors (sunburst panels) over the screen, the car rides (floor dial needle sweeps, light bands pass through the seam, the car shakes), the bell rings and the doors open on the Cashier's Cage; leaving the casino plays it in reverse into the next floor. `RunSession` waits `ELEVATOR_CLOSE_TIME` (0.8 s) after the new `elevatorEntered` event before switching phase; new sound cues `liftDoors`, `liftRide`, `liftDing`.
- **Flow-state music**: an acid 303-style line in every combat theme, a constant 16th ride once the fight is on, deeper side-chain pumping, the tempo leans forward up to +5 % with the combo, a heartbeat under the music on the last apple (`MusicState.danger`), fewer breakdowns in combat forms, and a fight never drops below a driving base intensity.
- **More gameplay sounds**: a death sound for every enemy kind (changeling buzz, splintering timber, clattering armour, a dying roar, an icy shatter, piñata pop), rising combo stingers every 5 kills, a mechanical rack on weapon switch, spent shells after shotgun / SMG shots, a ringing clang when a bolt hits a Guard shield, a sharper alert stinger, a heavier dash.

- **Floor bosses with special attacks** on every building floor (Lobby: Brass Knuckles the Pit Boss; Slot Hall: the One-Armed Bandit, a slot machine that spins its own reels to pick its attack; Menagerie: Queen Chrysalis with shooting mirror images). Each attack is named in the HUD; three stages each. The elevator opens only when the boss falls.
- **Boss health scales with the player's power** (Discord too): `domain/rules/bossScaling.ts`; Discord also rests less between attacks.
- **Upgrades are visible on the hero** (`infrastructure/three/outfit.ts`): horseshoes, horn rings, spring, cape, scarf, hoof wings, goggles, magnet, necklace, pocket watch, orbiting shields, apple brooches, blueprint scroll, weapon level rings; the floating weapon grows with its level.
- **Lucky Streak panel redesign**: a small slot cabinet with chasing bulbs, bigger reels that roll, a pay line, and loud wins (gold pulse for a pair, flashing shake for a triple, rainbow for the alicorn).
- **Roomier buildings**: Lobby 82x52, Slot Hall 92x58, Menagerie 104x64 (rooms and arenas are larger; enemy budgets +15 %).

### Changed
- **Harder enemies** (the game was too easy): more health (drone 2, mage 3, wolf 6, guard 9, sniper 3, windigo 5, medic 4, Ursa 20, Discord 460), faster reactions (0.1-0.3 s after spotting you, wider field of view, 18 m sight range), mages fire 4-bolt bursts more often, faster and lead their target, snipers aim and reload faster, wolves wind up faster, windigos blink more often; the player's invulnerability after a hit is 0.9 s (was 1.2 s).
- **Party room economy**: piñatas drop 0-1 bits (golden 3-5), the round bonus is 30 % of the pops, and Lucky Streak bit storms there drop 6 bits instead of 30. The bot earned 1162 bits on the full party floor (15-40x a normal floor); now about 280.
- Tests: the floor-length test runs the bot in god mode (it measures length, not survival); the guard test reads the guard's health from the table; the bot counts enemies squeezed between furniture as reachable and steps aside when it is stuck.
- `evaluateSpin` returns positional categories plus `matched` reels and `wildAs`.
- **More aggressive, Hotline Miami-style music**: distorted bass and lead buses (`drive` per track), a saturated kick, an 80s gated-reverb snare, faster combat themes (126-150 BPM) with 16th-note bass lines, a driving arpeggio that never stops in a fight, and a brighter filter floor.

### Fixed
- **The player's head no longer pokes into walls**: the long pony model is slid back along its heading by rays cast from the collision circle (snout/horn in front, tail behind), and the model is a little smaller. The collision circle itself is unchanged, so movement and the bot never get stuck.

## [0.6.1] - Cartoon look

### Changed
- **Toon shading**: diffuse light of every material is cut into three flat bands (patched `lights_physical_pars_fragment`, `infrastructure/three/toon.ts`).
- **Ink outlines everywhere**: a depth-based edge-detection pass draws lines around furniture, walls and characters; character hulls are thicker.
- Brighter, bolder palette: saturated carpets, softer vignette, no film grain, neutral tone mapping, more saturation, indigo-tinted backdrop, less texture noise.
- Fixed three.js warnings (`PCFSoftShadowMap`, undefined blending).

## [0.6.0] - Weapon slots, story, themed locations, new enemies

### Added
- **Weapon slots with icons**: all five slots are always visible at the bottom of the HUD, each with an SVG icon, name, role tag and level; locked slots are dashed with a lock and "CASINO". A **weapon card** pops up on every switch (name, lore line, RATE / POWER / REACH pips).
- **Three new enemies**: *Changeling Sniper* (red laser aim, locks the target for the last 0.35 s, fast bolt), *Windigo* (winds up, then blinks next to you), *Changeling Medic* (flees and heals the most wounded ally with a visible beam).
- **Patrol by default and shouting**: most enemies now start on a patrol route (per-type chance); an alerted enemy shouts and alerts allies within 7 units that have line of sight.
- **Blueprint passive** (granted on floor 1, toggle with `Tab`): a minimap panel plus floor arrows that show enemies in other rooms with their state (patrol / idle / alerted).
- **Kill doors**: kick a swing door and it slams open, crushing enemies on the far side (damage, knock-back, 1.6 s stun) and making noise. Doorways now have visible swinging leaves.
- **Second prize**: after taking a card in the Cashier's Cage you may pay bits (`20 + 6 * floor`, once) for another roll (`B`).
- **Themed locations**: marble lobby with sofas and planters, slot hall, and **Discord's Menagerie** (moss floor, hedge walls, cages, hay, trees) replacing the High Rollers' Lounge. Each theme owns its furniture set.
- **Story between floors**: a home scene where Postmare Parcel delivers letters from Mr. A. Quill with the destination ticket; floor 1 gives the Blueprint as a gift; an epilogue plays before victory. Skip with `Esc`; disable with `?nostory`.
- Tests: `tests/features.test.ts` (sniper, windigo, medic, door slam, stun, patrol ratio, shout chain, second prize, story flow).

### Changed
- Level 4 is now "Discord's Menagerie".
- Casino screen scrolls and compacts on short screens so buttons never clip.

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
