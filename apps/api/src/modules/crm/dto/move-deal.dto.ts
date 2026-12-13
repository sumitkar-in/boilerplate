import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

export class MoveDealDto {
  @ApiProperty({ format: 'uuid', description: 'Target stage' })
  @IsUUID()
  stageId!: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Deal that will sit directly above the moved deal',
  })
  @IsOptional()
  @IsUUID()
  afterId?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Deal that will sit directly below the moved deal',
  })
  @IsOptional()
  @IsUUID()
  beforeId?: string;
}
