import {
  Body,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  CreateHsnCodeDto,
  CreateUqcDto,
  UpdateHsnCodeDto,
  UpdateUqcDto,
} from './dto/tax-master.dto';
import { HsnCodesService, UqcService } from './tax-masters.service';

/** HSN and SAC codes. They are tax masters, so they follow the `tax-codes` permissions. */
@TenantModuleController('accounting', 'accounting/hsn-codes')
export class HsnCodesController {
  constructor(private readonly service: HsnCodesService) {}

  @Get()
  @Permissions('accounting:tax-codes:read')
  @ApiOkResponse({
    description: 'Lists HSN and SAC codes with search, filters and paging.',
  })
  findAll(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.service.findAll(t, q);
  }

  @Post()
  @Permissions('accounting:tax-codes:create')
  @ApiCreatedResponse({ description: 'Creates an HSN or SAC code.' })
  create(@CurrentTenant() t: TenantContext, @Body() dto: CreateHsnCodeDto) {
    return this.service.createFromDto(t, dto);
  }

  @Patch(':id')
  @Permissions('accounting:tax-codes:update')
  update(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateHsnCodeDto,
  ) {
    return this.service.updateFromDto(t, id, dto);
  }

  @Delete(':id')
  @Permissions('accounting:tax-codes:delete')
  remove(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(t, id);
  }
}

@TenantModuleController('accounting', 'accounting/uqc')
export class UqcController {
  constructor(private readonly service: UqcService) {}

  @Get()
  @Permissions('accounting:tax-codes:read')
  @ApiOkResponse({ description: 'Lists unit quantity codes.' })
  findAll(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.service.findAll(t, q);
  }

  @Post()
  @Permissions('accounting:tax-codes:create')
  @ApiCreatedResponse({ description: 'Creates a unit quantity code.' })
  create(@CurrentTenant() t: TenantContext, @Body() dto: CreateUqcDto) {
    return this.service.createFromDto(t, dto);
  }

  @Post('presets/install')
  @HttpCode(200)
  @Permissions('accounting:tax-codes:create')
  @ApiOkResponse({
    description:
      'Adds the standard unit quantity codes that are missing. Planning defaults.',
  })
  install(@CurrentTenant() t: TenantContext) {
    return this.service.installPreset(t);
  }

  @Patch(':id')
  @Permissions('accounting:tax-codes:update')
  update(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUqcDto,
  ) {
    return this.service.updateFromDto(t, id, dto);
  }

  @Delete(':id')
  @Permissions('accounting:tax-codes:delete')
  remove(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(t, id);
  }
}
