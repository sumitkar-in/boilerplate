import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { BILL_FIELD_TYPES, type BillFieldType } from '../entities/bill-field';

export class CreateBillFieldDto {
  @IsString() @MinLength(1) @MaxLength(60) label!: string;

  @IsIn(BILL_FIELD_TYPES) type!: BillFieldType;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  options?: string[];
}

export class UpdateBillFieldDto {
  @IsBoolean() isActive!: boolean;
}
