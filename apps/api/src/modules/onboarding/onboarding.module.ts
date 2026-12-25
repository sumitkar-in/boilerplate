import { Module } from '@nestjs/common';
import { AuthModule } from '../../core/auth/auth.module';
import { PdfModule } from '../../core/pdf';
import { TenantsModule } from '../../core/tenants/tenants.module';
import { UsersModule } from '../../core/users/users.module';
import { CalendarModule } from '../calendar';
import { EmployeesModule } from '../employees';
import { PeopleModule } from '../people';
import { AccessService } from './access.service';
import {
  OnboardingAdminController,
  OnboardingDocumentsController,
} from './admin.controller';
import { OnboardingEventsModule } from './onboarding-events.module';
import { InductionService } from './induction.service';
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
    CalendarModule,
    UsersModule,
    TenantsModule,
    PdfModule,
    EmployeesModule,
    PeopleModule,
    OnboardingEventsModule,
  ],
  controllers: [
    OnboardingSelfController,
    OnboardingAdminController,
    OnboardingDocumentsController,
  ],
  providers: [
    AccessService,
    InductionService,
    JourneysService,
    LettersService,
    PoliciesService,
    ReviewsService,
    SelfService,
    TemplatesService,
  ],
})
export class OnboardingModule {}
