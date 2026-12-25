import { Module } from '@nestjs/common';
import { UsersModule } from '../../core/users/users.module';
import { EmployeesModule } from '../employees';
import { NotificationsModule } from '../notifications/notifications.module';
import { OnboardingNotificationsHandler } from './events/onboarding-notifications.handler';

/** The event side on its own, so the worker need not load the HTTP side. */
@Module({
  imports: [UsersModule, EmployeesModule, NotificationsModule],
  providers: [OnboardingNotificationsHandler],
})
export class OnboardingEventsModule {}
