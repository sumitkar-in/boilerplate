export const VISITOR_STATUSES = [
  'expected',
  'checked_in',
  'checked_out',
  'cancelled',
] as const;

export type VisitorStatus = (typeof VISITOR_STATUSES)[number];

export type VisitorSummary = {
  expected: number;
  inside: number;
  checkedOut: number;
};
