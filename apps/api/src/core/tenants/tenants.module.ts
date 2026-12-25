import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { MemberAccessService } from './member-access.service';
import { AuditLogService } from '../common/audit-log.service';
import { AuditLogsController } from '../common/audit-logs.controller';
import { AdminTenantsController } from './admin-tenants.controller';
import { MembershipsService } from './memberships.service';
import { MenuPreferencesService } from './menu-preferences.service';
import { TenantProvisioningService } from './tenant-provisioning.service';
import { TenantResolverMiddleware } from './tenant-resolver.middleware';
import { TenantRolesService } from './tenant-roles.service';
import { TenantsController } from './tenants.controller';
import { TenantClock } from './tenant-clock';
import { TenantsService } from './tenants.service';

@Module({
  imports: [UsersModule],
  controllers: [TenantsController, AdminTenantsController, AuditLogsController],
  providers: [
    TenantsService,
    MembershipsService,
    MemberAccessService,
    TenantRolesService,
    MenuPreferencesService,
    TenantProvisioningService,
    AuditLogService,
    TenantClock,
  ],
  exports: [
    TenantsService,
    MembershipsService,
    MemberAccessService,
    TenantRolesService,
    MenuPreferencesService,
    TenantProvisioningService,
    AuditLogService,
    TenantClock,
  ],
})
export class TenantsModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // '{*splat}' is the Express 5 / path-to-regexp v8 wildcard-all syntax.
    consumer.apply(TenantResolverMiddleware).forRoutes('{*splat}');
  }
}
