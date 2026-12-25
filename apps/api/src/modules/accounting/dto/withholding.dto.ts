import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class InstallWithholdingDto {
  @ApiProperty({ description: 'Liability ledger for tax deducted.' })
  @IsUUID()
  tdsLedgerId!: string;

  @ApiProperty({ description: 'Liability ledger for tax collected.' })
  @IsUUID()
  tcsLedgerId!: string;
}
