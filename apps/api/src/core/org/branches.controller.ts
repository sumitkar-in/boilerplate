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
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentTenant } from '../common/decorators/current-tenant.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { ListQueryDto } from '../common/query/list-query.dto';
import type { TenantContext } from '../tenants/tenant-context';
import { BranchesService } from './branches.service';
import { CreateBranchDto } from './dto/create-branch.dto';
import { UpdateBranchDto } from './dto/update-branch.dto';

/** Not feature-gated: branches exist for every tenant (ADR 0089). Permissions are `org:branches:*`. */
@ApiTags('org')
@ApiBearerAuth()
@ApiSecurity('tenant')
@UseGuards(PermissionsGuard)
@Controller('org/branches')
export class BranchesController {
  constructor(private readonly service: BranchesService) {}

  @Get()
  @Permissions('org:branches:read')
  @ApiOkResponse({
    description: 'Lists branches with search, sort and paging.',
  })
  findAll(@CurrentTenant() tenant: TenantContext, @Query() q: ListQueryDto) {
    return this.service.findAll(tenant, q);
  }

  @Post()
  @Permissions('org:branches:create')
  @ApiCreatedResponse({ description: 'Creates a branch.' })
  create(@CurrentTenant() tenant: TenantContext, @Body() dto: CreateBranchDto) {
    return this.service.createFromDto(tenant, dto);
  }

  @Get(':id')
  @Permissions('org:branches:read')
  findOne(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(tenant, id);
  }

  @Patch(':id')
  @Permissions('org:branches:update')
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBranchDto,
  ) {
    return this.service.updateFromDto(tenant, id, dto);
  }
}
