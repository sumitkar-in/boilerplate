import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TenantDbService } from '../../src/core/database/tenant-db.service';
import { EventRegistry } from '../../src/core/events/event-registry.service';
import { OutboxRelayService } from '../../src/core/events/outbox-relay.service';
import { FeatureFlagsService } from '../../src/core/feature-flags/feature-flags.service';
import type { TestTenant } from './test-db';

/** Does what the worker's relay does, once, so a test can see an event's effect. */
export async function drainEvents(app: INestApplication, tenant: TestTenant) {
  const relay = new OutboxRelayService(
    app.get(TenantDbService, { strict: false }),
    app.get(EventRegistry, { strict: false }),
    app.get(FeatureFlagsService, { strict: false }),
    app.get(ConfigService, { strict: false }),
  );
  await relay.drainTenant({
    id: tenant.tenantId,
    schemaName: tenant.schemaName,
  });
}
