import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsInt,
  Max,
  Min,
} from 'class-validator';

export class SupplierRemindersDto {
  @ApiProperty()
  @IsBoolean()
  enabled!: boolean;

  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(10)
  @IsEmail({}, { each: true })
  recipients!: string[];

  @ApiProperty({ description: 'How many days before the due date.' })
  @IsInt()
  @Min(0)
  @Max(90)
  daysBefore!: number;
}
