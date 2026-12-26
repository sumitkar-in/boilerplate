import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsISO8601,
  IsUUID,
  Matches,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Structural bounds, not business limits. */
const MAX_STAGES = 20;

export class ReceivableCareDto {
  @ApiProperty({
    nullable: true,
    description: 'One rate per ageing bucket, in basis points.',
  })
  @ValidateIf((_, v) => v !== null)
  @IsArray()
  @ArrayMaxSize(MAX_STAGES)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(10_000, { each: true })
  provisionRatesBp!: number[] | null;

  @ApiProperty({ nullable: true })
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  provisionExpenseLedgerId!: string | null;

  @ApiProperty({ nullable: true })
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  provisionLedgerId!: string | null;

  @ApiProperty({
    description: 'Days overdue at which to remind; empty is off.',
  })
  @IsArray()
  @ArrayMaxSize(MAX_STAGES)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  reminderDays!: number[];
}

export class ProvisionDto {
  @ApiProperty({ example: '2026-03-31' })
  @IsISO8601({ strict: true })
  @Matches(DATE)
  asOf!: string;
}
