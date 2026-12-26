import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export type TenantDashboardWidgetKey =
  'tenant' | 'role' | 'modules' | 'quickLinks' | 'activity' | 'tasks';

/** Bounds of the numeric settings, declared once. */
export const SETTINGS_LIMITS = {
  /** 0 switches the idle timer off. */
  sessionTimeoutMinutes: { min: 0, max: 1440 },
  retentionDays: { min: 1, max: 3650 },
  quickLinkLimit: { min: 1, max: 50 },
  shortText: 120,
  list: 50,
} as const;

const WIDGETS = [
  'tenant',
  'role',
  'modules',
  'quickLinks',
  'activity',
  'tasks',
] as const;

class GeneralSettingsDto {
  @IsOptional()
  @IsString()
  @MaxLength(SETTINGS_LIMITS.shortText)
  timezone?: string;
  @IsOptional()
  @IsString()
  @MaxLength(SETTINGS_LIMITS.shortText)
  locale?: string;
  @IsOptional()
  @IsString()
  @MaxLength(SETTINGS_LIMITS.shortText)
  dateFormat?: string;
  @IsOptional()
  @IsString()
  @MaxLength(SETTINGS_LIMITS.shortText)
  currency?: string;
  @IsOptional()
  @IsString()
  @MaxLength(SETTINGS_LIMITS.shortText)
  weekStartsOn?: string;
}

class DashboardSettingsDto {
  @IsOptional()
  @IsString()
  @MaxLength(SETTINGS_LIMITS.shortText)
  title?: string;
  @IsOptional()
  @IsString()
  @MaxLength(SETTINGS_LIMITS.shortText)
  subtitle?: string;
  @IsOptional()
  @IsString()
  @MaxLength(SETTINGS_LIMITS.shortText)
  defaultRange?: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(WIDGETS.length)
  @IsIn(WIDGETS, { each: true })
  widgets?: TenantDashboardWidgetKey[];
  @IsOptional()
  @IsInt()
  @Min(SETTINGS_LIMITS.quickLinkLimit.min)
  @Max(SETTINGS_LIMITS.quickLinkLimit.max)
  quickLinkLimit?: number;
}

class NavigationSettingsDto {
  @IsOptional() @IsBoolean() defaultCollapsed?: boolean;
  @IsOptional() @IsIn(['category', 'flat']) moduleGrouping?:
    'category' | 'flat';
  @IsOptional() @IsBoolean() showSearch?: boolean;
}

class NotificationSettingsDto {
  @IsOptional() @ValidateIf((_, v) => v !== '') @IsEmail() fromEmail?: string;
  @IsOptional()
  @IsString()
  @MaxLength(SETTINGS_LIMITS.shortText)
  digestFrequency?: string;
  @IsOptional() @IsBoolean() enableInApp?: boolean;
  @IsOptional() @IsBoolean() enableEmail?: boolean;
}

class SecuritySettingsDto {
  @IsOptional() @IsBoolean() requireTwoFactor?: boolean;
  @IsOptional()
  @IsInt()
  @Min(SETTINGS_LIMITS.sessionTimeoutMinutes.min)
  @Max(SETTINGS_LIMITS.sessionTimeoutMinutes.max)
  sessionTimeoutMinutes?: number;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(SETTINGS_LIMITS.list)
  @IsString({ each: true })
  @MaxLength(SETTINGS_LIMITS.shortText, { each: true })
  allowedDomains?: string[];
}

class IntegrationSettingsDto {
  @IsOptional()
  @ValidateIf((_, v) => v !== '')
  @IsUrl({ require_tld: false })
  webhookUrl?: string;
  @IsOptional()
  @ValidateIf((_, v) => v !== '')
  @IsEmail()
  supportEmail?: string;
  @IsOptional()
  @IsString()
  @MaxLength(SETTINGS_LIMITS.shortText)
  aiModel?: string;
}

class DataSettingsDto {
  @IsOptional()
  @IsInt()
  @Min(SETTINGS_LIMITS.retentionDays.min)
  @Max(SETTINGS_LIMITS.retentionDays.max)
  retentionDays?: number;
  @IsOptional()
  @IsString()
  @MaxLength(SETTINGS_LIMITS.shortText)
  exportFormat?: string;
}

export class TenantSettingsDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => GeneralSettingsDto)
  general?: GeneralSettingsDto;
  @IsOptional()
  @ValidateNested()
  @Type(() => DashboardSettingsDto)
  dashboard?: DashboardSettingsDto;
  @IsOptional()
  @ValidateNested()
  @Type(() => NavigationSettingsDto)
  navigation?: NavigationSettingsDto;
  @IsOptional()
  @ValidateNested()
  @Type(() => NotificationSettingsDto)
  notifications?: NotificationSettingsDto;
  @IsOptional()
  @ValidateNested()
  @Type(() => SecuritySettingsDto)
  security?: SecuritySettingsDto;
  @IsOptional()
  @ValidateNested()
  @Type(() => IntegrationSettingsDto)
  integrations?: IntegrationSettingsDto;
  @IsOptional()
  @ValidateNested()
  @Type(() => DataSettingsDto)
  data?: DataSettingsDto;
}

export type TenantSettingsPayload = TenantSettingsDto;

export class UpdateTenantSettingsDto {
  @ApiPropertyOptional({ example: 'Demo Inc.' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  companyName?: string;

  @ApiPropertyOptional({ example: '#35abc0' })
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  brandColor?: string;

  @ApiPropertyOptional({
    example: 'https://cdn.example.com/logo.svg',
    description:
      'Logo URL or data URL. File upload can be added later via storage.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  logoUrl?: string;

  @ApiPropertyOptional({
    description:
      'Tenant-level settings for dashboard, navigation, locale, notifications, security, integrations, and data retention.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => TenantSettingsDto)
  settings?: TenantSettingsDto;
}
