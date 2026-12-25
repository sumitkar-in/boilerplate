import {
  Body,
  DefaultValuePipe,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { SharedAccess } from '../../core/common/decorators/shared-access.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { PdfService, safeFileName, sendPdf } from '../../core/pdf';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { UserLinksService } from '../people';
import { DeclarationsService } from './declarations.service';
import {
  SaveDeclarationDto,
  VerifyDeclarationDto,
} from './dto/declaration.dto';
import { payslipPdf } from './prints/payroll.print';
import { RunsService } from './runs.service';

const OWN = 'Only the signed-in person, found by their linked employee record';

/** What an employee does about their own pay and tax, and the verifying of what they declare. */
@TenantModuleController('payroll')
export class DeclarationsController {
  constructor(
    private readonly declarations: DeclarationsService,
    private readonly runs: RunsService,
    private readonly links: UserLinksService,
    private readonly pdf: PdfService,
  ) {}

  @Get('me/declaration')
  @SharedAccess(OWN)
  mine(
    @CurrentTenant() t: TenantContext,
    @Query('taxYear', new DefaultValuePipe(0), ParseIntPipe) year: number,
  ) {
    return this.declarations.mine(t, year || undefined);
  }

  @Put('me/declaration')
  @SharedAccess(OWN)
  save(@CurrentTenant() t: TenantContext, @Body() dto: SaveDeclarationDto) {
    return this.declarations.saveMine(t, dto);
  }

  @Get('me/payslips')
  @SharedAccess(OWN)
  async payslips(@CurrentTenant() t: TenantContext) {
    const me = await this.links.self(t);
    return this.runs.payslipsOf(t, me.id);
  }

  @Get('me/payslips/:runId/pdf')
  @SharedAccess(OWN)
  async payslip(
    @CurrentTenant() t: TenantContext,
    @Param('runId', ParseUUIDPipe) runId: string,
    @Headers('accept-language') lang: string | undefined,
    @Res() res: Response,
  ) {
    const me = await this.links.self(t);
    const { run, slip } = await this.runs.issuedPayslip(t, runId, me.id);
    const doc = payslipPdf(
      { ...slip, month: run.month, currency: run.currency },
      this.pdf.localeFor(lang),
    );
    sendPdf(
      res,
      await this.pdf.render(t, doc),
      safeFileName(doc.fileName, 'payslip'),
    );
  }

  @Get('declarations')
  @Permissions('payroll:declarations:read')
  list(
    @CurrentTenant() t: TenantContext,
    @Query('taxYear', ParseIntPipe) year: number,
  ) {
    return this.declarations.list(t, year);
  }

  @Get('employees/:id/declaration')
  @Permissions('payroll:declarations:read')
  of(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('taxYear', new DefaultValuePipe(0), ParseIntPipe) year: number,
  ) {
    return this.declarations.of(t, id, year || undefined);
  }

  @Post('declarations/:id/reopen')
  @HttpCode(200)
  @Permissions('payroll:declarations:update')
  reopen(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.declarations.reopen(t, id);
  }

  @Post('declarations/:id/verify')
  @HttpCode(200)
  @Permissions('payroll:declarations:update')
  verify(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VerifyDeclarationDto,
  ) {
    return this.declarations.verify(t, id, dto);
  }
}
