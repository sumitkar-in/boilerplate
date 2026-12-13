import { applyDecorators } from '@nestjs/common';
import {
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

/** Validated only when sent; null is validated, so it cannot clear a required column. */
export const IfSent = () => ValidateIf((_, v) => v !== undefined);

export const Code = (max: number) =>
  applyDecorators(
    IsString(),
    Matches(/^[A-Za-z0-9][A-Za-z0-9_./-]*$/, {
      message:
        '$property must be letters, digits, dot, slash, dash or underscore',
    }),
    MaxLength(max),
  );

export const Name = (max: number) =>
  applyDecorators(IsString(), IsNotEmpty(), MaxLength(max));
