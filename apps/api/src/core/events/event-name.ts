/** `<module>.<entity>.<verb>`, lower-case, e.g. `crm.lead.converted`. */
const EVENT_NAME = /^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$/;

export const isEventName = (name: string): boolean => EVENT_NAME.test(name);

export function assertEventName(name: string): void {
  if (!isEventName(name)) {
    throw new Error(
      `Invalid event name "${name}": expected <module>.<entity>.<verb>`,
    );
  }
}
