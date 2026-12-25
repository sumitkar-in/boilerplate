import type { Visitor, VisitorInput } from "../api";

/** Walk-ins are checked in on save; expected visitors wait for check-in. */
export type FormMode = "walkIn" | "expected";

/** A datetime-local input shows wall-clock time, not UTC. */
function toLocalInput(iso: string): string {
  const date = new Date(iso);
  const shifted = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return shifted.toISOString().slice(0, 16);
}

export function toFormValues(visitor: Visitor | null) {
  if (!visitor) return {};
  return {
    name: visitor.name,
    phone: visitor.phone,
    email: visitor.email,
    company: visitor.company,
    purpose: visitor.purpose,
    hostEmployeeId: visitor.hostEmployeeId,
    hostName: visitor.hostName,
    vehicleNumber: visitor.vehicleNumber,
    notes: visitor.notes,
    expectedAt: visitor.expectedAt ? toLocalInput(visitor.expectedAt) : null,
  };
}

/** The modal sends null for a cleared field and omits one never filled. */
export function toInput(values: Record<string, unknown>): VisitorInput {
  const input = { ...values } as VisitorInput;
  if (input.expectedAt) {
    input.expectedAt = new Date(input.expectedAt).toISOString();
  }
  return input;
}
