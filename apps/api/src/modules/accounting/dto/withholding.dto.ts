import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsUUID } from 'class-validator';

export class InstallWithholdingDto {
  @ApiProperty({ description: 'Liability ledger for tax deducted.' })
  @IsUUID()
  tdsLedgerId!: string;

  @ApiProperty({ description: 'Liability ledger for tax collected.' })
  @IsUUID()
  tcsLedgerId!: string;
}

export class LastSectionQueryDto {
  @ApiProperty()
  @IsUUID()
  partyId!: string;

  @ApiProperty({ enum: ['tds', 'tcs'] })
  @IsIn(['tds', 'tcs'])
  kind!: 'tds' | 'tcs';
}
