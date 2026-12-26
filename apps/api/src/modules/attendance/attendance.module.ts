import { FieldCheckinsService } from './field-checkins.service';
import { NotificationsModule } from '../notifications';
import { ShortageAlertsService } from './shortage-alerts.service';
import { UsersModule } from '../../core/users/users.module';
import { DeviceImportService } from './device-import.service';
import { DeviceIntakeService } from './device-intake.service';
import { DevicesController } from './devices.controller';
import { DevicesService } from './devices.service';
import { DEVICE_IMPORT_QUEUE } from './jobs/device-import.types';
import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { TenantsModule } from '../../core/tenants/tenants.module';
import { EmployeesModule } from '../employees/employees.module';
import { LeaveModule } from '../leave';
import { PeopleModule } from '../people';
import { AttendanceApprovalOutcome } from './approval-outcome';
import { ATTENDANCE_DAYS_QUEUE } from './cron/attendance-days.cron';
import { AttendanceLocksService } from './locks.service';
import { PeriodsController } from './periods.controller';
import { AttendancePeriodsService } from './periods.service';
import { CaptureController } from './capture.controller';
import { CaptureService } from './capture.service';
import { ReportsController } from './reports.controller';
import { AttendanceReportsService } from './reports.service';
import { AttendanceDayOff } from './day-off';
import { RosterController } from './roster.controller';
import { ShiftRosterService } from './roster.service';
import { RequestsController } from './requests.controller';
import { AttendanceRequestsService } from './requests.service';
import { DaysController } from './days.controller';
import { AttendanceDaysService } from './days.service';
import { PunchesService } from './punches.service';
import { AttendanceSettingsService } from './settings.service';
import { ShiftsController } from './shifts.controller';
import { ShiftsService } from './shifts.service';

/** Needs People (who works) and Leave (the holiday calendar and approved leave). */
@Module({
  imports: [
    UsersModule,
    NotificationsModule,
    EmployeesModule,
    PeopleModule,
    LeaveModule,
    TenantsModule,
    BullModule.registerQueue(
      { name: ATTENDANCE_DAYS_QUEUE },
      { name: DEVICE_IMPORT_QUEUE },
    ),
  ],
  controllers: [
    ShiftsController,
    DaysController,
    RequestsController,
    PeriodsController,
    CaptureController,
    ReportsController,
    RosterController,
    DevicesController,
  ],
  providers: [
    ShiftsService,
    AttendanceSettingsService,
    ShortageAlertsService,
    AttendanceDaysService,
    PunchesService,
    DevicesService,
    DeviceIntakeService,
    DeviceImportService,
    AttendanceReportsService,
    CaptureService,
    FieldCheckinsService,
    ShiftRosterService,
    AttendanceDayOff,
    AttendanceLocksService,
    AttendancePeriodsService,
    AttendanceRequestsService,
    AttendanceApprovalOutcome,
    // cron providers are registered below this line, one per generated job — see scripts/generators/generate-cron-job.js
  ],
  exports: [
    DeviceIntakeService,
    ShiftsService,
    AttendanceDaysService,
    AttendancePeriodsService,
    CaptureService,
    ShortageAlertsService,
  ],
})
export class AttendanceModule {}
