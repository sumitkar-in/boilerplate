// This module's own API calls/hooks — talks to the matching backend
// routes at apps/api/src/modules/loans/loans.controller.ts
// (gated by @RequireFeature('loans')).
//
// export async function fetchLoans() {
//   const res = await fetch('/api/loans', { headers: { 'x-tenant-id': tenantId } });
//   return res.json();
// }
export {};
