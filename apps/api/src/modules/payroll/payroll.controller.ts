import { ComplianceService } from './compliance.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import {
  Body,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
  HttpCode,
  DefaultValuePipe,
  ParseIntPipe,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import { PdfService, safeFileName, sendPdf } from '../../core/pdf';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AdjustmentsService } from './adjustments.service';
import { ComponentsService } from './components.service';
import {
  AssignDto,
  CreateAdjustmentDto,
  EcrDto,
  CreateComponentDto,
  CreateStructureDto,
  PrepareRunDto,
  RuleDto,
  HoldDto,
  RecalculateDto,
  SettlementDto,
  StructureDefaultDto,
  SuggestQueryDto,
  SettleEncashmentDto,
  RunActionDto,
  UpdateComponentDto,
  UpdatePayrollSettingsDto,
} from './dto/payroll.dto';
import { PayrollCsvService } from './payroll-csv.service';
import { PayrollSettingsService } from './payroll-settings.service';
import { payslipPdf } from './prints/payroll.print';
import { PayrollRulesService } from './rules.service';
import { RunsService } from './runs.service';
import { StructuresService } from './structures.service';

import { HoldsService } from './holds.service';
import { PaymentsService } from './payments.service';
import { RecalculationService } from './recalculation.service';

@TenantModuleController('payroll', 'payroll')
export class PayrollController {
  constructor(
    private readonly clock: TenantClock,
    private readonly compliance: ComplianceService,
    private readonly settings: PayrollSettingsService,
    private readonly rules: PayrollRulesService,
    private readonly components: ComponentsService,
    private readonly structures: StructuresService,
    private readonly adjustments: AdjustmentsService,
    private readonly runs: RunsService,
    private readonly recalculation: RecalculationService,
    private readonly holds: HoldsService,
    private readonly payments: PaymentsService,
    private readonly csv: PayrollCsvService,
    private readonly pdf: PdfService,
  ) {}

  @Get('settings')
  @Permissions('payroll:settings:read')
  getSettings(@CurrentTenant() t: TenantContext) {
    return this.settings.get(t);
  }

  @Put('settings')
  @Permissions('payroll:settings:update')
  putSettings(
    @CurrentTenant() t: TenantContext,
    @Body() dto: UpdatePayrollSettingsDto,
  ) {
    return this.settings.update(t, dto);
  }

  @Get('rules')
  @Permissions('payroll:rules:read')
  listRules(@CurrentTenant() t: TenantContext) {
    return this.rules.list(t);
  }

  @Post('rules/install')
  @Permissions('payroll:rules:create')
  installRules(@CurrentTenant() t: TenantContext) {
    return this.rules.install(t);
  }

  @Post('rules')
  @Permissions('payroll:rules:create')
  addRule(@CurrentTenant() t: TenantContext, @Body() dto: RuleDto) {
    return this.rules.add(t, dto);
  }

  @Get('components')
  @Permissions('payroll:components:read')
  listComponents(@CurrentTenant() t: TenantContext) {
    return this.components.list(t);
  }

  @Post('components/install')
  @Permissions('payroll:components:create')
  installComponents(@CurrentTenant() t: TenantContext) {
    return this.components.install(t);
  }

  @Post('components')
  @Permissions('payroll:components:create')
  createComponent(
    @CurrentTenant() t: TenantContext,
    @Body() dto: CreateComponentDto,
  ) {
    return this.components.create(t, dto);
  }

  @Patch('components/:id')
  @Permissions('payroll:components:update')
  updateComponent(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateComponentDto,
  ) {
    return this.components.update(t, id, dto);
  }

  @Get('structures')
  @Permissions('payroll:structures:read')
  listStructures(@CurrentTenant() t: TenantContext) {
    return this.structures.list(t);
  }

  @Post('structures')
  @Permissions('payroll:structures:create')
  createStructure(
    @CurrentTenant() t: TenantContext,
    @Body() dto: CreateStructureDto,
  ) {
    return this.structures.create(t, dto);
  }

