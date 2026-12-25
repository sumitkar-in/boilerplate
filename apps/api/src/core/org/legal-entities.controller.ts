import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentTenant } from '../common/decorators/current-tenant.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { ListQueryDto } from '../common/query/list-query.dto';
import type { TenantContext } from '../tenants/tenant-context';
import {
  CreateLegalEntityDto,
  UpdateLegalEntityDto,
} from './dto/legal-entity.dto';
import { LegalEntitiesService } from './legal-entities.service';

/** Further companies of the tenant. They are set up with branches, so they share the branch permissions. */
@ApiTags('org')
@ApiBearerAuth()
@ApiSecurity('tenant')
@UseGuards(PermissionsGuard)
@Controller('org/legal-entities')
export class LegalEntitiesController {
  constructor(private readonly service: LegalEntitiesService) {}

  @Get()
  @Permissions('org:branches:read')
  findAll(@CurrentTenant() tenant: TenantContext, @Query() q: ListQueryDto) {
    return this.service.findAll(tenant, q);
  }

  @Post()
  @Permissions('org:branches:create')
  create(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: CreateLegalEntityDto,
  ) {
    return this.service.createFromDto(tenant, dto);
  }

  @Patch(':id')
  @Permissions('org:branches:update')
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLegalEntityDto,
  ) {
    return this.service.updateFromDto(tenant, id, dto);
  }
}
