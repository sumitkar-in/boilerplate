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
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { CostCentreNaturesDto } from './dto/cost-centre-natures.dto';
import { CreateCostCentreDto } from './dto/create-cost-centre.dto';
import { UpdateCostCentreDto } from './dto/update-cost-centre.dto';
import { CostCentresService } from './cost-centres.service';

@TenantModuleController('accounting', 'accounting/cost-centres')
export class CostCentresController {
  constructor(private readonly service: CostCentresService) {}

  @Get()
  @Permissions('accounting:cost-centres:read')
  @ApiOkResponse({
    description:
      'Lists Cost Centre records with search, filters, sorting and pagination.',
  })
  findAll(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListQueryDto,
  ) {
    return this.service.findAll(tenant, query);
  }

  @Post()
  @Permissions('accounting:cost-centres:create')
  @ApiCreatedResponse({ description: 'Creates a Cost Centre.' })
  create(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: CreateCostCentreDto,
  ) {
    return this.service.createFromDto(tenant, dto);
  }

  // Before ':id', which would otherwise take "settings" as an id.
  @Get('settings')
  @Permissions('accounting:cost-centres:read')
  @ApiOkResponse({
    description: 'Which ledger natures may carry a cost centre.',
  })
  settings(@CurrentTenant() tenant: TenantContext) {
    return this.service.settings(tenant);
  }

  @Put('settings')
  @Permissions('accounting:cost-centres:update')
  @ApiOkResponse({
    description: 'Sets which ledger natures may carry a cost centre.',
  })
  setSettings(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: CostCentreNaturesDto,
  ) {
    return this.service.setNatures(tenant, dto.natures ?? null);
  }

  @Get(':id')
  @Permissions('accounting:cost-centres:read')
  @ApiOkResponse({ description: 'Returns a Cost Centre by id.' })
  findOne(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(tenant, id);
  }

  @Patch(':id')
  @Permissions('accounting:cost-centres:update')
  @ApiOkResponse({ description: 'Updates a Cost Centre.' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCostCentreDto,
  ) {
    return this.service.update(tenant, id, dto);
  }

  @Delete(':id')
  @Permissions('accounting:cost-centres:delete')
  @ApiOkResponse({ description: 'Deletes a Cost Centre.' })
  remove(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(tenant, id);
  }
}
