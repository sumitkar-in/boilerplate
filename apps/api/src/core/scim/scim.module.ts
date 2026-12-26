import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AuditLogService } from '../common/audit-log.service';
import { TenantsModule } from '../tenants/tenants.module';
import { UsersModule } from '../users/users.module';
import { ScimGroupsService } from './scim-groups.service';
import { ScimTokenService } from './scim-token.service';
import { ScimTokensController } from './scim-tokens.controller';
import { ScimUsersService } from './scim-users.service';
import { ScimController } from './scim.controller';

/** Directory provisioning. Serves requests only, so the worker does not load it. */
@Module({
  imports: [AuthModule, TenantsModule, UsersModule],
  controllers: [ScimController, ScimTokensController],
  providers: [
    ScimTokenService,
    ScimUsersService,
    ScimGroupsService,
    AuditLogService,
  ],
})
export class ScimModule {}
