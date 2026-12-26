import { AssetEventsService } from './asset-events.service';
import {
  ImpairmentDto,
  MaintenanceDto,
  TransferAssetDto,
} from './dto/asset-events.dto';
import { registerCsv } from './prints/register.csv';
import {
  Body,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Headers,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { AssetAttachmentKind } from '@boilerplate/contracts';
import type { Response } from 'express';
import { PdfService, safeFileName, sendPdf } from '../../core/pdf';
import { assetRegisterPdf, depreciationRunPdf } from './prints/assets.print';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AccountingSettingsService } from '../accounting';
import { AssetsReportsService } from './assets-reports.service';
import { AssetsSettingsService } from './assets-settings.service';
import { AssetsService } from './assets.service';
import {
  AttachmentsService,
  type UploadedFileLike,
} from './attachments.service';
import { DepreciationService } from './depreciation.service';
import { DisposalsService } from './disposals.service';
import {
  CapitaliseDto,
  DisposeDto,
  RunDepreciationDto,
  UpdateAssetsSettingsDto,
} from './dto/assets-actions.dto';
import { CreateAssetDto } from './dto/create-asset.dto';
import { UpdateAssetDto } from './dto/update-asset.dto';

@TenantModuleController('assets', 'assets')
export class AssetsController {
  constructor(
    private readonly assets: AssetsService,
    private readonly depreciation: DepreciationService,
    private readonly disposals: DisposalsService,
    private readonly events: AssetEventsService,
    private readonly reports: AssetsReportsService,
    private readonly settings: AssetsSettingsService,
    private readonly attachments: AttachmentsService,
    private readonly pdf: PdfService,
    private readonly accountingSettings: AccountingSettingsService,
  ) {}

  @Get('settings')
  @Permissions('assets:settings:read')
  getSettings(@CurrentTenant() tenant: TenantContext) {
    return this.settings.get(tenant);
  }

  @Put('settings')
  @Permissions('assets:settings:update')
  putSettings(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: UpdateAssetsSettingsDto,
  ) {
    return this.settings.update(tenant, dto);
  }

  @Get('reports/summary')
  @Permissions('assets:reports:read')
  summary(@CurrentTenant() tenant: TenantContext) {
    return this.reports.summary(tenant);
  }

  @Get('pdf')
  @Permissions('assets:assets:read')
  async registerPdf(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListQueryDto,
    @Headers('accept-language') lang: string | undefined,
    @Res() res: Response,
  ) {
    const page = await this.assets.findAll(tenant, {
      ...query,
      limit: this.pdf.maxRows,
      offset: 0,
    });
    const { baseCurrency } = await this.accountingSettings.get(tenant);
    const doc = assetRegisterPdf(
      { currency: baseCurrency ?? '', rows: page.rows, total: page.total },
      this.pdf.localeFor(lang),
    );
    sendPdf(
      res,
      await this.pdf.render(tenant, doc),
      safeFileName(doc.fileName, 'assets'),
    );
  }

  @Get('depreciation/runs/:id/pdf')
  @Permissions('assets:depreciation:read')
  async runPdf(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('accept-language') lang: string | undefined,
    @Res() res: Response,
  ) {
    const doc = depreciationRunPdf(
      await this.depreciation.printRun(tenant, id),
      this.pdf.localeFor(lang),
    );
    sendPdf(
      res,
      await this.pdf.render(tenant, doc),
      safeFileName(doc.fileName, 'depreciation'),
    );
  }

  @Get('depreciation/runs')
  @Permissions('assets:depreciation:read')
  runs(@CurrentTenant() tenant: TenantContext) {
    return this.depreciation.runs(tenant);
  }

  @Get('depreciation/runs/:id/lines')
  @Permissions('assets:depreciation:read')
  lines(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.depreciation.lines(tenant, id);
  }

  @Post('depreciation/preview')
  @HttpCode(200)
  @Permissions('assets:depreciation:run')
  preview(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: RunDepreciationDto,
  ) {
    return this.depreciation.preview(tenant, dto);
  }

  @Post('depreciation/runs/:id/reverse')
  @HttpCode(200)
  @Permissions('assets:depreciation:run')
  reverse(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.depreciation.reverse(tenant, id);
  }

