import { CustomerMessagesService } from './customer-messages.service';
import { CustomerMessagingDto } from './dto/customer-messaging.dto';
import {
  Body,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  AssignGroupDto,
  PartyAddressDto,
  PartyExtrasService,
  PartyGroupDto,
  ProfileTypeDto,
} from '../accounting';
import { CustomerPricesQueryDto } from './dto/customer.dto';
import { PricesService } from './prices.service';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { CustomersService } from './customers.service';

@TenantModuleController('retail', 'retail/customers')
export class CustomersController {
  constructor(
    private readonly customers: CustomersService,
    private readonly extras: PartyExtrasService,
    private readonly priceList: PricesService,
    private readonly messages: CustomerMessagesService,
  ) {}

  @Get('messaging')
  @Permissions('retail:settings:read')
  messaging(@CurrentTenant() t: TenantContext) {
    return this.messages.get(t);
  }

  @Put('messaging')
  @Permissions('retail:settings:update')
  saveMessaging(
    @CurrentTenant() t: TenantContext,
    @Body() dto: CustomerMessagingDto,
  ) {
    return this.messages.save(t, dto, new Date().toISOString().slice(0, 10));
  }

  @Get()
  @Permissions('retail:bills:read')
  list(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.customers.list(t, q);
  }

  @Get('groups')
  @Permissions('retail:bills:read')
  groups(@CurrentTenant() t: TenantContext) {
    return this.extras.groups(t);
  }

  @Post('groups')
  @Permissions('retail:settings:create')
  createGroup(@CurrentTenant() t: TenantContext, @Body() dto: PartyGroupDto) {
    return this.extras.createGroup(t, dto.name);
  }

  @Delete('groups/:id')
  @Permissions('retail:settings:delete')
  removeGroup(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.extras.removeGroup(t, id);
  }

  @Put(':id/profile-type')
  @Permissions('retail:bills:create')
  profileType(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ProfileTypeDto,
  ) {
    return this.extras.setProfileType(t, id, dto.profileType);
  }

  @Put(':id/group')
  @Permissions('retail:settings:update')
  assignGroup(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignGroupDto,
  ) {
    return this.extras.assign(t, id, dto.groupId);
  }

  @Get(':id/addresses')
  @Permissions('retail:bills:read')
  addresses(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.extras.addresses(t, id);
  }

  @Post(':id/addresses')
  @Permissions('retail:bills:create')
  addAddress(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PartyAddressDto,
  ) {
    return this.extras.addAddress(t, id, dto);
  }

  @Delete(':id/addresses/:addressId')
  @Permissions('retail:settings:delete')
  removeAddress(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('addressId', ParseUUIDPipe) addressId: string,
  ) {
    return this.extras.removeAddress(t, id, addressId);
  }

  @Get(':id/prices')
  @Permissions('retail:bills:read')
  prices(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: CustomerPricesQueryDto,
  ) {
    return this.priceList.effective(t, { partyId: id }, q.itemIds, q.date);
  }

  @Get(':id/standing')
  @Permissions('retail:bills:read')
  standing(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.customers.standing(t, id);
  }

  @Get(':id/bills')
  @Permissions('retail:bills:read')
  bills(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: ListQueryDto,
  ) {
    return this.customers.billsOf(t, id, q);
  }

  @Get(':id/receipts')
  @Permissions('retail:bills:read')
  receipts(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: ListQueryDto,
  ) {
    return this.customers.receiptsOf(t, id, q);
  }
}
