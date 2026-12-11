import type { EventOf, EventType, GameEvent } from './events';

type Handler<T extends EventType> = (event: EventOf<T>) => void;

/**
 * Tiny typed publish/subscribe hub. `on('enemyKilled', e => ...)` gives `e`
 * the exact event type, so the compiler checks every listener.
 */
export class EventBus {
  private readonly handlers = new Map<EventType, Array<(e: never) => void>>();
  private readonly anyHandlers: Array<(e: GameEvent) => void> = [];

  /** Subscribes to one event type. Returns an unsubscribe function. */
  on<T extends EventType>(type: T, handler: Handler<T>): () => void {
    const list = this.handlers.get(type) ?? [];
    list.push(handler as (e: never) => void);
    this.handlers.set(type, list);
    return () => {
      const i = list.indexOf(handler as (e: never) => void);
      if (i >= 0) list.splice(i, 1);
    };
  }

  /** Subscribes to every event (used by tests and debug tools). */
  onAny(handler: (e: GameEvent) => void): () => void {
    this.anyHandlers.push(handler);
    return () => {
      const i = this.anyHandlers.indexOf(handler);
      if (i >= 0) this.anyHandlers.splice(i, 1);
    };
  }

  emit(event: GameEvent): void {
    const list = this.handlers.get(event.type);
    if (list) for (const h of list.slice()) (h as (e: GameEvent) => void)(event);
    for (const h of this.anyHandlers) h(event);
  }
}
