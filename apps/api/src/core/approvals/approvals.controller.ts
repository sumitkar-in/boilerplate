import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentTenant } from '../common/decorators/current-tenant.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { SharedAccess } from '../common/decorators/shared-access.decorator';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import type { TenantContext } from '../tenants/tenant-context';
import { ApprovalsService } from './approvals.service';
import { DelegationsService } from './delegations.service';
import { DelegationDto } from './dto/delegation.dto';
import { ChainsService } from './chains.service';
import {
  ApprovalDecisionDto,
  ChainDto,
  InboxQueryDto,
} from './dto/approval.dto';

const OWN_REQUESTS =
  'Acts only on requests the caller is an approver of or part of; checked per request';

const OWN_DELEGATIONS = 'Acts only on delegations the caller gave or was given';

@ApiTags('approvals')
@ApiBearerAuth()
@ApiSecurity('tenant')
@UseGuards(PermissionsGuard)
@Controller('approvals')
export class ApprovalsController {
  constructor(
    private readonly approvals: ApprovalsService,
    private readonly chains: ChainsService,
    private readonly delegations: DelegationsService,
  ) {}

  @Get('delegations')
  @SharedAccess(OWN_DELEGATIONS)
  listDelegations(@CurrentTenant() t: TenantContext) {
    return this.delegations.list(t);
  }

  @Post('delegations')
  @SharedAccess(OWN_DELEGATIONS)
  delegate(@CurrentTenant() t: TenantContext, @Body() dto: DelegationDto) {
    return this.delegations.create(t, dto);
  }

  @Delete('delegations/:id')
  @SharedAccess(OWN_DELEGATIONS)
  revokeDelegation(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.delegations.revoke(t, id);
  }

  @Get('inbox')
  @SharedAccess(OWN_REQUESTS)
  inbox(@CurrentTenant() t: TenantContext, @Query() q: InboxQueryDto) {
    return this.approvals.inbox(t, q);
  }

  @Get('requests/:id')
  @SharedAccess(OWN_REQUESTS)
  find(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.approvals.find(t, id);
  }

  @Post('requests/:id/approve')
  @HttpCode(200)
  @SharedAccess(OWN_REQUESTS)
  approve(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApprovalDecisionDto,
  ) {
    return this.approvals.decide(t, id, 'approve', dto.note);
  }

  @Post('requests/:id/reject')
  @HttpCode(200)
  @SharedAccess(OWN_REQUESTS)
  reject(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApprovalDecisionDto,
  ) {
    return this.approvals.decide(t, id, 'reject', dto.note);
  }

  @Get('chains')
  @Permissions('approvals:chains:read')
  listChains(@CurrentTenant() t: TenantContext) {
    return this.chains.list(t);
  }

  @Post('chains')
  @Permissions('approvals:chains:create')
  saveChain(@CurrentTenant() t: TenantContext, @Body() dto: ChainDto) {
    return this.chains.save(t, dto);
  }

  @Delete('chains/:id')
  @Permissions('approvals:chains:delete')
  retireChain(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.chains.retire(t, id);
  }
}
