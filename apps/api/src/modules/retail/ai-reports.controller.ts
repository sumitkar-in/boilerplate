import {
  Body,
  Get,
  HttpCode,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { aiLimits } from '../../core/config/ai.config';
import { BillScanService } from './bill-scan.service';
import { Throttle } from '@nestjs/throttler';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { currency, exponentOf } from '../../core/money';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AiReportsService } from './ai-reports.service';
import { AskReportDto, SummaryQueryDto } from './dto/ai.dto';

/** A model is slow and shared: each user may ask only so often. */
const ASKS = { default: { limit: 10, ttl: 60_000 } };

@TenantModuleController('retail', 'retail/ai')
export class AiReportsController {
  constructor(
    private readonly reports: AiReportsService,
    private readonly scans: BillScanService,
  ) {}

  @Post('scan-bill')
  @HttpCode(200)
  @Throttle(ASKS)
  @Permissions('retail:purchases:create')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: aiLimits().scanBytes } }),
  )
  scanBill(
    @CurrentTenant() t: TenantContext,
    @UploadedFile() file?: { buffer: Buffer },
  ) {
    return this.scans.scan(t, file?.buffer);
  }

  @Get('summary')
  @Permissions('retail:reports:read')
  summary(@CurrentTenant() t: TenantContext, @Query() q: SummaryQueryDto) {
    return this.reports.summary(t, q.date);
  }

  @Post('summary/words')
  @HttpCode(200)
  @Throttle(ASKS)
  @Permissions('retail:reports:read')
  words(@CurrentTenant() t: TenantContext, @Body() dto: SummaryQueryDto) {
    return this.reports.words(t, dto.date, (c) => exponentOf(currency(c)));
  }

  @Post('ask')
  @HttpCode(200)
  @Throttle(ASKS)
  @Permissions('retail:reports:read')
  ask(@CurrentTenant() t: TenantContext, @Body() dto: AskReportDto) {
    return this.reports.ask(t, dto);
  }
}