  @Post('depreciation/run')
  @Permissions('assets:depreciation:run')
  run(@CurrentTenant() tenant: TenantContext, @Body() dto: RunDepreciationDto) {
    return this.depreciation.run(tenant, dto);
  }

  @Get('export')
  @Permissions('assets:assets:read')
  async registerCsv(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListQueryDto,
    @Res() res: Response,
  ) {
    const page = await this.assets.findAll(tenant, {
      ...query,
      limit: this.pdf.maxRows,
      offset: 0,
    });
    res
      .type('text/csv')
      .attachment('asset-register.csv')
      .send(registerCsv(page.rows));
  }

  @Get(':id/events')
  @Permissions('assets:assets:read')
  assetEvents(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.events.list(tenant, id);
  }

  @Post(':id/transfer')
  @Permissions('assets:assets:update')
  transfer(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransferAssetDto,
  ) {
    return this.events.transfer(tenant, id, dto);
  }

  @Post(':id/maintenance')
  @Permissions('assets:assets:update')
  maintenance(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MaintenanceDto,
  ) {
    return this.events.maintenance(tenant, id, dto);
  }

  @Post(':id/impairment')
  @Permissions('assets:depreciation:run')
  impair(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ImpairmentDto,
  ) {
    return this.events.impair(tenant, id, dto);
  }

  @Get('depreciation/requests')
  @Permissions('assets:depreciation:read')
  runRequests(@CurrentTenant() tenant: TenantContext) {
    return this.depreciation.requests(tenant);
  }

  @Post('depreciation/requests')
  @Permissions('assets:depreciation:run')
  requestRun(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: RunDepreciationDto,
  ) {
    return this.depreciation.request(tenant, dto);
  }

  @Post('depreciation/requests/:id/post')
  @Permissions('assets:depreciation:run')
  postRun(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.depreciation.post(tenant, id);
  }

  @Get(':id/depreciation')
  @Permissions('assets:depreciation:read')
  schedule(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.depreciation.schedule(tenant, id);
  }

  @Get()
  @Permissions('assets:assets:read')
  findAll(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListQueryDto,
  ) {
    return this.assets.findAll(tenant, query);
  }

  @Post()
  @Permissions('assets:assets:create')
  create(@CurrentTenant() tenant: TenantContext, @Body() dto: CreateAssetDto) {
    return this.assets.create(tenant, dto);
  }

  @Get(':id')
  @Permissions('assets:assets:read')
  findOne(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.assets.findOne(tenant, id);
  }

  @Patch(':id')
  @Permissions('assets:assets:update')
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAssetDto,
  ) {
    return this.assets.update(tenant, id, dto);
  }

  @Delete(':id')
  @Permissions('assets:assets:delete')
  remove(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.assets.remove(tenant, id);
  }

  @Post(':id/capitalise')
  @Permissions('assets:assets:update')
  capitalise(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CapitaliseDto,
  ) {
    return this.assets.capitalise(tenant, id, dto);
  }

  @Post(':id/dispose')
  @Permissions('assets:disposals:dispose')
  dispose(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DisposeDto,
  ) {
    return this.disposals.dispose(tenant, id, dto);
  }

  @Get(':id/custody-history')
  @Permissions('assets:assets:read')
  custodyHistory(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.assets.custodyHistory(tenant, id);
  }

  @Get(':id/attachments')
  @Permissions('assets:assets:read')
  listAttachments(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.attachments.list(tenant, id);
  }

  @Post(':id/attachments')
  @Permissions('assets:assets:update')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  uploadAttachment(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('kind') kind: AssetAttachmentKind = 'document',
    @UploadedFile() file: UploadedFileLike | undefined,
  ) {
    return this.attachments.upload(tenant, id, kind, file);
  }

  @Get(':id/attachments/:attachmentId/download')
  @Permissions('assets:assets:read')
  async downloadAttachment(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
    @Res() res: Response,
  ) {
    const file = await this.attachments.download(tenant, id, attachmentId);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${safeFileName(file.fileName, 'attachment')}"`,
    );
    res.send(file.buffer);
  }

  @Delete(':id/attachments/:attachmentId')
  @Permissions('assets:assets:update')
  deleteAttachment(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
  ) {
    return this.attachments.remove(tenant, id, attachmentId);
  }
}
