import { Module } from '@nestjs/common';
import { ReviewApprovalService } from './review-approval.service';

/** The event side on its own, so the worker need not load the HTTP side. */
@Module({ providers: [ReviewApprovalService] })
export class PerformanceEventsModule {}
