import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';
import { IsMoneyMinor } from '../../../core/money';

export class UpiIntentDto {
  @ApiProperty()
  @IsUUID()
  modeId!: string;

  @ApiProperty()
  @IsMoneyMinor()
  amountMinor!: string;
}
