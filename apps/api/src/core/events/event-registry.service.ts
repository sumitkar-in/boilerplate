import { Injectable } from '@nestjs/common';
import { assertEventName } from './event-name';
import type { EventHandlerRegistration } from './events.types';

/**
 * Modules register handlers in `onModuleInit`, so core never imports a module.
 * Handlers for a feature that is off for a tenant are skipped; enabling it later does NOT replay
 * events that were already dispatched.
 */
@Injectable()
export class EventRegistry {
  private readonly handlers = new Map<string, EventHandlerRegistration[]>();

  register(registration: EventHandlerRegistration): void {
    assertEventName(registration.eventType);
    const list = this.handlers.get(registration.eventType) ?? [];
    if (list.some((h) => h.name === registration.name)) {
      throw new Error(
        `Event handler "${registration.name}" is already registered`,
      );
    }
    list.push(registration);
    this.handlers.set(registration.eventType, list);
  }

  /** A module's handlers, as event type and handler name; handler names are `<module>.<handler>`. */
  handlersOf(moduleKey: string): Array<{ eventType: string; name: string }> {
    return [...this.handlers].flatMap(([eventType, list]) =>
      list
        .filter((h) => h.name.startsWith(`${moduleKey}.`))
        .map((h) => ({ eventType, name: h.name })),
    );
  }

  handlersFor(eventType: string): readonly EventHandlerRegistration[] {
    return this.handlers.get(eventType) ?? [];
  }
}