  /** A draft full and final settlement; approved and paid like any run. */
  @Post('settlements')
  @Permissions('payroll:runs:run')
  settle(@CurrentTenant() t: TenantContext, @Body() dto: SettlementDto) {
    return this.runs.settle(t, dto.employeeId, dto.exitReason);
  }

  @Post('runs/:id/discard')
  @HttpCode(200)
  @Permissions('payroll:runs:run')
  discard(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.runs.discard(t, id);
  }

  /** A draft correction for the oldest approved month a back-dated change reaches. */
  @Post('recalculate')
  @Permissions('payroll:runs:run')
  recalculate(@CurrentTenant() t: TenantContext, @Body() dto: RecalculateDto) {
    return this.recalculation.next(t, dto.from, dto.employeeIds);
  }

  @Get('structure-defaults')
  @Permissions('payroll:structures:read')
  structureDefaults(@CurrentTenant() t: TenantContext) {
    return this.structures.defaults(t);
  }

  @Post('structure-defaults')
  @Permissions('payroll:structures:create')
  setStructureDefault(
    @CurrentTenant() t: TenantContext,
    @Body() dto: StructureDefaultDto,
  ) {
    return this.structures.setDefault(t, dto);
  }

  @Get('employees/:employeeId/suggested-structure')
  @Permissions('payroll:structures:read')
  suggestedStructure(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Query() q: SuggestQueryDto,
  ) {
    return this.structures.suggested(t, employeeId, q.on);
  }

  @Get('employees/:employeeId/assignments')
  @Permissions('payroll:assignments:read')
  history(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
  ) {
    return this.structures.history(t, employeeId);
  }

  @Post('employees/:employeeId/assignments')
  @Permissions('payroll:assignments:create')
  assign(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body() dto: AssignDto,
  ) {
    return this.structures.assign(t, employeeId, dto);
  }

  @Get('adjustments')
  @Permissions('payroll:adjustments:read')
  listAdjustments(
    @CurrentTenant() t: TenantContext,
    @Query('month') month?: string,
  ) {
    return this.adjustments.list(t, month);
  }

  @Post('adjustments')
  @Permissions('payroll:adjustments:create')
  createAdjustment(
    @CurrentTenant() t: TenantContext,
    @Body() dto: CreateAdjustmentDto,
  ) {
    return this.adjustments.create(t, dto);
  }

  @Post('encashments/:leaveEntryId/settled')
  @HttpCode(200)
  @Permissions('payroll:adjustments:create')
  settleEncashment(
    @CurrentTenant() t: TenantContext,
    @Param('leaveEntryId', ParseUUIDPipe) id: string,
    @Body() dto: SettleEncashmentDto,
  ) {
    return this.adjustments.settleEncashment(t, id, dto.note);
  }

  @Get('runs')
  @Permissions('payroll:runs:read')
  listRuns(@CurrentTenant() t: TenantContext, @Query() query: ListQueryDto) {
    return this.runs.list(t, query);
  }

  @Get('compliance-dues')
  @Permissions('payroll:runs:read')
  async complianceDues(@CurrentTenant() t: TenantContext) {
    const today = await this.clock.today(t);
    return {
      installed: await this.compliance.hasDates(t, today),
      dues: await this.compliance.upcoming(t, today),
    };
  }

  @Get('runs/:id/summary')
  @Permissions('payroll:runs:read')
  runSummary(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.runs.summary(t, id);
  }

  @Get('runs/:id')
  @Permissions('payroll:runs:read')
  async getRun(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const run = await this.runs.get(t, id);
    const holds = await this.holds.of(t, id);
    return {
      ...run,
      paymentBatches: await this.payments.batches(t, id),
      payslips: run.payslips.map((p) => ({
        ...p,
        hold: holds.get(p.id) ?? null,
      })),
    };
  }

  @Post('runs')
  @Permissions('payroll:runs:run')
  prepare(@CurrentTenant() t: TenantContext, @Body() dto: PrepareRunDto) {
    return this.runs.prepare(t, dto);
  }

  @Post('runs/:id/approve')
  @Permissions('payroll:runs:approve')
  approve(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RunActionDto,
  ) {
    return this.runs.approve(t, id, dto);
  }

