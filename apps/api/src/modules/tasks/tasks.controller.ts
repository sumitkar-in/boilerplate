import { TaskKeyResultsService } from './task-key-results.service';
import { KeyResultDto } from './dto/key-result.dto';
import { TaskDocumentsService } from './task-documents.service';
import { LinkDocumentDto } from './dto/document.dto';
import { TaskBacklogService } from './task-backlog.service';
import { GuestAccess } from '../../core/common/decorators/guest-access.decorator';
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
  Res,
  UploadedFile,
  UseInterceptors,
  DefaultValuePipe,
  ParseEnumPipe,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { TASK_LIMITS } from '@boilerplate/contracts';
import type { Response } from 'express';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  TaskCommentDto,
  TaskLinkDto,
  TaskReminderDto,
  TaskTimeLogDto,
} from './dto/collab.dto';
import { ChecklistItemDto, UpdateChecklistItemDto } from './dto/checklist.dto';
import { SetTaskAccessDto } from './dto/access.dto';
import { TaskSharesService } from './task-shares.service';
import { TaskAccessService } from './task-access.service';
import { TaskChecklistService } from './task-checklist.service';
import { TaskRemindersService } from './task-reminders.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { QueryTasksDto } from './dto/query-tasks.dto';
import {
  BulkTaskIdsDto,
  BulkUpdateTasksDto,
  ImportTasksDto,
  MoveTaskDto,
  RankTaskDto,
  UpdateTaskDto,
} from './dto/task-actions.dto';
import {
  TaskCollabService,
  type UploadedTaskFile,
} from './task-collab.service';
import { TaskCsvService } from './task-csv.service';
import { TaskDetailService } from './task-detail.service';
import { TasksService } from './tasks.service';

function attach(res: Response, fileName: string, type: string, body: Buffer) {
  res.set({
    'Content-Type': type,
    'Content-Disposition': `attachment; filename="${fileName}"`,
    'X-Content-Type-Options': 'nosniff',
  });
  res.send(body);
}

/** Registered after the project, sprint and field controllers, so `:id` does not shadow their paths. */
@TenantModuleController('tasks')
export class TasksController {
  constructor(
    private readonly tasks: TasksService,
    private readonly keyResults: TaskKeyResultsService,
    private readonly documents: TaskDocumentsService,
    private readonly backlog: TaskBacklogService,
    private readonly details: TaskDetailService,
    private readonly collab: TaskCollabService,
    private readonly csv: TaskCsvService,
    private readonly access: TaskAccessService,
    private readonly shares: TaskSharesService,
    private readonly checklist: TaskChecklistService,
    private readonly reminders: TaskRemindersService,
  ) {}

  @Get()
  @GuestAccess()
  @Permissions('modules:read')
  findAll(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: QueryTasksDto,
  ) {
    return this.tasks.findAll(tenant, query);
  }

  @Post()
  @Permissions('modules:create')
  create(@CurrentTenant() tenant: TenantContext, @Body() dto: CreateTaskDto) {
    return this.tasks.create(tenant, dto);
  }

  @Patch('bulk')
  @Permissions('modules:update')
  bulkUpdate(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: BulkUpdateTasksDto,
  ) {
    return this.tasks.bulkUpdate(tenant, dto);
  }

  @Post('bulk-delete')
  @Permissions('modules:delete')
  bulkRemove(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: BulkTaskIdsDto,
  ) {
    return this.tasks.bulkRemove(tenant, dto.ids);
  }

  @Post('export')
  @Permissions('modules:read')
  exportCsv(
    @CurrentTenant() tenant: TenantContext,
    @Query('projectId', new ParseUUIDPipe({ optional: true }))
    projectId?: string,
    @Query(
      'format',
      new DefaultValuePipe('csv'),
      new ParseEnumPipe(['csv', 'json']),
    )
    format: 'csv' | 'json' = 'csv',
  ) {
    return this.csv.enqueueExport(tenant, projectId, format);
  }

  @Post('import')
  @Permissions('modules:create')
  importCsv(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: ImportTasksDto,
  ) {
    return this.csv.enqueueImport(tenant, dto.projectId, dto.csv);
  }

  @Get('csv-jobs/:jobId')
  @Permissions('modules:read')
  csvStatus(
    @CurrentTenant() tenant: TenantContext,
    @Param('jobId') jobId: string,
  ) {
    return this.csv.getStatus(tenant, jobId);
  }

