import {
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class AnnouncementDto {
  @IsString() @IsNotEmpty() @MaxLength(200) title!: string;
  @IsString() @IsNotEmpty() @MaxLength(4000) body!: string;
  @IsDateString({ strict: true }) publishOn!: string;
  /** The last day it shows. */
  @IsOptional() @IsDateString({ strict: true }) expireOn?: string;
  /** Omit for the whole company. */
  @IsOptional() @IsUUID() branchId?: string;
}
