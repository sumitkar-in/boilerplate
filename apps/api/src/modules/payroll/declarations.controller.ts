import {
  Body,
  Delete,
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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { SharedAccess } from '../../core/common/decorators/shared-access.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { PdfService, safeFileName, sendPdf } from '../../core/pdf';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { UserLinksService, type UploadedDocument } from '../people';
import { ProofsService } from './proofs.service';
import { DeclarationsService } from './declarations.service';
import {
  ProofDto,
  SaveDeclarationDto,
  VerifyDeclarationDto,
} from './dto/declaration.dto';
import { payslipPdf } from './prints/payroll.print';
import { RunsService } from './runs.service';

// Stops an oversized body before it is buffered; the tenant's own, lower limit is checked on upload.
const TRANSPORT_LIMIT_BYTES = 10 * 1024 * 1024;

const sendFile = (
  res: Response,
  file: { buffer: Buffer; fileName: string; mimeType: string },
) => {
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${file.fileName}"`,
  );
  res.send(file.buffer);
};

const OWN = 'Only the signed-in person, found by their linked employee record';

/** What an employee does about their own pay and tax, and the verifying of what they declare. */
@TenantModuleController('payroll')
export class DeclarationsController {
  constructor(
    private readonly declarations: DeclarationsService,
    private readonly runs: RunsService,
    private readonly links: UserLinksService,
    private readonly pdf: PdfService,
    private readonly proofs: ProofsService,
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

  @Post('me/declaration/proofs')
  @SharedAccess(OWN)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: TRANSPORT_LIMIT_BYTES, files: 1 },
    }),
  )
  addProof(
    @CurrentTenant() t: TenantContext,
    @Body() dto: ProofDto,
    @UploadedFile() file?: UploadedDocument,
  ) {
    return this.proofs.add(t, dto.year, dto.claim, file);
  }

  @Delete('me/declaration/proofs/:id')
  @SharedAccess(OWN)
  removeProof(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.proofs.remove(t, id);
  }

  @Get('me/declaration/proofs/:id')
  @SharedAccess(OWN)
  async myProof(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    sendFile(res, await this.proofs.download(t, id, true));
  }

  @Get('declarations/proofs/:id')
  @Permissions('payroll:declarations:update')
  async proof(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    sendFile(res, await this.proofs.download(t, id));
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
    doc.entityId = slip.entityId;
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
