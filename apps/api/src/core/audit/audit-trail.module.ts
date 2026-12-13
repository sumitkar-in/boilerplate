import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { AuditLogService } from '../common/audit-log.service';
import { StorageModule } from '../storage/storage.module';
import { AuditExportService } from './audit-export.service';
import { AUDIT_EXPORT_QUEUE } from './audit-export.types';
import { AuditTrailController } from './audit-trail.controller';

/** The audit trail screens' API. The export's processor lives in the worker (worker.module.ts). */
@Module({
  imports: [
    StorageModule,
    BullModule.registerQueue({ name: AUDIT_EXPORT_QUEUE }),
  ],
  controllers: [AuditTrailController],
  providers: [AuditLogService, AuditExportService],
})
export class AuditTrailModule {}
