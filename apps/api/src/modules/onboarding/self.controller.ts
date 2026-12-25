import {
  Body,
  Get,
  Ip,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { SharedAccess } from '../../core/common/decorators/shared-access.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { sendPdf } from '../../core/pdf';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  AddressDto,
  DocumentsService,
  PersonalDto,
  PersonalService,
  RelationDto,
  SetIdentifierDto,
  TRANSPORT_LIMIT_BYTES,
  UploadDocumentDto,
  type UploadedDocument,
} from '../people';
import { AcceptDto } from './dto/onboarding.dto';
import { NeedsPeopleGuard } from './needs-people.guard';
import { LettersService } from './letters.service';
import { PoliciesService } from './policies.service';
import { ReviewsService } from './reviews.service';
import { SelfService } from './self.service';

const OWN = "Only the employee linked to the caller's own login";

/** The new hire's and the assignee's side. No route here takes an employee id. */
@TenantModuleController('onboarding', 'onboarding/me')
@UseGuards(NeedsPeopleGuard)
export class OnboardingSelfController {
  constructor(
    private readonly self: SelfService,
    private readonly personal: PersonalService,
    private readonly files: DocumentsService,
    private readonly reviews: ReviewsService,
    private readonly letters: LettersService,
    private readonly policies: PoliciesService,
  ) {}

  @Get('tasks')
  @SharedAccess(
    "Only tasks assigned to the caller or to the caller's own joining",
  )
  tasks(@CurrentTenant() t: TenantContext) {
    return this.self.tasks(t);
  }

  @Post('tasks/:id/done')
  @SharedAccess(
    "Only a task assigned to the caller or to the caller's own joining",
  )
  done(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.self.completeTask(t, id);
  }

  @Get('personal')
  @SharedAccess(OWN)
  async getPersonal(@CurrentTenant() t: TenantContext) {
    return this.personal.get(t, await this.self.me(t));
  }

  @Put('personal')
  @SharedAccess(OWN)
  async setPersonal(
    @CurrentTenant() t: TenantContext,
    @Body() dto: PersonalDto,
  ) {
    return this.personal.setPersonal(t, await this.self.me(t), dto);
  }

  @Put('address')
  @SharedAccess(OWN)
  async setAddress(@CurrentTenant() t: TenantContext, @Body() dto: AddressDto) {
    return this.personal.setAddress(t, await this.self.me(t), dto);
  }

  @Post('relations')
  @SharedAccess(OWN)
  async addRelation(
    @CurrentTenant() t: TenantContext,
    @Body() dto: RelationDto,
  ) {
    return this.personal.addRelation(t, await this.self.me(t), dto);
  }

  @Get('documents')
  @SharedAccess(OWN)
  async documents(@CurrentTenant() t: TenantContext) {
    const employeeId = await this.self.me(t);
    return {
      rows: await this.reviews.documentsOf(t, employeeId, t.userId),
    };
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
    return this.files.upload(t, await this.self.me(t), dto, file);
  }

  @Get('identifier-requests')
  @SharedAccess(OWN)
  async identifierRequests(
    @CurrentTenant() t: TenantContext,
    @Query() q: ListQueryDto,
  ) {
    return this.reviews.requests(t, q, await this.self.me(t));
  }

  @Post('identifier-requests')
  @SharedAccess(OWN)
  async requestIdentifier(
    @CurrentTenant() t: TenantContext,
    @Body() dto: SetIdentifierDto,
  ) {
    return this.reviews.request(t, await this.self.me(t), dto);
  }

  @Get('letters')
  @SharedAccess(OWN)
  async myLetters(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.letters.list(t, q, await this.self.me(t));
  }

  @Post('letters/:id/accept')
  @SharedAccess(OWN)
  async accept(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AcceptDto,
    @Ip() ip: string,
  ) {
    return this.letters.accept(t, id, await this.self.me(t), dto.name, ip);
  }

  @Get('letters/:id/pdf')
  @SharedAccess(OWN)
  async letterPdf(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
    @Query('lang') lang?: string,
  ) {
    const employeeId = await this.self.me(t);
    const pdf = await this.letters.print(t, id, lang, employeeId);
    sendPdf(res, pdf, 'letter.pdf');
  }

  @Get('policies')
  @SharedAccess(OWN)
  async myPolicies(@CurrentTenant() t: TenantContext) {
    return {
      rows: await this.policies.forEmployee(t, await this.self.me(t)),
    };
  }

  @Post('policies/:id/acknowledge')
  @SharedAccess(OWN)
  async acknowledge(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AcceptDto,
    @Ip() ip: string,
  ) {
    return this.policies.acknowledge(
      t,
      id,
      await this.self.me(t),
      dto.name,
      ip,
    );
  }

  @Get('assets')
  @SharedAccess(OWN)
  assets(@CurrentTenant() t: TenantContext) {
    return this.self.heldAssets(t);
  }

  @Post('assets/:id/receipt')
  @SharedAccess(OWN)
  receive(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AcceptDto,
  ) {
    return this.self.receiveAsset(t, id, dto.name);
  }
}
