import { Body, Controller, HttpCode, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../core/common/decorators/public.decorator';
import { taskFormLimits } from '../../core/config/task-form.config';
import { PublicFormTokenDto, SubmitPublicFormDto } from './dto/form.dto';
import { TaskFormsService } from './task-forms.service';

/**
 * Request forms for people without an account. Public by sign-off: the secret link names one form, it can only
 * read that form and add to its queue, and every refusal looks the same.
 */
@Controller('public/task-forms')
export class PublicTaskFormsController {
  constructor(private readonly forms: TaskFormsService) {}

  @Post(':tenant/view')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: taskFormLimits().perMinute, ttl: 60_000 } })
  view(@Param('tenant') tenant: string, @Body() dto: PublicFormTokenDto) {
    return this.forms.publicView(tenant, dto.token);
  }

  @Post(':tenant/submit')
  @Public()
  @Throttle({ default: { limit: taskFormLimits().perMinute, ttl: 60_000 } })
  submit(@Param('tenant') tenant: string, @Body() dto: SubmitPublicFormDto) {
    return this.forms.publicSubmit(tenant, dto);
  }
}
