import {
  Body,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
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
import type { TenantContext } from '../../core/tenants/tenant-context';
import { TRANSPORT_LIMIT_BYTES } from './documents.controller';
import { DocumentsService, type UploadedDocument } from './documents.service';
import { UploadDocumentDto } from './dto/document.dto';
import { MyBankDto, MyPhoneDto, ShareDocumentDto } from './dto/my-profile.dto';
import { AddressDto, PersonalDto, RelationDto } from './dto/personal.dto';
import { EmployeeScopeInterceptor } from './branch-scope';
import { MyProfileService } from './my-profile.service';
import { PersonalService } from './personal.service';

const OWN = "Only the employee linked to the caller's own login";

/** Self-service. No route here takes an employee id. */
@TenantModuleController('people', 'people/me')
export class MyProfileController {
  constructor(
    private readonly mine: MyProfileService,
    private readonly personal: PersonalService,
    private readonly files: DocumentsService,
  ) {}

  @Get('profile')
  @SharedAccess(OWN)
  async profile(@CurrentTenant() t: TenantContext) {
    return this.mine.profile(t);
  }

  @Put('phone')
  @SharedAccess(OWN)
  setPhone(@CurrentTenant() t: TenantContext, @Body() dto: MyPhoneDto) {
    return this.mine.changePhone(t, dto.phone);
  }

  @Get('personal')
  @SharedAccess(OWN)
  async getPersonal(@CurrentTenant() t: TenantContext) {
    return this.personal.get(t, await this.mine.id(t));
  }

  @Put('personal')
  @SharedAccess(OWN)
  async setPersonal(
    @CurrentTenant() t: TenantContext,
    @Body() dto: PersonalDto,
  ) {
    return this.personal.setPersonal(t, await this.mine.id(t), dto);
  }

  @Put('address')
  @SharedAccess(OWN)
  async setAddress(@CurrentTenant() t: TenantContext, @Body() dto: AddressDto) {
    return this.personal.setAddress(t, await this.mine.id(t), dto);
  }

  @Post('relations')
  @SharedAccess(OWN)
  async addRelation(
    @CurrentTenant() t: TenantContext,
    @Body() dto: RelationDto,
  ) {
    return this.personal.addRelation(t, await this.mine.id(t), dto);
  }

  @Delete('relations/:id')
  @SharedAccess(OWN)
  async removeRelation(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.personal.removeRelation(t, await this.mine.id(t), id);
  }

  @Get('bank')
  @SharedAccess(OWN)
  async bank(@CurrentTenant() t: TenantContext) {
    return this.mine.bankDetails(t);
  }

  @Put('bank')
  @SharedAccess(OWN)
  async setBank(@CurrentTenant() t: TenantContext, @Body() dto: MyBankDto) {
    return this.mine.changeBank(t, dto);
  }

  @Get('documents')
  @SharedAccess(OWN)
  async documents(@CurrentTenant() t: TenantContext) {
    return this.files.listOwn(t, await this.mine.id(t));
  }

  @Post('documents')
  @SharedAccess(OWN)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: TRANSPORT_LIMIT_BYTES, files: 1 },
    }),
  )
  async upload(
    @CurrentTenant() t: TenantContext,
    @Body() dto: UploadDocumentDto,
    @UploadedFile() file?: UploadedDocument,
  ) {
    return this.files.upload(t, await this.mine.id(t), dto, file);
  }

  @Get('documents/:id')
  @SharedAccess(OWN)
  async download(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const file = await this.files.downloadOwn(t, await this.mine.id(t), id);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.fileName}"`,
    );
    res.send(file.buffer);
  }
}

// Branch-limited HR may only reach their own branches' people.
@UseInterceptors(EmployeeScopeInterceptor)
@TenantModuleController('people', 'people')
export class DocumentSharingController {
  constructor(private readonly files: DocumentsService) {}

  @Patch('profiles/:employeeId/documents/:id/share')
  @Permissions('people:documents:update')
  share(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ShareDocumentDto,
  ) {
    return this.files.share(t, employeeId, id, dto.shared);
  }
}
