import { INestApplication } from '@nestjs/common';
import { DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import { PATH_METADATA, METHOD_METADATA } from '@nestjs/common/constants';
import { createTestApp } from './utils/test-app';
import { PERMISSIONS_KEY } from '../src/core/common/decorators/permissions.decorator';
import { ROLES_KEY } from '../src/core/common/decorators/roles.decorator';
import { SHARED_ACCESS_KEY } from '../src/core/common/decorators/shared-access.decorator';
import { IS_PUBLIC_KEY } from '../src/core/common/decorators/public.decorator';
import { REQUIRE_FEATURE_KEY } from '../src/core/common/decorators/require-feature.decorator';

describe('Permission metadata coverage (e2e)', () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it('every tenant-module route declares a permission, a role or shared access', () => {
    const reflector = app.get(Reflector);
    const scanner = app.get(MetadataScanner);
    const missing: string[] = [];
    for (const wrapper of app.get(DiscoveryService).getControllers()) {
      const { instance, metatype } = wrapper;
      if (!instance || !metatype) continue;
      // Only controllers behind a feature key are tenant modules; platform and auth controllers have their own guards.
      if (!reflector.get(REQUIRE_FEATURE_KEY, metatype)) continue;
      const proto = Object.getPrototypeOf(instance) as object;
      for (const name of scanner.getAllMethodNames(proto)) {
        const handler = (proto as Record<string, () => unknown>)[name];
        if (reflector.get(METHOD_METADATA, handler) === undefined) continue;
        const targets = [handler, metatype];
        const declared = [
          PERMISSIONS_KEY,
          ROLES_KEY,
          SHARED_ACCESS_KEY,
          IS_PUBLIC_KEY,
        ].some((key) => {
          const value = reflector.getAllAndOverride<unknown>(key, targets);
          return Array.isArray(value) ? value.length > 0 : !!value;
        });
        if (!declared) {
          const path = reflector.get<string>(PATH_METADATA, handler);
          missing.push(`${metatype.name}.${name} (${String(path)})`);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});
