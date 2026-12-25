import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { CurrentTenant } from '../common/decorators/current-tenant.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import type { TenantContext } from '../tenants/tenant-context';
import { LoginHistoryQueryDto } from './dto/login-history.dto';
import { LoginHistoryService } from './login-history.service';

@ApiTags('auth')
@ApiBearerAuth()
@Controller('auth/login-history')
export class LoginHistoryController {
  constructor(private readonly history: LoginHistoryService) {}

  @Get()
  @ApiOkResponse({ description: 'Your own sign-ins to this workspace.' })
  mine(@CurrentTenant() t: TenantContext, @Query() q: LoginHistoryQueryDto) {
    return this.history.list(t.tenantId || null, t.userId, q.limit, q.offset);
  }

  /** Everyone's sign-ins to this workspace: owners and admins only. */
  @Get('all')
  @UseGuards(RolesGuard)
  @Roles('owner', 'admin')
  all(@CurrentTenant() t: TenantContext, @Query() q: LoginHistoryQueryDto) {
    return this.history.list(t.tenantId || null, undefined, q.limit, q.offset);
  }
}
