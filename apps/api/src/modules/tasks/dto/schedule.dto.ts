import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsUUID } from 'class-validator';

export class ScheduleQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  projectId?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsDateString()
  from!: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsDateString()
  to!: string;
}
