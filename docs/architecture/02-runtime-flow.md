# Run-time flow

> Part of the [Architecture](README.md).

## Run-time flow

```mermaid
flowchart TD
    RAF[requestAnimationFrame] --> APPF[GameApp.frame]
    APPF --> POLL[InputPort.poll]
    POLL --> INTENT[build PlayerIntent<br/>human input or Autopilot]
    INTENT --> TS[TimeScale: hit-stop / slow-mo]
    TS --> RS[RunSession.update]
    RS --> LS[LevelSimulation.update]
    LS --> SYS[PlayerSystem → AlertSystem → EnemySystem → LevelMode<br/>→ HazardSystem → ProjectileSystem → PickupSystem]
    SYS -- emits events --> BUS[(EventBus)]
    BUS --> AUD[WebAudioEngine]
    BUS --> FX[Effects: particles · shake · flash]
    BUS --> HUD[Hud: popups · reels · banners]
    APPF --> VIEWS[FrameView.update<br/>ThreeScene + Ui]
```

### Run state machine (`RunSession`)

```mermaid
stateDiagram-v2
    [*] --> menu: attract-mode bot plays
    menu --> level: FULL / QUICK RUN
    level --> casino: elevator reached
    casino --> level: pick card, take elevator
    level --> gameOver: died
    gameOver --> level: BUY IN (checkpoint)
    gameOver --> level: new run (R)
    level --> victory: Discord defeated
    victory --> casino: endless mode
    gameOver --> menu
    victory --> menu
```

Inside a level, `GameWorld.phase` is `intro → fighting → cleared → exited` (or `dead`).
