import { ORG_BRANCH_ACCESS_BYPASS } from '@boilerplate/contracts';
import { hasPermission } from '../../../core/rbac/permissions';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import { fromJobTenant, toJobTenant } from './job-tenant';

const roundTrip = (permissions: string[]) =>
  fromJobTenant(
    JSON.parse(
      JSON.stringify(
        toJobTenant({
          permissions: new Set(permissions),
        } as unknown as TenantContext),
      ),
    ) as ReturnType<typeof toJobTenant>,
  );

describe('job tenant', () => {
  it('keeps the branch limit across the queue', () => {
    expect(
      hasPermission(
        roundTrip([ORG_BRANCH_ACCESS_BYPASS]).permissions,
        ORG_BRANCH_ACCESS_BYPASS,
      ),
    ).toBe(true);
    expect(
      hasPermission(roundTrip([]).permissions, ORG_BRANCH_ACCESS_BYPASS),
    ).toBe(false);
  });
});
