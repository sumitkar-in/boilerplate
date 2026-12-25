import {
  Body,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  CloseRegisterDto,
  OpenRegisterDto,
  RegisterMovementDto,
  TerminalActiveDto,
  TerminalDto,
} from './dto/register.dto';
import { drawerKick } from './domain/escpos';
import { RegisterService } from './register.service';

@TenantModuleController('retail', 'retail/register')
export class RegisterController {
  constructor(private readonly register: RegisterService) {}

  @Get('terminals')
  @Permissions('retail:bills:create')
  terminals(@CurrentTenant() t: TenantContext) {
    return this.register.terminals(t);
  }

  @Post('terminals')
  @Permissions('retail:settings:update')
  addTerminal(@CurrentTenant() t: TenantContext, @Body() dto: TerminalDto) {
    return this.register.addTerminal(t, dto);
  }

  @Patch('terminals/:id')
  @Permissions('retail:settings:update')
  setTerminal(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TerminalActiveDto,
  ) {
    return this.register.setTerminal(t, id, dto.isActive);
  }

  /** A drawer is opened by hand only during a shift; the audit log keeps who and when. */
  @Post('drawer')
  @Permissions('retail:bills:create')
  async openDrawer(@CurrentTenant() t: TenantContext) {
    await this.register.assertOpen(t);
    return { data: drawerKick().toString('base64') };
  }

  @Get('current')
  @Permissions('retail:bills:create')
  current(@CurrentTenant() t: TenantContext) {
    return this.register.current(t);
  }

  @Get('sessions')
  @Permissions('retail:reports:read')
  list(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.register.list(t, q);
  }

  @Post('sessions')
  @Permissions('retail:bills:create')
  open(@CurrentTenant() t: TenantContext, @Body() dto: OpenRegisterDto) {
    return this.register.open(t, dto);
  }

  @Post('sessions/:id/movements')
  @Permissions('retail:bills:create')
  move(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RegisterMovementDto,
  ) {
    return this.register.move(t, id, dto);
  }

  @Post('sessions/:id/close')
  @Permissions('retail:bills:create')
  close(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseRegisterDto,
  ) {
    return this.register.close(t, id, dto);
  }
}
