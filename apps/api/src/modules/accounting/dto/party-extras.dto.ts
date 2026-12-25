import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class PartyAddressDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  label!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  address!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(16)
  postalCode?: string;
}

export class PartyGroupDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name!: string;
}

export class ProfileTypeDto {
  @ApiProperty({ enum: ['individual', 'business'] })
  @IsIn(['individual', 'business'])
  profileType!: 'individual' | 'business';
}

export class AssignGroupDto {
  @ApiProperty({ nullable: true, description: 'null takes the group away.' })
  @ValidateIf((_, v) => v !== null)
  @IsUUID()
  groupId!: string | null;
}
