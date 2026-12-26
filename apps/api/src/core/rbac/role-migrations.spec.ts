import { readFileSync } from 'fs';
import { join } from 'path';
import {
  ACCOUNTING_ROLE_PERMISSIONS,
  APPROVALS_ROLE_PERMISSIONS,
  ASSETS_ROLE_PERMISSIONS,
  CASHIER_ROLE_PERMISSIONS,
  CRM_ROLE_PERMISSIONS,
  HELPDESK_ROLE_PERMISSIONS,
  PAYROLL_ROLE_PERMISSIONS,
  PEOPLE_ROLE_PERMISSIONS,
  INVENTORY_ROLE_PERMISSIONS,
  LEAVE_ROLE_PERMISSIONS,
  ONBOARDING_ROLE_PERMISSIONS,
  PERFORMANCE_ROLE_PERMISSIONS,
  ATTENDANCE_ROLE_PERMISSIONS,
  LOANS_ROLE_PERMISSIONS,
  ORG_ROLE_PERMISSIONS,
  RETAIL_ROLE_PERMISSIONS,
  SALES_ROLE_PERMISSIONS,
} from '@boilerplate/contracts';

const CORE_MIGRATIONS = join(__dirname, '../../../../../drizzle/core');

// One role-grant migration per business module; each must mirror the contracts so existing tenants
// get exactly what new tenants get from DEFAULT_ROLE_PERMISSIONS.
// Role-grant migrations are additive, and an applied one never changes. A module can have several; together
// they must equal the grants in the contracts, so existing tenants get exactly what new tenants get.
const grantsIn = (file: string, role: string): string[] => {
  const sql = readFileSync(join(CORE_MIGRATIONS, file), 'utf8');
  const line = sql.split('\n').find((l) => l.includes(`('${role}'`));
  return line ? (JSON.parse(/'(\[.*\])'/.exec(line)![1]) as string[]) : [];
};

describe.each([
  ['crm', ['0009_crm_role_permissions.sql'], CRM_ROLE_PERMISSIONS],
  [
    'accounting',
    [
      '0010_accounting_role_permissions.sql',
      '0013_accounting_tax_role_permissions.sql',
      '0014_accounting_cost_centre_role_permissions.sql',
      '0032_accounting_draft_role_permissions.sql',
      '0033_accounting_attachment_role_permissions.sql',
      '0034_accounting_comment_role_permissions.sql',
    ],
    ACCOUNTING_ROLE_PERMISSIONS,
  ],
  ['org', ['0011_org_role_permissions.sql'], ORG_ROLE_PERMISSIONS],
  [
    'inventory',
    ['0012_inventory_role_permissions.sql'],
    INVENTORY_ROLE_PERMISSIONS,
  ],
  ['assets', ['0016_assets_role_permissions.sql'], ASSETS_ROLE_PERMISSIONS],
  ['people', ['0020_people_role_permissions.sql'], PEOPLE_ROLE_PERMISSIONS],
  ['payroll', ['0021_payroll_role_permissions.sql'], PAYROLL_ROLE_PERMISSIONS],
  ['loans', ['0019_loans_role_permissions.sql'], LOANS_ROLE_PERMISSIONS],
  [
    'retail',
    ['0017_retail_role_permissions.sql', '0025_retail_reports_permission.sql'],
    RETAIL_ROLE_PERMISSIONS,
  ],
  ['sales', ['0023_sales_role_permissions.sql'], SALES_ROLE_PERMISSIONS],
  [
    'approvals',
    ['0027_approvals_role_permissions.sql'],
    { admin: APPROVALS_ROLE_PERMISSIONS.admin },
  ],
  ['leave', ['0026_leave_role_permissions.sql'], LEAVE_ROLE_PERMISSIONS],
  [
    'onboarding',
    ['0035_onboarding_role_permissions.sql'],
    ONBOARDING_ROLE_PERMISSIONS,
  ],
  [
    'performance',
    ['0039_performance_role_permissions.sql'],
    PERFORMANCE_ROLE_PERMISSIONS,
  ],
  [
    'helpdesk',
    ['0036_helpdesk_role_permissions.sql'],
    { admin: HELPDESK_ROLE_PERMISSIONS.admin },
  ],
  [
    'attendance',
    ['0028_attendance_role_permissions.sql'],
    ATTENDANCE_ROLE_PERMISSIONS,
  ],
] as const)('%s role-grant migrations', (_module, files, roles) => {
  it.each(Object.entries(roles))(
    'grant every %s permission and nothing else',
    (role, permissions) => {
      const granted = files.flatMap((f) => grantsIn(f, role));
      expect([...new Set(granted)].sort()).toEqual([...permissions].sort());
    },
  );
});

describe('voucher reversal permission', () => {
  it('belongs to admins only (via accounting:*), never to members or viewers', () => {
    expect(ACCOUNTING_ROLE_PERMISSIONS.admin).toContain('accounting:*');
    for (const role of ['member', 'viewer'] as const) {
      expect(ACCOUNTING_ROLE_PERMISSIONS[role]).not.toContain(
        'accounting:vouchers:reverse',
      );
      expect(
        ACCOUNTING_ROLE_PERMISSIONS[role].some((p) => p.endsWith(':reverse')),
      ).toBe(false);
    }
  });
});

describe('inventory permissions', () => {
  it('keeps reversal, cancellation, master data and settings with admins', () => {
    for (const role of ['member', 'viewer'] as const) {
      const granted: readonly string[] = INVENTORY_ROLE_PERMISSIONS[role];
      for (const p of granted) {
        expect(p).not.toMatch(/:(reverse|cancel|delete)$/);
        expect(p).not.toMatch(/:settings:(create|update|delete)$/);
        expect(p).not.toMatch(
          /:(items|categories|uoms|warehouses):(create|update)$/,
        );
      }
    }
  });

  it('lets members move stock but not viewers', () => {
    const member: readonly string[] = INVENTORY_ROLE_PERMISSIONS.member;
    const viewer: readonly string[] = INVENTORY_ROLE_PERMISSIONS.viewer;
    for (const p of [
      'inventory:documents:create',
      'inventory:transfers:create',
      'inventory:transfers:dispatch',
      'inventory:transfers:receive',
    ]) {
      expect(member).toContain(p);
      expect(viewer).not.toContain(p);
    }
  });
});

it('the cashier role migration grants exactly the preset', () => {
  const sql = readFileSync(
    join(CORE_MIGRATIONS, '0026_cashier_role.sql'),
    'utf8',
  );
  const granted = JSON.parse(/'(\[.*\])'::jsonb/.exec(sql)![1]) as string[];
  expect(granted).toEqual([...CASHIER_ROLE_PERMISSIONS]);
});
