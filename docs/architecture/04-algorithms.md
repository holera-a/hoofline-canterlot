# Algorithms

> Part of the [Architecture](README.md).

## Algorithms (good for the oral defence)

| Algorithm | File | Used for |
|---|---|---|
| **Binary space partitioning** (recursive) | `domain/world/LevelGenerator.ts` | Random buildings: split a rectangle into rooms, add a doorway for every cut so all rooms are connected; subtrees become *wings* behind VIP doors |
| **BFS flow field** (8-neighbour, no corner cutting) | `domain/math/flowfield.ts` | One BFS from the player gives every enemy its next step around walls — O(cells) per frame instead of one path search per enemy |
| **Slab-method segment/AABB intersection** | `domain/math/geometry.ts` | Bullets vs walls, line of sight for enemies and for hiding enemies the player cannot see |
| **Swept projectile collision** | `application/systems/ProjectileSystem.ts` | Fast bolts never tunnel through thin walls |
| **Circle vs box push-out** | `domain/math/geometry.ts` | Movement collision for everything |
| **Seeded PRNG (mulberry32)** | `domain/math/rng.ts` | Reproducible levels and slot luck (`?seed=`) and deterministic tests |
| **Weighted random choice, Fisher-Yates shuffle** | `rng.ts`, `slotmath.ts` | Reel symbols, upgrade cards |
| **Noise propagation** | `application/systems/AlertSystem.ts` | A shot alerts enemies within 15 units, a kick 9, an explosion 20, a nearby death 8 (walls halve the radius) |
