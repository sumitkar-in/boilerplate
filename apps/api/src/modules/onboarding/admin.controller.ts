import {
  Body,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { sendPdf } from '../../core/pdf';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AccessService } from './access.service';
import {
  IssueLetterDto,
  LetterTemplateDto,
  PolicyDto,
  ReviewDto,
  SessionDto,
  StartJourneyDto,
  TemplateDto,
  UpdateTaskDto,
} from './dto/onboarding.dto';
import { NeedsPeopleGuard } from './needs-people.guard';
import { InductionService } from './induction.service';
import { JourneysService } from './journeys.service';
import { LettersService } from './letters.service';
import { PoliciesService } from './policies.service';
import { ReviewsService } from './reviews.service';
import { TemplatesService } from './templates.service';

const Id = (name = 'id') => Param(name, ParseUUIDPipe);

@TenantModuleController('onboarding', 'onboarding')
@UseGuards(NeedsPeopleGuard)
export class OnboardingAdminController {
  constructor(
    private readonly templates: TemplatesService,
    private readonly journeys: JourneysService,
    private readonly access: AccessService,
    private readonly reviews: ReviewsService,
    private readonly induction: InductionService,
  ) {}

  @Get('templates')
  @Permissions('onboarding:templates:read')
  listTemplates(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.templates.list(t, q);
  }

  @Post('templates')
  @Permissions('onboarding:templates:create')
  createTemplate(@CurrentTenant() t: TenantContext, @Body() dto: TemplateDto) {
    return this.templates.save(t, dto);
  }

  @Put('templates/:id')
  @Permissions('onboarding:templates:update')
  updateTemplate(
    @CurrentTenant() t: TenantContext,
    @Id() id: string,
    @Body() dto: TemplateDto,
  ) {
    return this.templates.save(t, dto, id);
  }

  @Delete('templates/:id')
  @Permissions('onboarding:templates:delete')
  removeTemplate(@CurrentTenant() t: TenantContext, @Id() id: string) {
    return this.templates.remove(t, id);
  }

  @Get('journeys')
  @Permissions('onboarding:journeys:read')
  listJourneys(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.journeys.list(t, q);
  }

  @Post('journeys')
  @Permissions('onboarding:journeys:create')
  start(@CurrentTenant() t: TenantContext, @Body() dto: StartJourneyDto) {
    return this.journeys.start(t, dto);
  }

  @Get('journeys/:id')
  @Permissions('onboarding:journeys:read')
  async journey(@CurrentTenant() t: TenantContext, @Id() id: string) {
    const journey = await this.journeys.find(t, id);
    return {
      ...journey,
      access: await this.access.status(t, journey.employeeId),
    };
  }

  @Post('journeys/:id/cancel')
  @Permissions('onboarding:journeys:update')
  async cancel(@CurrentTenant() t: TenantContext, @Id() id: string) {
    const journey = await this.journeys.cancel(t, id);
    await this.induction.cancelFor(t, id);
    return journey;
  }

  @Put('tasks/:id/session')
  @Permissions('onboarding:tasks:update')
  schedule(
    @CurrentTenant() t: TenantContext,
    @Id() id: string,
    @Body() dto: SessionDto,
  ) {
    return this.induction.schedule(t, id, dto);
  }

  // Creating a login needs the member rights as well as the onboarding one.
  @Post('journeys/:id/invite')
  @Permissions(
    'onboarding:journeys:update',
    'tenant:members:create',
    'tenant:members:update',
  )
  async invite(@CurrentTenant() t: TenantContext, @Id() id: string) {
    const journey = await this.journeys.find(t, id);
    return this.access.invite(t, journey.employeeId);
  }

  @Patch('tasks/:id')
  @Permissions('onboarding:tasks:update')
  updateTask(
    @CurrentTenant() t: TenantContext,
    @Id() id: string,
    @Body() dto: UpdateTaskDto,
  ) {
    return this.journeys.updateTask(t, id, dto);
  }

  @Get('employees/:employeeId/documents')
  @Permissions('onboarding:reviews:read')
  async documents(
    @CurrentTenant() t: TenantContext,
    @Id('employeeId') employeeId: string,
  ) {
    return { rows: await this.reviews.documentsOf(t, employeeId) };
  }

