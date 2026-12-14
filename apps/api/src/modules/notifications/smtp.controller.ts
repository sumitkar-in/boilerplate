import { Body, Delete, Get, HttpCode, Post, Put } from '@nestjs/common';
import { ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmailAdapterFactory } from './adapters/email-adapter.factory';
import { TestSmtpDto, UpdateSmtpConfigDto } from './dto/smtp-config.dto';
import { SmtpConfigService } from './smtp-config.service';

const TEST_SUBJECT = 'SMTP test message';
const TEST_BODY =
  'This message confirms that your organisation can send email through this mail server.';

@TenantModuleController('notifications', 'notifications/smtp')
export class SmtpController {
  constructor(
    private readonly smtp: SmtpConfigService,
    private readonly factory: EmailAdapterFactory,
  ) {}

  @Get()
  @Permissions('tenant:settings:read')
  @ApiOkResponse({
    description:
      'The tenant SMTP settings, without the password; null when none are saved.',
  })
  get(@CurrentTenant() tenant: TenantContext) {
    return this.smtp.get(tenant);
  }

  @Put()
  @Permissions('tenant:settings:update')
  @ApiOkResponse({
    description: 'Saves the tenant SMTP settings. The password is write-only.',
  })
  save(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: UpdateSmtpConfigDto,
  ) {
    return this.smtp.save(tenant, dto);
  }

  @Delete()
  @HttpCode(204)
  @Permissions('tenant:settings:update')
  async remove(@CurrentTenant() tenant: TenantContext) {
    await this.smtp.remove(tenant);
  }

  /** Sends one message through the saved settings, on or off, so they can be tried before they are switched on. */
  @Post('test')
  @Permissions('tenant:settings:update')
  @ApiOkResponse({
    description: 'Sends a test message through the saved SMTP settings.',
  })
  async test(@CurrentTenant() tenant: TenantContext, @Body() dto: TestSmtpDto) {
    const adapter = await this.smtp.testAdapter(tenant);
    try {
      const result = await adapter.send({
        to: dto.to,
        subject: TEST_SUBJECT,
        text: TEST_BODY,
      });
      return { ok: true, via: result.via };
    } catch (e) {
      return {
        ok: false,
        error: e instanceof Error ? e.message : 'Could not send',
      };
    }
  }
}
