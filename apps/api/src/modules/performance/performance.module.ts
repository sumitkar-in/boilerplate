import { Module } from '@nestjs/common';
import { EmployeesModule } from '../employees';
import { PeopleModule } from '../people';
import { GoalsController, MyGoalsController } from './goals.controller';
import { GoalsService } from './goals.service';
import { CyclesService } from './cycles.service';
import { PerformanceEventsModule } from './performance-events.module';
import { MyReviewsController, ReviewsController } from './reviews.controller';
import { ReviewsService } from './reviews.service';
import { TenantsModule } from '../../core/tenants/tenants.module';

@Module({
  imports: [
    EmployeesModule,
    PeopleModule,
    TenantsModule,
    PerformanceEventsModule,
  ],
  controllers: [
    MyGoalsController,
    GoalsController,
    MyReviewsController,
    ReviewsController,
  ],
  providers: [
    GoalsService,
    CyclesService,
    ReviewsService,
    // cron providers are registered below this line, one per generated job — see scripts/generators/generate-cron-job.js
  ],
})
export class PerformanceModule {}
