# Hoofline Canterlot: Lucky Streak

## Download

Grab the latest build from the **[Releases](../../releases/latest)** page:

| File | What it is |
|---|---|
| Windows zip (`…win64.zip` / `…win32-x64.zip`) | **Windows**: unzip anywhere and run `Hoofline Canterlot.exe` (`F11` = full screen). SmartScreen may warn about an unsigned app: *More info → Run anyway*. |
| Web zip (`…-web.zip`, from v0.8.4 on) | **Any OS**: the static web build. Unzip and serve the folder, e.g. `python3 -m http.server` or `npx serve`, then open the printed address (it does not work from `file://`). |

Releases are built by GitHub Actions (`.github/workflows/release.yml`) when a `v*` tag is pushed or when the workflow is run by hand from the Actions tab.
To build the desktop app yourself (works on Linux/macOS too, no Wine needed):

```bash
npm install
npm run build
npm run package:win   # -> release/Hoofline Canterlot-win32-x64/
```

The desktop shell (`desktop/main.cjs`) is a small Electron window that serves the web build through a private
`app://` protocol, so the game runs exactly as in the browser.

> *Hotline Miami* meets a Vegas casino, set in the *My Little Pony* universe.
> A fast top-down shooter in realistic, PBR-lit casino interiors in **TypeScript + three.js**, built as a first-year semester project
> (KPI, "Programming Fundamentals").

**The hook — "every kill pulls the lever".** A live three-reel slot machine sits in the corner of the screen
and spins on **every kill**. A pair gives a short buff, three of a kind gives a power-up, and three crowns turn
you into an **ALICORN** (8 s of invincible chaos). Between levels you visit the **Cashier's Cage**, a second slot
machine that sells permanent upgrades — and lets you gamble bits for a better tier.

## Play from source

```bash
npm install
npm run dev          # http://localhost:5173
```

| URL parameter | Effect |
|---|---|
| `?demo` | Cheat keys for showing the game: `F1` god mode, `F2` all weapons, `F3` clear level, `F4` +300 bits, `Shift+F4` heal |
| `?demo&level=3` | Start the run at level 3 (1-5) |
| `?seed=42` | Fixed seed: the same buildings and the same slot luck every time |

The title screen shows an **autopilot bot** playing in the background (attract mode), so the game is
interesting before you press anything.

### Controls

| Input | Action |
|---|---|
| `W A S D` | Move |
| Mouse / left button | Aim / fire |
| `Space` or `Shift` | Dash (short invulnerability) |
| Right button or `E` | Kick (knock-back, reflects enemy bolts) |
| `1`-`5`, wheel, `Q` | Switch weapon |
| `R` | Restart the run · `P`/`Esc` pause · `M` mute · `Enter` confirm |
| `L` | Language: English / Українська (main menu and pause) |
| Casino | `Space` spin · `Q`/`W`/`E` hold a reel · `1`-`3` pick a card · `B` another prize · `Enter` elevator |

## The game in one minute

* A **run is 5 levels**: *Canterlot Lobby* → *Slot Hall* → a **random activity level** (*Pinkie's Party Room*
  shooting gallery or *Roulette Pit*) → *Discord's Menagerie* → boss **Discord's Vault**.
* **Clear levels** are procedurally generated buildings (BSP floor plans). Enemies guard rooms and patrol.
  They notice you by **sight or by noise** — a gunshot wakes the neighbours. Clear a **wing** to unlock the
  next VIP door and set a **checkpoint**.
* Every building floor ends with a **floor boss** (Pit Boss, One-Armed Bandit, Queen Chrysalis) with its own
  special attacks; the elevator opens only when it falls. Boss health grows with your power.
* The game speaks **English and Ukrainian**; the soundtrack is synthesized live and follows the fight.
* Die? **BUY IN** with bits to respawn at the checkpoint, or start over (`R`).
* **FULL RUN** (each level 3-5 minutes) or **QUICK RUN** (~7 minutes total, same code, smaller levels).

## Quality gates

```bash
npm run typecheck    # strict TypeScript
npm test             # 120+ unit and headless simulation tests (a bot plays whole levels without a browser)
npm run build        # type-check + production bundle in dist/
```

## Documentation

Everything lives in [docs/](docs/README.md), grouped by topic:

| Folder | What is inside |
|---|---|
| [docs/design/](docs/design/README.md) | Game design by topic: loop, Lucky Streak, weapons, enemies, casino, controls, balance, plus the [lore](docs/design/lore.md) |
| [docs/architecture/](docs/architecture/README.md) | Clean-architecture layers, ports & adapters, events, algorithms, testing |
| [docs/course/](docs/course) | [Course topics → code map](docs/course/COURSEWORK_MAP.md), [3-minute demo script](docs/course/DEMO_SCRIPT.md) |
| [docs/project/](docs/project) | [Roadmap](docs/project/ROADMAP.md), [development diary](docs/project/DEVLOG.md), and the [CHANGELOG](CHANGELOG.md) |

## Music and licensed tracks

The game ships with its own **synthesized soundtrack** (WebAudio, no files; tuned to a dark synthwave / 90s club mix).
Settings → **Licensed tracks** (on by default) can instead play recorded tracks, but only if you install the audio
files yourself: they are copyrighted by their owners, so they are **not** in this repository (`public/licensed/*.mp3`
is git-ignored). Without the files the option changes nothing and the built-in soundtrack plays.

```bash
npm run licensed -- "/path/to/folder/with/the/mp3/files"   # copies and renames them into public/licensed/
```

The files are recognised by the label at the end of their names; which one plays when:

| Label | Plays |
|---|---|
| `HOUSE` | Home scenes before floors 1-3 |
| `HOUSELate` | Home scenes after the third mission (and the epilogue) |
| `FIGHT1` ... `FIGHT8` | Fight levels: one is picked at random for every level, never the same as on the previous level |
| `BOSS1` | Boss floors |
| `ENDING` | Victory screen |

To get the music into the Windows `.exe`, install the files **before** building (the build copies `public/` into the app):

```bash
npm run licensed -- "/path/to/folder"
npm run build
npm run package:win   # -> release/Hoofline Canterlot-win32-x64/ (about 100 MB bigger with the music)
```

Menu, casino and game over always use the built-in music. Details: [public/licensed/README.md](public/licensed/README.md).

## Tech

TypeScript 7 (strict) · three.js 0.187 · Vite 8 · Vitest 5. **No art files**: every model, texture and icon is generated
by code, and the built-in sound effects and music are synthesized, so the repository is tiny and contains no third-party
assets. The only optional recorded audio is the licensed tracks above, which you supply yourself.

*Non-commercial educational fan project. My Little Pony is a trademark of Hasbro; no official assets are used.*
