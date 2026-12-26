import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsTimeZone,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import {
  ATTENDANCE_DEVICE_KINDS,
  ATTENDANCE_DEVICE_LIMITS,
  type AttendanceDeviceKind,
} from '@boilerplate/contracts';

export class DeviceDto {
  @ApiProperty({ description: 'The serial number the terminal reports' })
  @Matches(/^[A-Za-z0-9._-]{1,40}$/, {
    message: 'serial may only hold letters, digits, dot, dash and underscore',
  })
  serial!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(120) name!: string;
  @ApiProperty({ enum: ATTENDANCE_DEVICE_KINDS })
  @IsIn(ATTENDANCE_DEVICE_KINDS)
  kind!: AttendanceDeviceKind;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiProperty({ example: 'Asia/Kolkata' }) @IsTimeZone() timeZone!: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class EnrolmentDto {
  @ApiPropertyOptional({
    description:
      'Leave out when the number means the same person on every device',
  })
  @IsOptional()
  @IsUUID()
  deviceId?: string;
  @ApiProperty({ description: 'User or card number on the terminal' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  deviceUser!: string;
  @ApiPropertyOptional({ description: 'Leave out to release the number' })
  @IsOptional()
  @IsUUID()
  employeeId?: string;
  @ApiProperty() @IsDateString({ strict: true }) fromDate!: string;
  @ApiPropertyOptional({
    description: 'When the person agreed; needed to enrol them',
  })
  @IsOptional()
  @IsDateString({ strict: true })
  consentedOn?: string;
}

export class DevicePushDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(40) serial!: string;
  @ApiProperty({ description: 'Log lines as the terminal sent them' })
  @IsString()
  @MaxLength(ATTENDANCE_DEVICE_LIMITS.pushBytes)
  log!: string;
}

export class DeviceImportDto {
  @ApiProperty() @IsUUID() deviceId!: string;
  @ApiProperty({ description: 'The exported log or CSV' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(ATTENDANCE_DEVICE_LIMITS.fileBytes)
  log!: string;
}
