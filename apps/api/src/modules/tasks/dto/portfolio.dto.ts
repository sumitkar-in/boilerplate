import { TASK_PORTFOLIO_LIMITS } from '@boilerplate/contracts';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { Trim } from './trim';

export class SavePortfolioDto {
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(TASK_PORTFOLIO_LIMITS.name)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(TASK_PORTFOLIO_LIMITS.description)
  description?: string;

  @IsArray()
  @ArrayMaxSize(TASK_PORTFOLIO_LIMITS.projects)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  projectIds!: string[];
}
