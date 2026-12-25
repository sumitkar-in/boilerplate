import { EmployeeScopeInterceptor, PeopleScope } from './branch-scope';
import {
  Body,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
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
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { DocumentsService, type UploadedDocument } from './documents.service';
import {
  ExpiringDocumentsQueryDto,
  UploadDocumentDto,
} from './dto/document.dto';

// Stops an oversized body before it is buffered; the tenant's own, lower limit is checked by the service.
export const TRANSPORT_LIMIT_BYTES = 10 * 1024 * 1024;

@UseInterceptors(EmployeeScopeInterceptor)
@TenantModuleController('people', 'people')
export class DocumentsController {
  constructor(
    private readonly documents: DocumentsService,
    private readonly scope: PeopleScope,
  ) {}

  @Get('documents/expiring')
  @Permissions('people:documents:read')
  expiring(
    @CurrentTenant() t: TenantContext,
    @Query() q: ExpiringDocumentsQueryDto,
  ) {
    return this.scope
      .employeeIds(t)
      .then((only) => this.documents.expiring(t, q.by, only));
  }

  @Get('profiles/:employeeId/documents')
  @Permissions('people:documents:read')
  list(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
  ) {
    return this.documents.list(t, employeeId);
  }

  @Post('profiles/:employeeId/documents')
  @Permissions('people:documents:create')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: TRANSPORT_LIMIT_BYTES, files: 1 },
    }),
  )
  upload(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body() dto: UploadDocumentDto,
    @UploadedFile() file?: UploadedDocument,
  ) {
    return this.documents.upload(t, employeeId, dto, file);
  }

  @Get('profiles/:employeeId/documents/:id')
  // Listing a file and reading its bytes are separate rights (ADR 0117).
  @Permissions('people:document-files:read')
  async download(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const file = await this.documents.download(t, employeeId, id);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.fileName}"`,
    );
    res.send(file.buffer);
  }

  @Delete('profiles/:employeeId/documents/:id')
  @Permissions('people:documents:delete')
  remove(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.documents.removeByHand(t, employeeId, id);
  }
}