  @Get('csv-jobs/:jobId/download')
  @Permissions('modules:read')
  async csvDownload(
    @CurrentTenant() tenant: TenantContext,
    @Param('jobId') jobId: string,
    @Res() res: Response,
  ) {
    const file = await this.csv.getDownload(tenant, jobId);
    attach(res, file.fileName, 'text/csv; charset=utf-8', file.buffer);
  }

  @Get('by-key/:taskKey')
  @GuestAccess()
  @Permissions('modules:read')
  findByKey(
    @CurrentTenant() tenant: TenantContext,
    @Param('taskKey') taskKey: string,
  ) {
    return this.details.findByKey(tenant, taskKey);
  }

  @Get(':id')
  @GuestAccess()
  @Permissions('modules:read')
  findOne(@CurrentTenant() tenant: TenantContext, @Param('id') id: string) {
    return this.details.findById(tenant, id);
  }

  @Patch(':id')
  @Permissions('modules:update')
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
    @Body() dto: UpdateTaskDto,
  ) {
    return this.tasks.update(tenant, id, dto);
  }

  @Get(':id/documents')
  @Permissions('modules:read')
  listDocuments(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.documents.list(tenant, id);
  }

  @Post(':id/documents')
  @Permissions('modules:update')
  linkDocument(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LinkDocumentDto,
  ) {
    return this.documents.add(tenant, id, dto.documentId);
  }

  @Delete(':id/documents/:documentId')
  @Permissions('modules:update')
  unlinkDocument(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
  ) {
    return this.documents.remove(tenant, id, documentId);
  }

  @Get(':id/key-results')
  @Permissions('modules:read')
  listKeyResults(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.keyResults.list(tenant, id);
  }

  @Post(':id/key-results')
  @Permissions('modules:update')
  addKeyResult(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: KeyResultDto,
  ) {
    return this.keyResults.add(tenant, id, dto);
  }

  @Put(':id/key-results/:resultId')
  @Permissions('modules:update')
  updateKeyResult(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('resultId', ParseUUIDPipe) resultId: string,
    @Body() dto: KeyResultDto,
  ) {
    return this.keyResults.update(tenant, id, resultId, dto);
  }

  @Delete(':id/key-results/:resultId')
  @Permissions('modules:update')
  removeKeyResult(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('resultId', ParseUUIDPipe) resultId: string,
  ) {
    return this.keyResults.remove(tenant, id, resultId);
  }

  @Put(':id/rank')
  @Permissions('modules:update')
  rank(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
    @Body() dto: RankTaskDto,
  ) {
    return this.backlog.rank(tenant, id, dto);
  }

  @Put(':id/position')
  @Permissions('modules:update')
  move(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
    @Body() dto: MoveTaskDto,
  ) {
    return this.tasks.move(tenant, id, dto);
  }

  @Delete(':id')
  @Permissions('modules:delete')
  remove(@CurrentTenant() tenant: TenantContext, @Param('id') id: string) {
    return this.tasks.remove(tenant, id);
  }

  @Post(':id/comments')
  @GuestAccess()
  @Permissions('modules:update')
  addComment(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
    @Body() dto: TaskCommentDto,
  ) {
    return this.collab.addComment(tenant, id, dto);
  }

  @Patch(':id/comments/:commentId')
  @GuestAccess()
  @Permissions('modules:update')
  updateComment(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
    @Param('commentId') commentId: string,
    @Body() dto: TaskCommentDto,
  ) {
    return this.collab.updateComment(tenant, id, commentId, dto);
  }

  @Put(':id/comments/:commentId/reactions/:kind')
  @Permissions('modules:update')
  addReaction(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('commentId', ParseUUIDPipe) commentId: string,
    @Param('kind') kind: string,
  ) {
    return this.collab.react(tenant, id, commentId, kind, true);
  }

  @Delete(':id/comments/:commentId/reactions/:kind')
  @Permissions('modules:update')
  removeReaction(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('commentId', ParseUUIDPipe) commentId: string,
    @Param('kind') kind: string,
  ) {
    return this.collab.react(tenant, id, commentId, kind, false);
  }

  @Delete(':id/comments/:commentId')
  @GuestAccess()
  @Permissions('modules:update')
  removeComment(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
    @Param('commentId') commentId: string,
  ) {
    return this.collab.removeComment(tenant, id, commentId);
  }

  @Post(':id/links')
  @Permissions('modules:update')
  addLink(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
    @Body() dto: TaskLinkDto,
  ) {
    return this.collab.addLink(tenant, id, dto);
  }

  @Delete(':id/links/:linkId')
  @Permissions('modules:update')
  removeLink(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
    @Param('linkId') linkId: string,
  ) {
    return this.collab.removeLink(tenant, id, linkId);
  }

  @Post(':id/time-logs')
  @Permissions('modules:update')
  addTimeLog(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
    @Body() dto: TaskTimeLogDto,
  ) {
    return this.collab.addTimeLog(tenant, id, dto);
  }

  @Delete(':id/time-logs/:logId')
  @Permissions('modules:update')
  removeTimeLog(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
    @Param('logId') logId: string,
  ) {
    return this.collab.removeTimeLog(tenant, id, logId);
  }

  @Post(':id/attachments')
  @Permissions('modules:update')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: TASK_LIMITS.attachmentBytes },
    }),
  )
  addAttachment(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
    @UploadedFile() file?: UploadedTaskFile,
  ) {
    return this.collab.addAttachment(tenant, id, file);
  }

  @Get(':id/attachments/:attachmentId')
  @GuestAccess()
  @Permissions('modules:read')
  async download(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
    @Param('attachmentId') attachmentId: string,
    @Res() res: Response,
  ) {
    const file = await this.collab.download(tenant, id, attachmentId);
    attach(res, file.fileName, file.contentType, file.buffer);
  }

  @Delete(':id/attachments/:attachmentId')
  @Permissions('modules:update')
  removeAttachment(
    @CurrentTenant() tenant: TenantContext,
    @Param('id') id: string,
    @Param('attachmentId') attachmentId: string,
  ) {
    return this.collab.removeAttachment(tenant, id, attachmentId);
  }

  @Get(':id/reminders')
  @Permissions('modules:read')
  listReminders(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.reminders.list(tenant, id);
  }

  // A reminder changes nothing about the task, so reading it is enough.
  @Post(':id/reminders')
  @Permissions('modules:read')
  addReminder(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TaskReminderDto,
  ) {
    return this.reminders.add(tenant, id, dto.remindAt);
  }

  @Delete(':id/reminders/:reminderId')
  @Permissions('modules:read')
  removeReminder(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('reminderId', ParseUUIDPipe) reminderId: string,
  ) {
    return this.reminders.remove(tenant, id, reminderId);
  }

  @Post(':id/archive')
  @Permissions('modules:update')
  archive(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.tasks.setArchived(tenant, id, true);
  }

  @Post(':id/restore')
  @Permissions('modules:update')
  restore(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.tasks.setArchived(tenant, id, false);
  }

  @Post(':id/clone')
  @Permissions('modules:create')
  clone(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.tasks.clone(tenant, id);
  }

  @Post(':id/checklist')
  @Permissions('modules:update')
  addItem(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChecklistItemDto,
  ) {
    return this.checklist.add(tenant, id, dto.title);
  }

  @Patch(':id/checklist/:itemId')
  @Permissions('modules:update')
  updateItem(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: UpdateChecklistItemDto,
  ) {
    return this.checklist.update(tenant, id, itemId, dto);
  }

  @Delete(':id/checklist/:itemId')
  @Permissions('modules:update')
  removeItem(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
  ) {
    return this.checklist.remove(tenant, id, itemId);
  }

  @Get(':id/access')
  @Permissions('modules:update')
  getAccess(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.access.get(tenant, id);
  }

  @Put(':id/access')
  @Permissions('modules:update')
  setAccess(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetTaskAccessDto,
  ) {
    return this.access.set(tenant, id, dto);
  }

  @Get(':id/projects')
  @Permissions('modules:read')
  listShares(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.shares.list(tenant, id);
  }

  @Put(':id/projects/:projectId')
  @Permissions('modules:update')
  addShare(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ) {
    return this.shares.add(tenant, id, projectId);
  }

  @Delete(':id/projects/:projectId')
  @Permissions('modules:update')
  removeShare(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ) {
    return this.shares.remove(tenant, id, projectId);
  }
}
