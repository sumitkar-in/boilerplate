import {
  Body,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { DeviceImportService } from './device-import.service';
import { DeviceIntakeService } from './device-intake.service';
import { DevicesService } from './devices.service';
import {
  DeviceDto,
  DeviceImportDto,
  DevicePushDto,
  EnrolmentDto,
} from './dto/device.dto';

@TenantModuleController('attendance')
export class DevicesController {
  constructor(
    private readonly devices: DevicesService,
    private readonly intake: DeviceIntakeService,
    private readonly imports: DeviceImportService,
  ) {}

  @Get('devices')
  @Permissions('attendance:settings:read')
  list(@CurrentTenant() t: TenantContext) {
    return this.devices.list(t);
  }

  @Post('devices')
  @Permissions('attendance:settings:update')
  create(@CurrentTenant() t: TenantContext, @Body() dto: DeviceDto) {
    return this.devices.create(t, dto);
  }

  @Put('devices/:id')
  @Permissions('attendance:settings:update')
  update(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DeviceDto,
  ) {
    return this.devices.update(t, id, dto);
  }

  @Get('device-enrolments')
  @Permissions('attendance:settings:read')
  enrolments(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.devices.enrolments(t, q);
  }

  @Post('device-enrolments')
  @Permissions('attendance:settings:update')
  enrol(@CurrentTenant() t: TenantContext, @Body() dto: EnrolmentDto) {
    return this.devices.enrol(t, dto);
  }

  @Delete('device-enrolments/:id')
  @Permissions('attendance:settings:update')
  removeEnrolment(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.devices.removeEnrolment(t, id);
  }

  @Get('device-reads/waiting')
  @Permissions('attendance:settings:read')
  waiting(@CurrentTenant() t: TenantContext) {
    return this.devices.waiting(t);
  }

  /** Punches what was waiting for a number that has since been enrolled. */
  @Post('devices/:id/apply')
  @HttpCode(200)
  @Permissions('attendance:punches:create')
  async apply(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.intake.device(t, { id });
    return this.intake.apply(t, id);
  }

  /** For the collector on the company's network, signed in with an API key. */
  @Post('device-logs')
  @HttpCode(200)
  @Permissions('attendance:devices:create')
  push(@CurrentTenant() t: TenantContext, @Body() dto: DevicePushDto) {
    return this.intake.ingest(t, { serial: dto.serial }, dto.log);
  }

  @Post('device-imports')
  @Permissions('attendance:punches:create')
  import(@CurrentTenant() t: TenantContext, @Body() dto: DeviceImportDto) {
    return this.imports.start(t, dto);
  }

  @Get('device-imports/:jobId')
  @Permissions('attendance:punches:create')
  importStatus(
    @CurrentTenant() t: TenantContext,
    @Param('jobId') jobId: string,
  ) {
    return this.imports.status(t, jobId);
  }
}
