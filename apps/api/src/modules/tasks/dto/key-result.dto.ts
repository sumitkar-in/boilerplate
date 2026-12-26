import { TASK_KEY_RESULT_LIMITS } from '@boilerplate/contracts';
import {
  IsNotEmpty,
  IsNumber,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Trim } from './trim';

const { value } = TASK_KEY_RESULT_LIMITS;

export class KeyResultDto {
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(TASK_KEY_RESULT_LIMITS.title)
  title!: string;

  @IsNumber()
  @Min(-value)
  @Max(value)
  start!: number;

  @IsNumber()
  @Min(-value)
  @Max(value)
  target!: number;

  @IsNumber()
  @Min(-value)
  @Max(value)
  current!: number;
}
