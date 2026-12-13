import { Module } from '@nestjs/common';
import { AccrualCron } from './cron/accrual.cron';
import { LoansController } from './loans.controller';
import { LoansCoreModule } from './loans-core.module';

@Module({
  imports: [LoansCoreModule],
  controllers: [LoansController],
  providers: [
    // cron providers are registered below this line, one per generated job — see scripts/generators/generate-cron-job.js
    AccrualCron,
  ],
  exports: [LoansCoreModule],
})
export class LoansModule {}
