import {
  Body,
  DefaultValuePipe,
  Delete,
  Get,
  Headers,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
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
import { PerquisiteDto } from './dto/perquisite.dto';
import { CompanyQueryDto } from './dto/company.dto';
import { PerquisitesService } from './perquisites.service';
import { statementPdf } from './prints/statement.print';
import { StatementService } from './statement.service';

/** Benefits in kind, and the year's salary and tax statement. */
@TenantModuleController('payroll')
export class StatementsController {
  constructor(
    private readonly perquisites: PerquisitesService,
    private readonly statements: StatementService,
    private readonly links: UserLinksService,
    private readonly pdf: PdfService,
  ) {}

  @Get('perquisites')
  @Permissions('payroll:adjustments:read')
  list(@CurrentTenant() t: TenantContext) {
    return this.perquisites.list(t);
  }

  @Post('perquisites')
  @Permissions('payroll:adjustments:create')
  add(@CurrentTenant() t: TenantContext, @Body() dto: PerquisiteDto) {
    return this.perquisites.add(t, dto);
  }

  @Delete('perquisites/:id')
  @Permissions('payroll:adjustments:delete')
  remove(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.perquisites.remove(t, id);
  }

  @Get('me/statement/companies')
  @SharedAccess(
    'Only the signed-in person, found by their linked employee record',
  )
  async myCompanies(@CurrentTenant() t: TenantContext) {
    const me = await this.links.self(t);
    return this.statements.companiesOf(t, me.id);
  }

  @Get('me/statement')
  @SharedAccess(
    'Only the signed-in person, found by their linked employee record',
  )
  async mine(
    @CurrentTenant() t: TenantContext,
    @Query('year', new DefaultValuePipe(0), ParseIntPipe) year: number,
    @Query() q: CompanyQueryDto,
    @Headers('accept-language') lang: string | undefined,
    @Res() res: Response,
  ) {
    const me = await this.links.self(t);
    await this.send(t, me.id, year, q.company, lang, res);
  }

  @Get('employees/:id/statement')
  @Permissions('payroll:returns:read')
  async of(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('year', new DefaultValuePipe(0), ParseIntPipe) year: number,
    @Query() q: CompanyQueryDto,
    @Headers('accept-language') lang: string | undefined,
    @Res() res: Response,
  ) {
    await this.send(t, id, year, q.company, lang, res);
  }

  private async send(
    t: TenantContext,
    employeeId: string,
    year: number,
    company: string | undefined,
    lang: string | undefined,
    res: Response,
  ) {
    const data = await this.statements.of(
      t,
      employeeId,
      year || undefined,
      company,
    );
    const doc = statementPdf(data, this.pdf.localeFor(lang));
    doc.entityId = data.entityId;
    sendPdf(
      res,
      await this.pdf.render(t, doc),
      safeFileName(doc.fileName, 'statement'),
    );
  }
}
