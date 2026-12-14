import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdateTenantSettingsDto } from '../src/core/tenants/dto/update-tenant-settings.dto';

const check = (settings: unknown) =>
  validate(plainToInstance(UpdateTenantSettingsDto, { settings }));

describe('tenant settings validation', () => {
  it('accepts a valid nested payload, including cleared optional fields', async () => {
    const errors = await check({
      security: { sessionTimeoutMinutes: 0, allowedDomains: ['a.com'] },
      data: { retentionDays: 365 },
      notifications: { fromEmail: '' },
      integrations: { webhookUrl: '' },
    });
    expect(errors).toHaveLength(0);
  });
  it('rejects the wrong type inside a section', async () => {
    expect(
      await check({ security: { allowedDomains: 'a.com' } }),
    ).not.toHaveLength(0);
    expect(await check({ navigation: { showSearch: 'yes' } })).not.toHaveLength(
      0,
    );
    expect(await check({ dashboard: { widgets: ['nope'] } })).not.toHaveLength(
      0,
    );
  });
  it('rejects values outside their range', async () => {
    expect(
      await check({ security: { sessionTimeoutMinutes: 5000 } }),
    ).not.toHaveLength(0);
    expect(await check({ data: { retentionDays: 999999 } })).not.toHaveLength(
      0,
    );
  });
});
