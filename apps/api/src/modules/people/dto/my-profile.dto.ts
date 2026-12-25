import { HR_BANK_KINDS, type HrBankKind } from '@boilerplate/contracts';
import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsString,
  MaxLength,
} from 'class-validator';

/** Bank kinds only: an employee may not rewrite their tax or national ids here. */
export class MyBankDto {
  @IsIn(HR_BANK_KINDS) kind!: HrBankKind;
  @IsString() @IsNotEmpty() @MaxLength(64) value!: string;
}

export class MyPhoneDto {
  @IsString() @IsNotEmpty() @MaxLength(32) phone!: string;
}

export class ShareDocumentDto {
  @IsBoolean() shared!: boolean;
}
