import { Module } from '@nestjs/common';
import { TenantsModule } from '../../core/tenants/tenants.module';
import { EmployeesModule } from '../employees/employees.module';
import { LeaveModule } from '../leave';
import { PeopleModule } from '../people';
import { ShiftsController } from './shifts.controller';
import { ShiftsService } from './shifts.service';

/** Needs People (who works) and Leave (the holiday calendar and approved leave). */
@Module({
  imports: [EmployeesModule, PeopleModule, LeaveModule, TenantsModule],
  controllers: [ShiftsController],
  providers: [
    ShiftsService,
    // cron providers are registered below this line, one per generated job — see scripts/generators/generate-cron-job.js
  ],
  exports: [ShiftsService],
})
export class AttendanceModule {}
