import {
  Body,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { SharedAccess } from '../../core/common/decorators/shared-access.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { CyclesService } from './cycles.service';
import {
  AssessmentDto,
  CompetencyDto,
  CompetencyStateDto,
  NewCycleDto,
  RatingScaleDto,
  ReviewerDto,
} from './dto/review.dto';
import { NeedsPeopleGuard } from './needs-people.guard';
import { ReviewsService } from './reviews.service';

const OWN =
  'Reviews the caller is the subject, the manager or an invited reviewer of';

@TenantModuleController('performance', 'performance/me')
@UseGuards(NeedsPeopleGuard)
export class MyReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Get('reviews')
  @SharedAccess(OWN)
  mine(@CurrentTenant() t: TenantContext) {
    return this.reviews.mine(t);
  }

  @Get('reviews/:id')
  @SharedAccess(OWN)
  view(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.reviews.view(t, id, 'own');
  }

  @Put('assessments/:id')
  @SharedAccess(OWN)
  write(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssessmentDto,
  ) {
    return this.reviews.write(t, id, dto);
  }

  @Post('reviews/:id/reviewers')
  @SharedAccess(OWN)
  addReviewer(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewerDto,
  ) {
    return this.reviews.addReviewer(t, id, dto, 'own');
  }

  @Post('reviews/:id/submit')
  @HttpCode(200)
  @SharedAccess(OWN)
  submit(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.reviews.submit(t, id, 'own');
  }
}

@TenantModuleController('performance', 'performance')
@UseGuards(NeedsPeopleGuard)
export class ReviewsController {
  constructor(
    private readonly cycles: CyclesService,
    private readonly reviews: ReviewsService,
  ) {}

  @Get('setup')
  @Permissions('performance:reviews:read')
  setup(@CurrentTenant() t: TenantContext) {
    return this.cycles.setup(t);
  }

  @Put('scale')
  @Permissions('performance:reviews:write')
  setScale(@CurrentTenant() t: TenantContext, @Body() dto: RatingScaleDto) {
    return this.cycles.setScale(t, dto);
  }

  @Post('competencies')
  @Permissions('performance:reviews:write')
  addCompetency(@CurrentTenant() t: TenantContext, @Body() dto: CompetencyDto) {
    return this.cycles.addCompetency(t, dto.name);
  }

  @Put('competencies/:id')
  @Permissions('performance:reviews:write')
  setCompetency(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompetencyStateDto,
  ) {
    return this.cycles.setCompetency(t, id, dto.active);
  }

  @Get('cycles')
  @Permissions('performance:reviews:read')
  list(@CurrentTenant() t: TenantContext) {
    return this.cycles.list(t);
  }

  @Post('cycles')
  @Permissions('performance:reviews:write')
  openCycle(@CurrentTenant() t: TenantContext, @Body() dto: NewCycleDto) {
    return this.cycles.open(t, dto);
  }

  @Post('cycles/:id/enrol')
  @HttpCode(200)
  @Permissions('performance:reviews:write')
  enrol(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.cycles.enrol(t, id);
  }

  @Post('cycles/:id/release')
  @HttpCode(200)
  @Permissions('performance:reviews:write')
  release(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.cycles.release(t, id);
  }

  @Get('cycles/:id/reviews')
  @Permissions('performance:reviews:read')
  inCycle(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.reviews.inCycle(t, id);
  }

  @Get('reviews/:id')
  @Permissions('performance:reviews:read')
  view(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.reviews.view(t, id, 'hr');
  }

  @Post('reviews/:id/reviewers')
  @Permissions('performance:reviews:write')
  addReviewer(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewerDto,
  ) {
    return this.reviews.addReviewer(t, id, dto, 'hr');
  }

  @Post('reviews/:id/submit')
  @HttpCode(200)
  @Permissions('performance:reviews:write')
  submit(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.reviews.submit(t, id, 'hr');
  }
}
