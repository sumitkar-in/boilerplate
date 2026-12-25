import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

const given = () => ValidateIf((_, v) => v !== undefined);

export class SaveCrmSyncDto {
  @ApiPropertyOptional({
    description: 'A HubSpot service key or private app token.',
  })
  @given()
  @IsString()
  @Matches(/^\S{20,}$/)
  @MaxLength(500)
  token?: string;

  @ApiPropertyOptional()
  @given()
  @IsBoolean()
  isActive?: boolean;
}
