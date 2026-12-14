import {
  assertSafeSchemaName,
  toSafeSchemaName,
} from './tenant-migration-runner';
import { CreateTenantDto } from '../tenants/dto/create-tenant.dto';
import { validateSync } from 'class-validator';

describe('Bounded schema identifiers', () => {
  it('accepts a 63 byte physical name', () => {
    expect(toSafeSchemaName('a'.repeat(56))).toHaveLength(63);
  });
  it('refuses names PostgreSQL would truncate', () => {
    expect(() => assertSafeSchemaName('tenant_' + 'x'.repeat(57))).toThrow();
  });
  it.each(['---', 'a'.repeat(57), 'invalid slug'])(
    'rejects invalid slug %s',
    (slug) => {
      expect(
        validateSync(
          Object.assign(new CreateTenantDto(), { slug, features: [] }),
        ),
      ).not.toHaveLength(0);
    },
  );
});
