import { Module } from '@nestjs/common';
import { EmployeesModule } from '../employees';
import { NotificationsModule } from '../notifications';
import { VisitorHostService } from './visitor-host.service';
import { VisitorController } from './visitors.controller';
import { VisitorService } from './visitors.service';

@Module({
  imports: [EmployeesModule, NotificationsModule],
  controllers: [VisitorController],
  providers: [VisitorService, VisitorHostService],
  exports: [VisitorService],
})
export class VisitorModule {}
