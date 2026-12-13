/** The ledger report for one ledger with the same filters as the statement the amount came from. */
export function ledgerLink(
  ledgerId: string,
  filters: Record<string, string | undefined>,
) {
  const query = new URLSearchParams({ ledgerId });
  for (const [key, value] of Object.entries(filters)) {
    if (value) query.set(key, value);
  }
  return `../ledger?${query.toString()}`;
}
