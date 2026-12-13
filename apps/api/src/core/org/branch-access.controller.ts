import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Put,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentTenant } from '../common/decorators/current-tenant.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import type { TenantContext } from '../tenants/tenant-context';
import { BranchAccessService } from './branch-access.service';
import { ReplaceUserBranchesDto } from './dto/user-branches.dto';

/** Not feature-gated (ADR 0092). Reading your own list needs only branch read; managing others needs `org:user-branches:*`. */
@ApiTags('org')
@ApiBearerAuth()
@ApiSecurity('tenant')
@UseGuards(PermissionsGuard)
@Controller('org')
export class BranchAccessController {
  constructor(private readonly service: BranchAccessService) {}

  @Get('me/branches')
  @Permissions('org:branches:read')
  @ApiOkResponse({
    description:
      'Whether the current user is limited to some branches, and which.',
  })
  mine(@CurrentTenant() tenant: TenantContext) {
    return this.service.mine(tenant);
  }

  @Get('users/:userId/branches')
  @Permissions('org:user-branches:read')
  @ApiOkResponse({ description: 'The branches a user is limited to.' })
  list(
    @CurrentTenant() tenant: TenantContext,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.service.list(tenant, userId);
  }

  @Put('users/:userId/branches')
  @Permissions('org:user-branches:update')
  @ApiOkResponse({
    description:
      'Replaces the branches a user is limited to; an empty list removes the limit.',
  })
  replace(
    @CurrentTenant() tenant: TenantContext,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: ReplaceUserBranchesDto,
  ) {
    return this.service.replace(tenant, userId, dto.branchIds);
  }
}
