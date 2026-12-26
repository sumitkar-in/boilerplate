import { Body, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { CreateNoteDto } from './dto/note.dto';
import { NotesService } from './notes.service';

@TenantModuleController('accounting', 'accounting/notes')
export class NotesController {
  constructor(private readonly notes: NotesService) {}

  @Get('returnable/:voucherId')
  @Permissions('accounting:vouchers:create')
  returnable(
    @CurrentTenant() t: TenantContext,
    @Param('voucherId', ParseUUIDPipe) voucherId: string,
  ) {
    return this.notes.returnable(t, voucherId);
  }

  @Post()
  @Permissions('accounting:vouchers:create')
  create(@CurrentTenant() t: TenantContext, @Body() dto: CreateNoteDto) {
    return this.notes.create(t, dto);
  }
}
