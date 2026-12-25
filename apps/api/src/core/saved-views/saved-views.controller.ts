import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentTenant } from '../common/decorators/current-tenant.decorator';
import { SharedAccess } from '../common/decorators/shared-access.decorator';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import type { TenantContext } from '../tenants/tenant-context';
import { SavedViewKeyDto, SaveViewDto } from './saved-view.dto';
import { SavedViewsService } from './saved-views.service';

const OWN_VIEWS =
  "Writes only the caller's own saved views; reads those and shared ones";

@ApiTags('saved-views')
@ApiBearerAuth()
@ApiSecurity('tenant')
@UseGuards(PermissionsGuard)
@Controller('saved-views')
export class SavedViewsController {
  constructor(private readonly views: SavedViewsService) {}

  @Get()
  @SharedAccess(OWN_VIEWS)
  list(@CurrentTenant() t: TenantContext, @Query() q: SavedViewKeyDto) {
    return this.views.list(t, q.viewKey);
  }

  @Post()
  @SharedAccess(OWN_VIEWS)
  save(@CurrentTenant() t: TenantContext, @Body() dto: SaveViewDto) {
    return this.views.save(t, dto);
  }

  @Delete(':id')
  @SharedAccess(OWN_VIEWS)
  remove(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.views.remove(t, id);
  }
}
