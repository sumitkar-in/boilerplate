import {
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
import {
  ApiConsumes,
  ApiCreatedResponse,
  ApiOkResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { safeFileName } from '../../core/pdf';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  AccountingAttachmentsService,
  type UploadedDocument,
} from './attachments.service';
import { AttachmentSubjectDto } from './dto/attachment.dto';

@TenantModuleController('accounting', 'accounting/attachments')
export class AccountingAttachmentsController {
  constructor(private readonly attachments: AccountingAttachmentsService) {}

  @Get()
  @Permissions('accounting:attachments:read')
  @ApiOkResponse({ description: 'The documents of a voucher or draft.' })
  list(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: AttachmentSubjectDto,
  ) {
    return this.attachments.list(tenant, query.subjectType, query.subjectId);
  }

  @Post()
  @Permissions('accounting:attachments:create')
  @ApiConsumes('multipart/form-data')
  @ApiCreatedResponse({ description: 'Attaches a PDF, PNG or JPEG.' })
  @UseInterceptors(FileInterceptor('file'))
  upload(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: AttachmentSubjectDto,
    @UploadedFile() file: UploadedDocument | undefined,
  ) {
    return this.attachments.upload(
      tenant,
      query.subjectType,
      query.subjectId,
      file,
    );
  }

  @Get(':id/download')
  @Permissions('accounting:attachments:read')
  @ApiOkResponse({ description: 'The file, always as a download.' })
  async download(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const file = await this.attachments.download(tenant, id);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${safeFileName(file.fileName, 'attachment')}"`,
    );
    res.send(file.buffer);
  }

  @Delete(':id')
  @Permissions('accounting:attachments:delete')
  @ApiOkResponse({ description: 'Removes a document from an editable draft.' })
  remove(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.attachments.remove(tenant, id);
  }
}
