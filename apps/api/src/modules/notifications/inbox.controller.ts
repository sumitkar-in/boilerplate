import {
  Body,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { SharedAccess } from '../../core/common/decorators/shared-access.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { DigestService } from './digest.service';
import { DigestDto } from './dto/digest.dto';
import { PreferenceDto } from './dto/preference.dto';
import { InboxService } from './inbox.service';

const OWN = 'Everyone has their own inbox and choices, and reaches no other';

/** Every route here acts on the caller's own rows and takes no user id. */
@TenantModuleController('notifications', 'notifications')
export class InboxController {
  constructor(
    private readonly inbox: InboxService,
    private readonly digests: DigestService,
  ) {}

  @Get('digest')
  @SharedAccess(OWN)
  digest(@CurrentTenant() t: TenantContext) {
    return this.digests.frequency(t, t.userId);
  }

  @Put('digest')
  @SharedAccess(OWN)
  setDigest(@CurrentTenant() t: TenantContext, @Body() dto: DigestDto) {
    return this.digests.setFrequency(t, t.userId, dto.frequency);
  }

  @Get('inbox')
  @SharedAccess(OWN)
  list(@CurrentTenant() t: TenantContext, @Query() query: ListQueryDto) {
    return this.inbox.list(t, t.userId, query);
  }

  @Get('inbox/unread')
  @SharedAccess(OWN)
  unread(@CurrentTenant() t: TenantContext) {
    return this.inbox.unread(t, t.userId);
  }

  @Post('inbox/read-all')
  @HttpCode(204)
  @SharedAccess(OWN)
  readAll(@CurrentTenant() t: TenantContext) {
    return this.inbox.markAllRead(t, t.userId);
  }

  @Post('inbox/:id/read')
  @HttpCode(204)
  @SharedAccess(OWN)
  read(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.inbox.markRead(t, t.userId, id);
  }

  @Get('preferences')
  @SharedAccess(OWN)
  preferences(@CurrentTenant() t: TenantContext) {
    return this.inbox.preferences(t, t.userId);
  }

  @Put('preferences')
  @SharedAccess(OWN)
  setPreference(@CurrentTenant() t: TenantContext, @Body() dto: PreferenceDto) {
    return this.inbox.setPreference(t, t.userId, dto);
  }
}
