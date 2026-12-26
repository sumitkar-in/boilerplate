import {
  Body,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { SharedAccess } from '../../core/common/decorators/shared-access.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { UploadedDocument } from '../people';
import { ClaimPolicyService } from './claim-policy.service';
import { ClaimsService } from './claims.service';
import { CommissionService } from './commission.service';
import { BonusService } from './bonus.service';
import {
  BonusDto,
  CategoryDto,
  ClaimDto,
  ClaimReportDto,
  CommissionDto,
  CommissionQueryDto,
  PayClaimDto,
} from './dto/claim.dto';

// Stops an oversized body before it is buffered; the tenant's own, lower limit is checked on upload.
const TRANSPORT_LIMIT_BYTES = 10 * 1024 * 1024;
const OWN = 'Only the signed-in person, found by their linked employee record';

@TenantModuleController('payroll')
export class ClaimsController {
  constructor(
    private readonly claims: ClaimsService,
    private readonly bonus: BonusService,
    private readonly commission: CommissionService,
    private readonly policy: ClaimPolicyService,
  ) {}

  @Get('commission')
  @Permissions('payroll:adjustments:read')
  commissionPreview(
    @CurrentTenant() t: TenantContext,
    @Query() q: CommissionQueryDto,
  ) {
    return this.commission.preview(t, q.upTo);
  }

  @Post('commission')
  @Permissions('payroll:adjustments:approve')
  payCommission(@CurrentTenant() t: TenantContext, @Body() dto: CommissionDto) {
    return this.commission.create(t, dto);
  }

  @Get('bonus')
  @Permissions('payroll:adjustments:read')
  bonusPreview(
    @CurrentTenant() t: TenantContext,
    @Query('year', ParseIntPipe) year: number,
  ) {
    return this.bonus.preview(t, year);
  }

  @Get('bonus/register')
  @Permissions('payroll:adjustments:read')
  bonusRegister(
    @CurrentTenant() t: TenantContext,
    @Query('year', ParseIntPipe) year: number,
  ) {
    return this.bonus.register(t, year);
  }

  @Post('bonus')
  @Permissions('payroll:adjustments:approve')
  payBonus(@CurrentTenant() t: TenantContext, @Body() dto: BonusDto) {
    return this.bonus.create(t, dto);
  }

  @Get('me/claims')
  @SharedAccess(OWN)
  mine(@CurrentTenant() t: TenantContext) {
    return this.claims.mine(t);
  }

  @Post('me/claims')
  @SharedAccess(OWN)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: TRANSPORT_LIMIT_BYTES, files: 1 },
    }),
  )
  create(
    @CurrentTenant() t: TenantContext,
    @Body() dto: ClaimDto,
    @UploadedFile() file?: UploadedDocument,
  ) {
    return this.claims.create(t, dto, file);
  }

  @Post('me/claims/:id/withdraw')
  @HttpCode(200)
  @SharedAccess(OWN)
  withdraw(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.claims.withdraw(t, id);
  }

  @Get('claims')
  @Permissions('payroll:adjustments:read')
  list(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.claims.list(t, q);
  }

  @Get('claim-report')
  @Permissions('payroll:adjustments:read')
  claimReport(@CurrentTenant() t: TenantContext, @Query() q: ClaimReportDto) {
    return this.policy.report(t, q);
  }

  @Get('claims/:id/receipt')
  @SharedAccess('The claimant, whoever decides it, and payroll administrators')
  async receipt(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const file = await this.claims.receipt(t, id);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.fileName}"`,
    );
    res.send(file.buffer);
  }

  @Post('claims/:id/pay')
  @HttpCode(200)
  @Permissions('payroll:adjustments:approve')
  pay(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PayClaimDto,
  ) {
    return this.claims.pay(t, id, dto);
  }

  @Get('claim-categories')
  @Permissions('payroll:adjustments:read')
  categories(@CurrentTenant() t: TenantContext) {
    return this.policy.categories(t);
  }

  @Post('claim-categories')
  @Permissions('payroll:adjustments:create')
  addCategory(@CurrentTenant() t: TenantContext, @Body() dto: CategoryDto) {
    return this.policy.saveCategory(t, dto);
  }

  @Patch('claim-categories/:id')
  @Permissions('payroll:adjustments:update')
  updateCategory(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CategoryDto,
  ) {
    return this.policy.saveCategory(t, dto, id);
  }
}
