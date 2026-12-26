import { TaskIntakeService } from './task-intake.service';
import { TaskFormsService } from './task-forms.service';
import { PublicTaskFormsController } from './public-task-forms.controller';
import { TaskRequestsService } from './task-requests.service';
import { TaskExportFiles } from './task-export-files';
import { TaskExportSchedulesService } from './task-export-schedules.service';
import { TaskKeyResultsService } from './task-key-results.service';
import { TaskHintsService } from './task-hints.service';
import { TaskDocumentsService } from './task-documents.service';
import { DocumentsModule } from '../documents';
import { TaskWorkloadService } from './task-workload.service';
import { LeaveModule } from '../leave';
import { TaskPlanService } from './task-plan.service';
import { TaskPortfoliosService } from './task-portfolios.service';
import { TaskBacklogService } from './task-backlog.service';
import { TaskProjectUpdatesService } from './task-project-updates.service';
import { TaskReportsService } from './task-reports.service';
import { TaskTimeController } from './task-time.controller';
import { TaskTimersService } from './task-timers.service';
import { TaskTimesheetsService } from './task-timesheets.service';
import { TaskTimesheetHandler } from './events/task-timesheet.handler';
import { TaskRulesService } from './task-rules.service';
import { TaskRuleEngine } from './task-rule-engine.service';
import { TaskRuleHandler } from './events/task-rule.handler';
import { ApprovalsModule } from '../../core/approvals';
import { TaskApprovalsService } from './task-approvals.service';
import { TaskApprovalHandler } from './events/task-approval.handler';
import { TaskAudience } from './events/task-audience';
import { TenantsModule } from '../../core/tenants/tenants.module';
import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { TaskNotificationsHandler } from './events/task-notifications.handler';
import { TASK_CSV_QUEUE } from './jobs/task-csv.types';
import { TaskCollabService } from './task-collab.service';
import { TaskCsvService } from './task-csv.service';
import { TaskDetailService } from './task-detail.service';
import { TaskFieldsService } from './task-fields.service';
import { TaskPeopleService } from './task-people.service';
import { TaskProjectsService } from './task-projects.service';
import { TaskSettingsController } from './task-settings.controller';
import { TaskSprintsService } from './task-sprints.service';
import { TaskSharesService } from './task-shares.service';
import { TaskAccessService } from './task-access.service';
import { TaskChecklistService } from './task-checklist.service';
import { TaskRemindersService } from './task-reminders.service';
import { TaskRecurrencesService } from './task-recurrences.service';
import { TaskScheduleService } from './task-schedule.service';
import { TaskTemplatesService } from './task-templates.service';
import { TaskGroupingsService } from './task-groupings.service';
import { TaskMembersService } from './task-members.service';
import { TaskStatusesService } from './task-statuses.service';
import { TasksController } from './tasks.controller';
import { TasksService } from './tasks.service';

// The CSV and reminder consumers are registered by WorkerModule and run in the worker process.
@Module({
  imports: [
    NotificationsModule,
    ApprovalsModule,
    TenantsModule,
    DocumentsModule,
    LeaveModule,
    BullModule.registerQueue({ name: TASK_CSV_QUEUE }),
  ],
  // Settings routes come first so `/tasks/:id` does not capture `/tasks/projects`.
  controllers: [
    PublicTaskFormsController,
    TaskSettingsController,
    TaskTimeController,
    TasksController,
  ],
  providers: [
    TasksService,
    TaskDetailService,
    TaskProjectsService,
    TaskSprintsService,
    TaskStatusesService,
    TaskMembersService,
    TaskGroupingsService,
    TaskTemplatesService,
    TaskScheduleService,
    TaskRecurrencesService,
    TaskRemindersService,
    TaskChecklistService,
    TaskAccessService,
    TaskSharesService,
    TaskFieldsService,
    TaskCollabService,
    TaskCsvService,
    TaskPeopleService,
    TaskNotificationsHandler,
    TaskAudience,
    TaskApprovalsService,
    TaskApprovalHandler,
    TaskRulesService,
    TaskRuleEngine,
    TaskRuleHandler,
    TaskIntakeService,
    TaskFormsService,
    TaskRequestsService,
    TaskExportFiles,
    TaskExportSchedulesService,
    TaskKeyResultsService,
    TaskHintsService,
    TaskDocumentsService,
    TaskWorkloadService,
    TaskPlanService,
    TaskPortfoliosService,
    TaskBacklogService,
    TaskProjectUpdatesService,
    TaskReportsService,
    TaskTimersService,
    TaskTimesheetsService,
    TaskTimesheetHandler,
  ],
  exports: [
    TaskIntakeService,
    TaskRuleEngine,
    TasksService,
    TaskExportFiles,
    TaskExportSchedulesService,
  ],
})
export class TasksModule {}
