import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentTenant } from '../common/decorators/current-tenant.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import type { TenantContext } from '../tenants/tenant-context';
import { ApiKeysService } from './api-keys.service';
import { CreateApiKeyDto } from './dto/api-key.dto';

@ApiTags('api-keys')
@ApiBearerAuth()
@ApiSecurity('tenant')
@Roles('owner', 'admin')
@UseGuards(RolesGuard)
@Controller('api-keys')
export class ApiKeysController {
  constructor(private readonly keys: ApiKeysService) {}

  @Get()
  list(@CurrentTenant() t: TenantContext) {
    return this.keys.list(t);
  }

  @Post()
  create(@CurrentTenant() t: TenantContext, @Body() dto: CreateApiKeyDto) {
    return this.keys.create(t, dto);
  }

  @Delete(':id')
  revoke(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.keys.revoke(t, id);
  }
}
