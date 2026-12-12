# Architecture

The project follows **Clean Architecture** (a.k.a. ports & adapters / hexagonal): the game *rules* do not
know that three.js, the DOM, Web Audio or `localStorage` exist.


## Contents

| Part | What is inside |
|---|---|
| [01 Layers and ports](01-layers-and-ports.md) | The dependency rule, layer diagram, ports and adapters |
| [02 Run-time flow](02-runtime-flow.md) | Frame loop, `RunSession` state machine |
| [03 Events and patterns](03-events-and-patterns.md) | Typed event bus (Observer), design patterns used |
| [04 Algorithms](04-algorithms.md) | BSP generator, BFS flow field, ray casting, … |
| [05 Testing](05-testing.md) | Unit, architecture and headless bot tests |
| [06 Rendering and per-version notes](06-rendering-and-feature-notes.md) | three.js layer, toon look, music, i18n, bosses, … |
