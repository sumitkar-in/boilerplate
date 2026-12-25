import { EmployeeScopeInterceptor } from './branch-scope';
import {
  Body,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseInterceptors,
} from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AddressDto, PersonalDto, RelationDto } from './dto/personal.dto';
import { PersonalService } from './personal.service';

@UseInterceptors(EmployeeScopeInterceptor)
@TenantModuleController('people', 'people/profiles/:employeeId/personal')
export class PersonalController {
  constructor(private readonly personal: PersonalService) {}

  @Get()
  @Permissions('people:personal:read')
  get(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
  ) {
    return this.personal.get(t, id);
  }

  @Put()
  @Permissions('people:personal:update')
  setPersonal(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
    @Body() dto: PersonalDto,
  ) {
    return this.personal.setPersonal(t, id, dto);
  }

  @Put('address')
  @Permissions('people:personal:update')
  setAddress(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
    @Body() dto: AddressDto,
  ) {
    return this.personal.setAddress(t, id, dto);
  }

  @Post('relations')
  @Permissions('people:personal:create')
  addRelation(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
    @Body() dto: RelationDto,
  ) {
    return this.personal.addRelation(t, id, dto);
  }

  @Delete('relations/:relationId')
  @Permissions('people:personal:delete')
  removeRelation(
    @CurrentTenant() t: TenantContext,
    @Param('employeeId', ParseUUIDPipe) id: string,
    @Param('relationId', ParseUUIDPipe) relationId: string,
  ) {
    return this.personal.removeRelation(t, id, relationId);
  }
}
