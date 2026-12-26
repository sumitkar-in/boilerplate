import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { NOTE_REASONS, type NoteReason } from '@boilerplate/contracts';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { MAX_ITEMS } from '../domain/invoice';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class NoteItemDto {
  @ApiProperty({ description: 'The item of the original invoice or bill.' })
  @IsInt()
  @Min(1)
  itemNo!: number;

  @ApiProperty({ description: 'Value without tax, in minor units.' })
  @Matches(/^[1-9]\d{0,17}$/)
  amountMinor!: string;

  @ApiPropertyOptional({ example: '1.5' })
  @IsOptional()
  @Matches(/^\d{1,14}(\.\d{1,4})?$/)
  quantity?: string;
}

/** A credit note against a sales invoice, or a debit note against a purchase bill. */
export class CreateNoteDto {
  @ApiProperty()
  @IsUUID()
  originalVoucherId!: string;

  @ApiProperty({ example: '2026-06-10' })
  @IsISO8601({ strict: true })
  @Matches(DATE)
  date!: string;

  @ApiProperty({ enum: NOTE_REASONS })
  @IsIn(NOTE_REASONS)
  reason!: NoteReason;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  narration?: string;

  @ApiProperty()
  @IsString()
  @Matches(/^[A-Za-z0-9._:-]{8,100}$/)
  idempotencyKey!: string;

  @ApiProperty({ type: [NoteItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_ITEMS)
  @ValidateNested({ each: true })
  @Type(() => NoteItemDto)
  items!: NoteItemDto[];
}
