import {
  HELPDESK_PRIORITIES,
  type HelpdeskPriority,
} from '@boilerplate/contracts';
import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

/** Ten years of hours: beyond that a target means nothing. */
const MAX_HOURS = 87_600;

export class SlaTargetDto {
  @IsIn(HELPDESK_PRIORITIES) priority!: HelpdeskPriority;
  /** Omit to remove the target. */
  @IsOptional() @IsInt() @Min(1) @Max(MAX_HOURS) hours?: number;
}

export class SlaDto {
  @IsArray()
  @ArrayUnique((t: SlaTargetDto) => t.priority)
  @ValidateNested({ each: true })
  @Type(() => SlaTargetDto)
  targets!: SlaTargetDto[];
}
