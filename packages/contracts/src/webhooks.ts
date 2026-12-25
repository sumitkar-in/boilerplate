/** Events a tenant may have sent to its own systems (13.10). Payloads carry ids, never personal data or amounts. */
export const WEBHOOK_EVENTS = [
  "accounting.bill.created",
  "accounting.bill.allocated",
  "accounting.bill.deallocated",
  "accounting.voucher.posted",
  "accounting.voucher.reversed",
  "inventory.stock.low",
  "crm.lead.converted",
  // Task events carry ids only, never a title or a person.
  "tasks.task.created",
  "tasks.task.updated",
  "tasks.comment.added",
] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];
