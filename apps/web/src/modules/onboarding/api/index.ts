// This module's own API calls/hooks — talks to the matching backend
// routes at apps/api/src/modules/onboarding/onboarding.controller.ts
// (gated by @RequireFeature('onboarding')).
//
// export async function fetchOnboarding() {
//   const res = await fetch('/api/onboarding', { headers: { 'x-tenant-id': tenantId } });
//   return res.json();
// }
export {};
