// This module's own API calls/hooks — talks to the matching backend
// routes at apps/api/src/modules/payroll/payroll.controller.ts
// (gated by @RequireFeature('payroll')).
//
// export async function fetchPayroll() {
//   const res = await fetch('/api/payroll', { headers: { 'x-tenant-id': tenantId } });
//   return res.json();
// }
export {};
