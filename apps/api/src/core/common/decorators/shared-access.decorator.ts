import { SetMetadata } from '@nestjs/common';

export const SHARED_ACCESS_KEY = 'sharedAccess';

/**
 * Declares that a tenant route is intentionally open to every authenticated member of the tenant, with no
 * per-permission check. The reason is required so a reviewer sees why; the metadata coverage test
 * (test/permission-coverage.e2e-spec.ts) fails for a tenant route that has neither this nor `@Permissions()` or
 * `@Roles()`.
 */
export const SharedAccess = (reason: string) =>
  SetMetadata(SHARED_ACCESS_KEY, reason);
