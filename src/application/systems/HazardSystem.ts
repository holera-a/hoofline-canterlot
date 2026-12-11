import { dist } from '../../domain/math/geometry';
import type { EventBus } from '../EventBus';
import type { GameWorld } from '../GameWorld';
import type { CombatService } from './CombatService';

/** Delayed floor explosions (Discord's chocolate rain, roulette pads). */
export class HazardSystem {
  constructor(
    private readonly world: GameWorld,
    private readonly bus: EventBus,
    private readonly combat: CombatService,
  ) {}

  update(dt: number): void {
    const { world } = this;
    for (let i = world.hazards.length - 1; i >= 0; i--) {
      const h = world.hazards[i]!;
      h.timer -= dt;
      if (h.timer > 0) continue;
      world.hazards.splice(i, 1);
      this.bus.emit({ type: 'explosion', x: h.x, z: h.z, radius: h.radius, color: 0xff8a1f, hostile: true });
      const p = world.player;
      if (p.alive && dist(h.x, h.z, p.pos.x, p.pos.z) < h.radius + p.radius * 0.5) {
        this.combat.hurtPlayer(h.x, h.z);
      }
    }
  }
}
