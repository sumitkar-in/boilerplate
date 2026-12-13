import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateBankAccountDto } from './create-bank-account.dto';

/** The code names the ledger and is fixed after creation. */
export class UpdateBankAccountDto extends PartialType(
  OmitType(CreateBankAccountDto, ['code'] as const),
) {}