  @Post('runs/:id/apply-recoveries')
  @Permissions('payroll:runs:approve')
  applyRecoveries(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.runs.applyRecoveries(t, id);
  }

  @Post('runs/:id/lock')
  @Permissions('payroll:runs:lock')
  lock(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.runs.lock(t, id);
  }

  @Get('runs/:id/payslips/:employeeId/pdf')
  @Permissions('payroll:runs:read')
  async payslipPdf(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Headers('accept-language') lang: string | undefined,
    @Res() res: Response,
  ) {
    const { run, slip } = await this.runs.payslip(t, id, employeeId);
    const doc = payslipPdf(
      {
        month: run.month,
        currency: run.currency,
        employeeCode: slip.employeeCode,
        employeeName: slip.employeeName,
        activeDays: slip.activeDays,
        payableDays: slip.payableDays,
        unpaidDays: slip.unpaidDays,
        grossMinor: slip.grossMinor,
        deductionsMinor: slip.deductionsMinor,
        netMinor: slip.netMinor,
        lines: slip.lines,
      },
      this.pdf.localeFor(lang),
    );
    doc.entityId = slip.entityId;
    sendPdf(
      res,
      await this.pdf.render(t, doc),
      safeFileName(doc.fileName, 'payslip'),
    );
  }

  // The payment file is built in the worker: these routes queue it, report on it and serve it.
  @Post('runs/:id/payment-file')
  @Permissions('payroll:runs:export')
  paymentFile(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.csv.enqueue(t, id);
  }

  @Post('runs/:id/payslips/:employeeId/hold')
  @Permissions('payroll:runs:approve')
  hold(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body() dto: HoldDto,
  ) {
    return this.holds.hold(t, id, employeeId, dto.reason);
  }

  @Post('runs/:id/payslips/:employeeId/release')
  @HttpCode(200)
  @Permissions('payroll:runs:approve')
  release(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body() dto: HoldDto,
  ) {
    return this.holds.release(t, id, employeeId, dto.reason);
  }

  @Post('runs/:id/payment-batches/:batchId/file')
  @Permissions('payroll:runs:export')
  rebuildPaymentFile(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('batchId', ParseUUIDPipe) batchId: string,
  ) {
    return this.csv.rebuild(t, id, batchId);
  }

  @Post('runs/:id/register')
  @Permissions('payroll:runs:export')
  register(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.csv.register(t, id);
  }

  @Post('runs/:id/payslips-file')
  @Permissions('payroll:runs:export')
  payslipsFile(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('accept-language') lang: string | undefined,
    @Query('part', new DefaultValuePipe(1), ParseIntPipe) part: number,
  ) {
    return this.csv.payslips(
      t,
      id,
      this.pdf.localeFor(lang),
      Math.max(1, part),
    );
  }

  @Post('ecr')
  @Permissions('payroll:runs:export')
  ecr(@CurrentTenant() t: TenantContext, @Body() dto: EcrDto) {
    return this.csv.ecr(t, dto.month, dto.company);
  }

  @Post('esi-return')
  @Permissions('payroll:runs:export')
  esiReturn(@CurrentTenant() t: TenantContext, @Body() dto: EcrDto) {
    return this.csv.esiReturn(t, dto.month, dto.company);
  }

  @Get('jobs/:jobId')
  @Permissions('payroll:runs:export')
  jobStatus(@CurrentTenant() t: TenantContext, @Param('jobId') jobId: string) {
    return this.csv.status(t, jobId);
  }

  @Get('jobs/:jobId/download')
  @Permissions('payroll:runs:export')
  async download(
    @CurrentTenant() t: TenantContext,
    @Param('jobId') jobId: string,
    @Res() res: Response,
  ) {
    const { buffer, fileName } = await this.csv.download(t, jobId);
    res.setHeader(
      'Content-Type',
      fileName.endsWith('.pdf')
        ? 'application/pdf'
        : fileName.endsWith('.txt')
          ? 'text/plain; charset=utf-8'
          : 'text/csv; charset=utf-8',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(buffer);
  }
}
