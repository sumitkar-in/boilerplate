import { Module } from '@nestjs/common';
import { EmployeesModule } from '../employees';
import { PeopleModule } from '../people';
import { GoalsController, MyGoalsController } from './goals.controller';
import { GoalsService } from './goals.service';

@Module({
  imports: [EmployeesModule, PeopleModule],
  controllers: [MyGoalsController, GoalsController],
  providers: [
    GoalsService,
    // cron providers are registered below this line, one per generated job — see scripts/generators/generate-cron-job.js
  ],
})
export class PerformanceModule {}
