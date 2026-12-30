import { Body, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { CreateNoteDto } from './dto/note.dto';
import { DraftApprovalService } from './draft-approval.service';
import { NotesService } from './notes.service';
import { AccountingSettingsService } from './settings.service';
import { VoucherDraftsService } from './voucher-drafts.service';

@TenantModuleController('accounting', 'accounting/notes')
export class NotesController {
  constructor(
    private readonly notes: NotesService,
    private readonly approval: DraftApprovalService,
    private readonly drafts: VoucherDraftsService,
    private readonly settings: AccountingSettingsService,
  ) {}

  @Get('returnable/:voucherId')
  @Permissions('accounting:vouchers:create')
  returnable(
    @CurrentTenant() t: TenantContext,
    @Param('voucherId', ParseUUIDPipe) voucherId: string,
  ) {
    return this.notes.returnable(t, voucherId).then(async (found) => ({
      ...found,
      needsApproval: await this.approval.requires(t, found.noteKind),
    }));
  }

  @Post()
  @Permissions('accounting:vouchers:create')
  async create(@CurrentTenant() t: TenantContext, @Body() dto: CreateNoteDto) {
    await this.approval.assertDocumentPost(
      t,
      await this.notes.kindOf(t, dto.originalVoucherId),
    );
    await this.settings.assertEntryDate(t, dto.date);
    return this.notes.create(t, dto);
  }

  @Post('drafts')
  @Permissions('accounting:vouchers:create', 'accounting:voucher-drafts:update')
  async raise(@CurrentTenant() t: TenantContext, @Body() dto: CreateNoteDto) {
    const { originalVoucherId, reason, items, date, narration } = dto;
    const { idempotencyKey } = dto;
    return this.drafts.raise(t, {
      kind: await this.notes.kindOf(t, originalVoucherId),
      date,
      narration,
      idempotencyKey,
      document: { type: 'note', originalVoucherId, reason, items },
    });
  }
}
