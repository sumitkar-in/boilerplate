import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class StopTimerDto {
  /** The day the work was done, as the person's own calendar has it. */
  @IsDateString()
  spentOn!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  billable?: boolean;
}

export class TimesheetWeekDto {
  /** Any day in the week. */
  @IsDateString()
  week!: string;
}