  @Put('employees/:employeeId/documents/:id/review')
  @Permissions('onboarding:reviews:update')
  reviewDocument(
    @CurrentTenant() t: TenantContext,
    @Id('employeeId') employeeId: string,
    @Id() id: string,
    @Body() dto: ReviewDto,
  ) {
    return this.reviews.reviewDocument(t, employeeId, id, dto);
  }

  @Get('identifier-requests')
  @Permissions('onboarding:reviews:read')
  requests(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.reviews.requests(t, q);
  }

  @Get('identifier-requests/:id/value')
  @Permissions('onboarding:reviews:update', 'people:identifiers:update')
  reveal(@CurrentTenant() t: TenantContext, @Id() id: string) {
    return this.reviews.reveal(t, id);
  }

  // Approving writes to People, so it needs the right to change identifiers too.
  @Post('identifier-requests/:id/decision')
  @Permissions('onboarding:reviews:update', 'people:identifiers:update')
  decide(
    @CurrentTenant() t: TenantContext,
    @Id() id: string,
    @Body() dto: ReviewDto,
  ) {
    return this.reviews.decide(t, id, dto);
  }
}

@TenantModuleController('onboarding', 'onboarding')
@UseGuards(NeedsPeopleGuard)
export class OnboardingDocumentsController {
  constructor(
    private readonly letters: LettersService,
    private readonly policies: PoliciesService,
  ) {}

  @Get('letter-templates')
  @Permissions('onboarding:letters:read')
  letterTemplates(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.letters.templates(t, q);
  }

  @Post('letter-templates')
  @Permissions('onboarding:letters:create')
  createLetterTemplate(
    @CurrentTenant() t: TenantContext,
    @Body() dto: LetterTemplateDto,
  ) {
    return this.letters.saveTemplate(t, dto);
  }

  @Put('letter-templates/:id')
  @Permissions('onboarding:letters:update')
  updateLetterTemplate(
    @CurrentTenant() t: TenantContext,
    @Id() id: string,
    @Body() dto: LetterTemplateDto,
  ) {
    return this.letters.saveTemplate(t, dto, id);
  }

  @Get('letters')
  @Permissions('onboarding:letters:read')
  list(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.letters.list(t, q);
  }

  @Post('letters')
  @Permissions('onboarding:letters:create')
  issue(@CurrentTenant() t: TenantContext, @Body() dto: IssueLetterDto) {
    return this.letters.issue(t, dto);
  }

  @Post('letters/:id/withdraw')
  @Permissions('onboarding:letters:update')
  withdraw(@CurrentTenant() t: TenantContext, @Id() id: string) {
    return this.letters.withdraw(t, id);
  }

  @Get('letters/:id/pdf')
  @Permissions('onboarding:letters:read')
  async pdf(
    @CurrentTenant() t: TenantContext,
    @Id() id: string,
    @Res() res: Response,
    @Query('lang') lang?: string,
  ) {
    sendPdf(res, await this.letters.print(t, id, lang), 'letter.pdf');
  }

  @Get('policies')
  @Permissions('onboarding:policies:read')
  listPolicies(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.policies.list(t, q);
  }

  @Post('policies')
  @Permissions('onboarding:policies:create')
  createPolicy(@CurrentTenant() t: TenantContext, @Body() dto: PolicyDto) {
    return this.policies.create(t, dto);
  }

  @Put('policies/:id')
  @Permissions('onboarding:policies:update')
  updatePolicy(
    @CurrentTenant() t: TenantContext,
    @Id() id: string,
    @Body() dto: PolicyDto,
  ) {
    return this.policies.update(t, id, dto);
  }

  @Post('policies/:id/publish')
  @Permissions('onboarding:policies:update')
  publish(@CurrentTenant() t: TenantContext, @Id() id: string) {
    return this.policies.publish(t, id);
  }

  @Post('policies/:id/revise')
  @Permissions('onboarding:policies:update')
  revise(@CurrentTenant() t: TenantContext, @Id() id: string) {
    return this.policies.revise(t, id);
  }

  @Get('policies/:id/acknowledgements')
  @Permissions('onboarding:policies:read')
  acknowledgements(
    @CurrentTenant() t: TenantContext,
    @Id() id: string,
    @Query() q: ListQueryDto,
  ) {
    return this.policies.acknowledgements(t, id, q);
  }
}
