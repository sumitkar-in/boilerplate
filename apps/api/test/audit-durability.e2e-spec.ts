import { INestApplication } from '@nestjs/common';
import { createTestApp } from './utils/test-app';
import { AuditLogService } from '../src/core/common/audit-log.service';
import { register } from 'prom-client';

describe('Audit writes that fail (e2e)', () => {
  let app: INestApplication;
  let audit: AuditLogService;
  beforeAll(async () => {
    app = await createTestApp();
    audit = app.get(AuditLogService);
  });
  afterAll(async () => {
    await app.close();
  });

  const failures = async () =>
    Number(
      (await register.getSingleMetricAsString('audit_log_write_failures_total'))
        .split('\n')
        .find((l) => l.startsWith('audit_log_write_failures_total '))
        ?.split(' ')[1] ?? 0,
    );

  it('retries a transient failure and then stores the record', async () => {
    const real = audit.log.bind(audit);
    let calls = 0;
    jest.spyOn(audit, 'log').mockImplementation((input) => {
      calls++;
      return calls < 2 ? Promise.reject(new Error('blip')) : real(input);
    });
    const before = await failures();
    await audit.logDurably({ action: 'TEST retry', outcome: 'success' });
    expect(calls).toBe(2);
    expect(await failures()).toBe(before);
    jest.restoreAllMocks();
  });

  it('counts a record that cannot be stored and does not throw', async () => {
    jest.spyOn(audit, 'log').mockRejectedValue(new Error('db down'));
    const before = await failures();
    await expect(
      audit.logDurably({ action: 'TEST lost', outcome: 'error' }),
    ).resolves.toBeUndefined();
    expect(await failures()).toBe(before + 1);
    jest.restoreAllMocks();
  });
});
