import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../core/common/decorators/public.decorator';
import { taskFormLimits } from '../../core/config/task-form.config';
import { SubmitPublicFormDto } from './dto/form.dto';
import { TaskFormsService } from './task-forms.service';

/**
 * Request forms for people without an account. Public by sign-off: the secret link names one form, it can only
 * read that form and add to its queue, and every refusal looks the same.
 */
@Controller('public/task-forms')
export class PublicTaskFormsController {
  constructor(private readonly forms: TaskFormsService) {}

  @Get(':tenant/:token')
  @Public()
  @Throttle({ default: { limit: taskFormLimits().perMinute, ttl: 60_000 } })
  view(@Param('tenant') tenant: string, @Param('token') token: string) {
    return this.forms.publicView(tenant, token);
  }

  @Post(':tenant/:token')
  @Public()
  @Throttle({ default: { limit: taskFormLimits().perMinute, ttl: 60_000 } })
  submit(
    @Param('tenant') tenant: string,
    @Param('token') token: string,
    @Body() dto: SubmitPublicFormDto,
  ) {
    return this.forms.publicSubmit(tenant, token, dto);
  }
}
