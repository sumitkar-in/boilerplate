import {
  Body,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { DraftBulkDto } from './dto/draft-bulk.dto';
import { VoucherDraftDto } from './dto/voucher-draft.dto';
import { VoucherDraftsService } from './voucher-drafts.service';

/** Unposted vouchers (ADR 0128). There is no delete: a draft is cancelled. */
@TenantModuleController('accounting', 'accounting/voucher-drafts')
export class VoucherDraftsController {
  constructor(private readonly drafts: VoucherDraftsService) {}

  @Get()
  @Permissions('accounting:voucher-drafts:read')
  @ApiOkResponse({ description: 'Lists voucher drafts.' })
  findAll(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListQueryDto,
  ) {
    return this.drafts.findAll(tenant, query);
  }

  @Post()
  @Permissions('accounting:voucher-drafts:create')
  @ApiCreatedResponse({ description: 'Saves a draft. No balance changes.' })
  create(@CurrentTenant() tenant: TenantContext, @Body() dto: VoucherDraftDto) {
    return this.drafts.create(tenant, dto);
  }

  @Post('bulk')
  @HttpCode(200)
  @Permissions('accounting:voucher-drafts:update')
  @ApiOkResponse({ description: 'Submits, posts or cancels several drafts.' })
  bulk(@CurrentTenant() tenant: TenantContext, @Body() dto: DraftBulkDto) {
    return this.drafts.bulk(tenant, dto.action, dto.ids);
  }

  @Get(':id')
  @Permissions('accounting:voucher-drafts:read')
  @ApiOkResponse({ description: 'One voucher draft.' })
  findOne(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.drafts.findOne(tenant, id);
  }

  @Put(':id')
  @Permissions('accounting:voucher-drafts:update')
  @ApiOkResponse({ description: 'Replaces a draft. Creator only.' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VoucherDraftDto,
  ) {
    return this.drafts.update(tenant, id, dto);
  }

  @Post(':id/post')
  @HttpCode(200)
  @Permissions('accounting:voucher-drafts:update', 'accounting:vouchers:create')
  @ApiOkResponse({ description: 'Posts the draft as a voucher, once.' })
  post(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.drafts.post(tenant, id);
  }

  @Post(':id/submit')
  @HttpCode(200)
  @Permissions('accounting:voucher-drafts:update')
  @ApiOkResponse({ description: 'Sends the draft for approval. Creator only.' })
  submit(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.drafts.submit(tenant, id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @Permissions('accounting:voucher-drafts:delete')
  @ApiOkResponse({ description: 'Cancels a draft that is not posted.' })
  cancel(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.drafts.cancel(tenant, id);
  }
}
