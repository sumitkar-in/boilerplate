import { GuestAccess } from '../common/decorators/guest-access.decorator';
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { CurrentTenant } from '../common/decorators/current-tenant.decorator';
import type { TenantContext } from '../tenants/tenant-context';
import { SessionsService } from './sessions.service';

@ApiTags('auth')
@ApiBearerAuth()
@GuestAccess()
@Controller('auth/sessions')
export class SessionsController {
  constructor(private readonly sessions: SessionsService) {}

  @Get()
  @ApiOkResponse({ description: 'Where you are signed in to this workspace.' })
  list(@CurrentTenant() t: TenantContext) {
    return this.sessions.list(t);
  }

  /** The refresh token stops at once; an access token already issued lasts until it expires. */
  @Delete(':id')
  revoke(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.sessions.revoke(t, id);
  }

  @Post('revoke-others')
  @HttpCode(200)
  revokeOthers(@CurrentTenant() t: TenantContext) {
    return this.sessions.revokeOthers(t);
  }
}
