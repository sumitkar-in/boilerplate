const BATCH_LIMIT = 100;

const batch = () => {
  const value = Number(process.env.HUBSPOT_BATCH_SIZE ?? BATCH_LIMIT);
  // HubSpot takes no more than this in one call.
  return Number.isInteger(value) && value > 0 && value <= BATCH_LIMIT
    ? value
    : BATCH_LIMIT;
};

const overlapSeconds = () => {
  const value = Number(process.env.HUBSPOT_SYNC_OVERLAP_SECONDS ?? 300);
  return Number.isInteger(value) && value >= 0 ? value : 300;
};

export const hubspotSettings = () => ({
  baseUrl: (process.env.HUBSPOT_BASE_URL || 'https://api.hubapi.com').replace(
    /\/$/,
    '',
  ),
  batchSize: batch(),
  // Changes are looked for from this long before the last run, since rows are stamped by two clocks (the
  // database's and the server's). A customer sent twice changes nothing.
  overlapMs: overlapSeconds() * 1000,
  timeoutMs: Number(process.env.HUBSPOT_TIMEOUT_MS) || 15_000,
});
