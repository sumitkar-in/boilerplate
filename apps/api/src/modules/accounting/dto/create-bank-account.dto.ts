import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  BANK_ACCOUNT_TYPES,
  type BankAccountType,
} from '@boilerplate/contracts';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { IsMoneyMinor } from '../../../core/money';
import {
  BANK_CODE_MAX,
  IFSC_PATTERN,
  LAST4_PATTERN,
} from '../domain/bank-account';

export class CreateBankAccountDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(BANK_CODE_MAX)
  code!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @ApiProperty({ enum: BANK_ACCOUNT_TYPES })
  @IsIn([...BANK_ACCOUNT_TYPES])
  accountType!: BankAccountType;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  bankName!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  bankBranch?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(IFSC_PATTERN, { message: 'ifsc must look like ABCD0123456' })
  ifsc?: string;

  @ApiProperty({ description: 'The last four digits of the account number.' })
  @Matches(LAST4_PATTERN, {
    message: 'accountLast4 must be exactly the last four digits',
  })
  accountLast4!: string;

  @ApiPropertyOptional({ description: 'Minor units.' })
  @IsOptional()
  @IsMoneyMinor()
  overdraftLimitMinor?: string;

  @ApiPropertyOptional({ description: 'Empty means every branch.' })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(500)
  @IsUUID(undefined, { each: true })
  branchIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
