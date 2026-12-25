// This module's own API calls/hooks — talks to the matching backend
// routes at apps/api/src/modules/sales/sales.controller.ts
// (gated by @RequireFeature('sales')).
//
// export async function fetchSales() {
//   const res = await fetch('/api/sales', { headers: { 'x-tenant-id': tenantId } });
//   return res.json();
// }
export {};
