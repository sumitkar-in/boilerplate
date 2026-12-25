import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  HR_DOCUMENT_CATEGORIES,
  type HrDocumentCategory,
} from '@boilerplate/contracts';
import {
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class UploadDocumentDto {
  @ApiProperty({ enum: HR_DOCUMENT_CATEGORIES })
  @IsIn(HR_DOCUMENT_CATEGORIES)
  category!: HrDocumentCategory;

  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString({ strict: true })
  expiresOn?: string;
}

export class ExpiringDocumentsQueryDto {
  @ApiProperty({ description: 'Documents expiring on or before this date' })
  @IsDateString({ strict: true })
  by!: string;
}
