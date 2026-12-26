import { HR_EXIT_KINDS, type HrExitKind } from '@boilerplate/contracts';
import { ApiProperty } from '@nestjs/swagger';
import {
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class ResignDto {
  @ApiProperty() @IsDateString({ strict: true }) lastWorkingDay!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) reason!: string;
}

export class RecordExitDto extends ResignDto {
  @ApiProperty() @IsUUID() employeeId!: string;
  @ApiProperty({ enum: HR_EXIT_KINDS })
  @IsIn(HR_EXIT_KINDS)
  kind!: HrExitKind;
}

export class ApproveExitDto {
  @ApiProperty({ description: 'May differ from the day asked for' })
  @IsDateString({ strict: true })
  lastWorkingDay!: string;
}

export class ClearanceDto {
  @ApiProperty() @IsString() @MaxLength(500) note!: string;
}

export class InterviewDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(10000) notes!: string;
}
