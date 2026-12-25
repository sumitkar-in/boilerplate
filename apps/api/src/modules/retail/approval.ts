/** Whether a bill of this total has to be approved first; `limit` empty means none does. */
export const needsApproval = (total: bigint, limit: bigint | null): boolean =>
  limit !== null && total >= limit;
