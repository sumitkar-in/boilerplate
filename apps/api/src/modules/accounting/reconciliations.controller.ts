import { statementCsv } from './domain/statement-sheet';
import { XlsxError } from './domain/xlsx';
import { BankSuggestionsService } from './bank-suggestions.service';
import {
  LineVoucherDto,
  SuggestionsQueryDto,
} from './dto/bank-reconciliation.dto';
import {
  Body,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  BadRequestException,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AccountingCsvService } from './accounting-csv.service';
import { BankMatchingService } from './bank-matching.service';
import { BankReconciliationReportService } from './bank-reconciliation-report.service';
import { BankStatementsService } from './bank-statements.service';
import {
  CandidatesQueryDto,
  ImportStatementDto,
  MatchDto,
  ReconciliationReportQueryDto,
  StatementLinesQueryDto,
  StatementsQueryDto,
  UnmatchDto,
} from './dto/bank-reconciliation.dto';

/** Bank statements, matching and the reconciliation report (ADR 0096). */
@TenantModuleController('accounting', 'accounting/reconciliations')
export class ReconciliationsController {
  constructor(
    private readonly statements: BankStatementsService,
    private readonly matching: BankMatchingService,
    private readonly reports: BankReconciliationReportService,
    private readonly csv: AccountingCsvService,
    private readonly suggestions: BankSuggestionsService,
  ) {}

  @Post('statements/import')
  @Permissions('accounting:reconciliations:create')
  @ApiCreatedResponse({
    description:
      'Queues a statement CSV import; poll accounting/csv/jobs/:jobId.',
  })
  async import(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: ImportStatementDto,
  ) {
    await this.statements.assertMayImport(tenant, dto.bankAccountId);
    const { xlsx, ...rest } = dto;
    if (xlsx)
      rest.csv = await statementCsv(xlsx).catch((e: unknown) => {
        if (e instanceof XlsxError) throw new BadRequestException(e.message);
        throw e;
      });
    return this.csv.enqueueStatement(tenant, rest);
  }

  @Get('statements')
  @Permissions('accounting:reconciliations:read')
  @ApiOkResponse({ description: 'Imported statements of an account.' })
  list(@CurrentTenant() tenant: TenantContext, @Query() q: StatementsQueryDto) {
    return this.statements.list(tenant, q);
  }

  @Delete('statements/:id')
  @Permissions('accounting:reconciliations:delete')
  @ApiOkResponse({
    description: 'Deletes the latest, never matched statement.',
  })
  remove(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.statements.remove(tenant, id);
  }

  @Get('lines')
  @Permissions('accounting:reconciliations:read')
  @ApiOkResponse({ description: 'Statement lines with their matches.' })
  lines(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: StatementLinesQueryDto,
  ) {
    return this.matching.lines(tenant, q);
  }

  @Get('duplicates')
  @Permissions('accounting:reconciliations:read')
  @ApiOkResponse({ description: 'Statement lines that look entered twice.' })
  duplicates(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: SuggestionsQueryDto,
  ) {
    return this.suggestions.duplicates(tenant, q.bankAccountId);
  }

  @Get('suggestions')
  @Permissions('accounting:reconciliations:read')
  @ApiOkResponse({ description: 'Likely matches; none is applied.' })
  suggest(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: SuggestionsQueryDto,
  ) {
    return this.suggestions.suggestions(tenant, q.bankAccountId);
  }

  @Post('lines/:id/voucher')
  @Permissions(
    'accounting:reconciliations:update',
    'accounting:vouchers:create',
  )
  @ApiCreatedResponse({ description: 'Books a statement line and matches it.' })
  book(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LineVoucherDto,
  ) {
    return this.suggestions.book(tenant, id, dto);
  }

  @Get('candidates')
  @Permissions('accounting:reconciliations:read')
  @ApiOkResponse({ description: 'Unmatched entries for a statement line.' })
  candidates(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: CandidatesQueryDto,
  ) {
    return this.matching.candidates(tenant, q);
  }

  @Post('lines/:id/match')
  @Permissions('accounting:reconciliations:update')
  @ApiCreatedResponse({
    description: 'Matches a statement line to voucher lines of the same total.',
  })
  match(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MatchDto,
  ) {
    return this.matching.match(tenant, id, dto);
  }

  @Post('lines/:id/unmatch')
  @Permissions('accounting:reconciliations:update')
  @ApiCreatedResponse({ description: 'Undoes the match of a statement line.' })
  unmatch(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UnmatchDto,
  ) {
    return this.matching.unmatch(tenant, id, dto);
  }

  @Get('report')
  @Permissions('accounting:reconciliations:read')
  @ApiOkResponse({
    description: 'Statement balance against book balance at a date.',
  })
  report(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: ReconciliationReportQueryDto,
  ) {
    return this.reports.report(tenant, q);
  }
}
