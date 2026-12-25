import { FieldCheckinsService } from './field-checkins.service';
import { Body, Delete, Get, HttpCode, Post, Query } from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { SharedAccess } from '../../core/common/decorators/shared-access.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { RosterService as PeopleRoster, UserLinksService } from '../people';
import { CaptureService } from './capture.service';
import {
  GeofenceDto,
  ImportPunchesDto,
  FieldCheckinDto,
  RangeListDto,
} from './dto/attendance.dto';
import { PunchesService } from './punches.service';

const OWN = "Acts only on the employee linked to the caller's login";

@TenantModuleController('attendance')
export class CaptureController {
  constructor(
    private readonly checkins: FieldCheckinsService,
    private readonly capture: CaptureService,
    private readonly punches: PunchesService,
    private readonly links: UserLinksService,
    private readonly people: PeopleRoster,
  ) {}

  /** For a screen at the door: the code people type to punch from there. */
  @Get('punch-code')
  @Permissions('attendance:punches:create')
  code(@CurrentTenant() t: TenantContext) {
    return this.capture.currentCode(t);
  }

  @Get('geofences')
  @Permissions('attendance:settings:read')
  fences(@CurrentTenant() t: TenantContext) {
    return this.capture.fences(t);
  }

  @Post('geofences')
  @Permissions('attendance:settings:update')
  addFence(@CurrentTenant() t: TenantContext, @Body() dto: GeofenceDto) {
    return this.capture.addFence(t, dto);
  }

  @Get('me/location-consent')
  @SharedAccess(OWN)
  async consent(@CurrentTenant() t: TenantContext) {
    const me = await this.links.self(t);
    return { consented: await this.capture.consented(t, me.id) };
  }

  @Post('me/location-consent')
  @HttpCode(200)
  @SharedAccess(OWN)
  async agree(@CurrentTenant() t: TenantContext) {
    const me = await this.links.self(t);
    return this.capture.setConsent(t, me.id, true);
  }

  @Delete('me/location-consent')
  @SharedAccess(OWN)
  async withdraw(@CurrentTenant() t: TenantContext) {
    const me = await this.links.self(t);
    return this.capture.setConsent(t, me.id, false);
  }

  @Get('me/field-checkins')
  @SharedAccess(OWN)
  async myCheckins(@CurrentTenant() t: TenantContext) {
    const me = await this.links.self(t);
    return this.checkins.mine(t, me.id);
  }

  @Post('me/field-checkins')
  @SharedAccess(OWN)
  async checkIn(
    @CurrentTenant() t: TenantContext,
    @Body() dto: FieldCheckinDto,
  ) {
    const me = await this.links.self(t);
    return this.checkins.add(t, me.id, dto);
  }

  @Get('field-checkins')
  @Permissions('attendance:locations:read')
  checkinList(@CurrentTenant() t: TenantContext, @Query() q: RangeListDto) {
    return this.checkins.list(t, q);
  }

  /**
   * Punches read off a biometric, face or card device by whatever collects them. Sending the same batch again adds
   * nothing. The caller signs in like anyone else; there is no device-only access.
   */
  @Post('punches/import')
  @HttpCode(200)
  @Permissions('attendance:punches:create')
  async import(
    @CurrentTenant() t: TenantContext,
    @Body() dto: ImportPunchesDto,
  ) {
    const ids = await this.people.idsByCode(
      t,
      dto.punches.map((p) => p.employeeCode),
    );
    return this.punches.import(t, dto.deviceId, dto.punches, ids);
  }
}
