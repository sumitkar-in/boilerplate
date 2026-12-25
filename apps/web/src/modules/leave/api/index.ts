// This module's own API calls/hooks — talks to the matching backend
// routes at apps/api/src/modules/leave/leave.controller.ts
// (gated by @RequireFeature('leave')).
//
// export async function fetchLeave() {
//   const res = await fetch('/api/leave', { headers: { 'x-tenant-id': tenantId } });
//   return res.json();
// }
export {};
