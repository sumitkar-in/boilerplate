import { EmployeeScopeInterceptor, PeopleScope } from './branch-scope';
import { peoplePermission } from '@boilerplate/contracts';
import { permits } from '../../core/approvals';
import {
  Body,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UseInterceptors,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  CsvExportDto,
  CsvImportDto,
  ConfirmProfileDto,
  CreateProfileDto,
  CreateRuleDto,
  PayrollStatusDto,
  ProfileQueryDto,
  RejoinDto,
  SetIdentifierDto,
  UpdateHrSettingsDto,
  UpdateProfileDto,
} from './dto/people.dto';
import { BankChangesService } from './bank-changes.service';
import { PeopleCsvService } from './people-csv.service';
import { PeopleSettingsService } from './people-settings.service';
import { IdentifiersService } from './identifiers.service';
import { ProfilesService } from './profiles.service';
import { RulesService } from './rules.service';

const seesSuspensions = (t: TenantContext) =>
  permits(t, peoplePermission('suspensions', 'read'));

@UseInterceptors(EmployeeScopeInterceptor)
@TenantModuleController('people', 'people')
export class PeopleController {
  constructor(
    private readonly profiles: ProfilesService,
    private readonly identifiers: IdentifiersService,
    private readonly rules: RulesService,
    private readonly settings: PeopleSettingsService,
    private readonly csv: PeopleCsvService,
    private readonly bank: BankChangesService,
    private readonly scope: PeopleScope,
  ) {}

  @Get('settings')
  @Permissions('people:settings:read')
  getSettings(@CurrentTenant() t: TenantContext) {
    return this.settings.get(t);
  }

  @Put('settings')
  @Permissions('people:settings:update')
  putSettings(
    @CurrentTenant() t: TenantContext,
    @Body() dto: UpdateHrSettingsDto,
  ) {
    return this.settings.update(t, dto);
  }

  @Get('rules')
  @Permissions('people:rules:read')
  listRules(@CurrentTenant() t: TenantContext) {
    return this.rules.list(t);
  }

  @Post('rules')
  @Permissions('people:rules:create')
  createRule(@CurrentTenant() t: TenantContext, @Body() dto: CreateRuleDto) {
    return this.rules.create(t, dto);
  }

  // CSV runs in the worker process: these routes enqueue jobs and report status. Declared before ':employeeId'.
  @Post('profiles/export')
  @Permissions('people:profiles:read')
  exportCsv(@CurrentTenant() t: TenantContext, @Body() dto: CsvExportDto) {
    return this.scope
      .branches(t)
      .then((b) => this.csv.enqueueExport(t, dto, seesSuspensions(t), b));
  }

  @Post('profiles/import')
  @Permissions('people:profiles:create')
  importCsv(@CurrentTenant() t: TenantContext, @Body() dto: CsvImportDto) {
    return this.scope.branches(t).then((b) => {
      if (b)
        throw new ForbiddenException(
          'Your account is limited to some branches',
        );
      return this.csv.enqueueImport(t, dto.csv);
    });
  }

  @Get('jobs/:jobId')
  @Permissions('people:profiles:read')
  jobStatus(@CurrentTenant() t: TenantContext, @Param('jobId') jobId: string) {
    return this.scope.branches(t).then((b) => this.csv.status(t, jobId, !!b));
  }

  @Get('jobs/:jobId/download')
  @Permissions('people:profiles:read')
  async download(
    @CurrentTenant() t: TenantContext,
    @Param('jobId') jobId: string,
    @Res() res: Response,
  ) {
    const { buffer, fileName } = await this.csv.download(
      t,
      jobId,
      !!(await this.scope.branches(t)),
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(buffer);
  }

  @Get('profiles')
  @Permissions('people:profiles:read')
  listProfiles(@CurrentTenant() t: TenantContext, @Query() q: ProfileQueryDto) {
    return this.scope
      .branches(t)
      .then((b) => this.profiles.findAll(t, q, seesSuspensions(t), b));
  }

  @Post('profiles')
  @Permissions('people:profiles:create')
  createProfile(
    @CurrentTenant() t: TenantContext,
    @Body() dto: CreateProfileDto,
  ) {
    return this.profiles.create(t, dto);
  }

  @Get('profiles/:employeeId')
  @Permissions('people:profiles:read')
  profile(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
  ) {
    return this.profiles.findOne(t, id, seesSuspensions(t));
  }

  @Patch('profiles/:employeeId')
  @Permissions('people:profiles:update')
  updateProfile(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.profiles.update(t, id, dto);
  }

  @Post('profiles/:employeeId/confirm')
  @Permissions('people:profiles:update')
  confirm(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
    @Body() dto: ConfirmProfileDto,
  ) {
    return this.profiles.confirm(t, id, dto.confirmationDate);
  }

  @Get('profiles/:employeeId/stints')
  @Permissions('people:history:read')
  stints(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
  ) {
    return this.profiles.stints(t, id);
  }

  @Post('profiles/:employeeId/rejoin')
  @Permissions('people:profiles:update')
  rejoin(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
    @Body() dto: RejoinDto,
  ) {
    return this.profiles.rejoin(t, id, dto);
  }

  @Post('identifiers/seal')
  @Permissions('people:identifiers:update')
  sealIdentifiers(@CurrentTenant() t: TenantContext) {
    return this.identifiers.sealExisting(t);
  }

  @Get('profiles/:employeeId/identifiers')
  @Permissions('people:identifiers:read')
  identifiersOf(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
  ) {
    return this.identifiers.list(t, id);
  }

  @Put('profiles/:employeeId/identifiers')
  @Permissions('people:identifiers:update')
  setIdentifier(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
    @Body() dto: SetIdentifierDto,
  ) {
    return this.identifiers.set(t, id, dto);
  }

  @Get('profiles/:employeeId/bank-change')
  @Permissions('people:identifiers:read')
  async bankChange(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
  ) {
    return { change: await this.bank.pending(t, id) };
  }

  @Get('profiles/:employeeId/history')
  @Permissions('people:history:read')
  history(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
  ) {
    return this.identifiers.history(t, id);
  }

  @Get('profiles/:employeeId/payroll-status')
  @Permissions('people:payroll-status:read')
  payrollHistory(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
  ) {
    return this.identifiers.payrollHistory(t, id);
  }

  @Post('profiles/:employeeId/payroll-status')
  @Permissions('people:payroll-status:create')
  setPayrollStatus(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
    @Body() dto: PayrollStatusDto,
  ) {
    return this.identifiers.setPayrollStatus(t, id, dto);
  }
}
