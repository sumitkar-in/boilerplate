import { Module } from '@nestjs/common';
import { AuthModule } from '../../core/auth/auth.module';
import { PdfModule } from '../../core/pdf';
import { TenantsModule } from '../../core/tenants/tenants.module';
import { UsersModule } from '../../core/users/users.module';
import { AssetsModule } from '../assets';
import { EmployeesModule } from '../employees';
import { NotificationsModule } from '../notifications/notifications.module';
import { PeopleModule } from '../people';
import { AccessService } from './access.service';
import {
  OnboardingAdminController,
  OnboardingDocumentsController,
} from './admin.controller';
import { OnboardingEventsModule } from './onboarding-events.module';
import { JourneysService } from './journeys.service';
import { LettersService } from './letters.service';
import { PoliciesService } from './policies.service';
import { ReviewsService } from './reviews.service';
import { OnboardingSelfController } from './self.controller';
import { SelfService } from './self.service';
import { TemplatesService } from './templates.service';

@Module({
  imports: [
    AuthModule,
    UsersModule,
    TenantsModule,
    PdfModule,
    AssetsModule,
    EmployeesModule,
    PeopleModule,
    NotificationsModule,
    OnboardingEventsModule,
  ],
  controllers: [
    OnboardingSelfController,
    OnboardingAdminController,
    OnboardingDocumentsController,
  ],
  providers: [
    AccessService,
    JourneysService,
    LettersService,
    PoliciesService,
    ReviewsService,
    SelfService,
    TemplatesService,
  ],
})
export class OnboardingModule {}
