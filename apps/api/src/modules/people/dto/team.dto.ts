import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateTeamDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(128) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() leadEmployeeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
export class UpdateTeamDto extends PartialType(CreateTeamDto) {}

export class TeamMemberDto {
  @ApiProperty() @IsUUID() employeeId!: string;
  @ApiProperty() @IsDateString({ strict: true }) fromDate!: string;
}
export class EndTeamMemberDto {
  @ApiProperty() @IsDateString({ strict: true }) toDate!: string;
}
export class HeadcountQueryDto {
  @ApiPropertyOptional({ description: 'Months of history', default: 12 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(36)
  months: number = 12;
}
