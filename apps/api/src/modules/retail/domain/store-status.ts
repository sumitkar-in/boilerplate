export const STORE_ORDER_STATUSES = [
  'ready',
  'unpaid',
  'billed',
  'return_needed',
  'cancelled',
  'ignored',
] as const;
export type StoreOrderStatus = (typeof STORE_ORDER_STATUSES)[number];
