import { Body, Get, Post, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AccountingActivityService } from './activity.service';
import { AttachmentSubjectDto } from './dto/attachment.dto';
import { CommentDto } from './dto/comment.dto';

@TenantModuleController('accounting', 'accounting/activity')
export class AccountingActivityController {
  constructor(private readonly activity: AccountingActivityService) {}

  @Get()
  @Permissions('accounting:comments:read')
  @ApiOkResponse({ description: 'The history of a voucher or draft.' })
  timeline(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: AttachmentSubjectDto,
  ) {
    return this.activity.timeline(tenant, q.subjectType, q.subjectId);
  }

  @Post('comments')
  @Permissions('accounting:comments:create')
  @ApiCreatedResponse({ description: 'Adds a comment. It cannot be edited.' })
  comment(@CurrentTenant() tenant: TenantContext, @Body() dto: CommentDto) {
    return this.activity.comment(
      tenant,
      dto.subjectType,
      dto.subjectId,
      dto.body,
    );
  }
}
