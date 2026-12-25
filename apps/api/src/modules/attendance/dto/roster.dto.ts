import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  isUUID,
  Max,
  MaxLength,
  Min,
  ValidateBy,
} from 'class-validator';

// One request plans at most this many people.
const MAX_PEOPLE = 500;
// The longest cycle: eight weeks.
const MAX_CYCLE = 56;

export class RotationDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(120) name!: string;
  @ApiProperty({ description: 'Shift ids in order; null is a day off' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_CYCLE)
  // A null entry is a day off, so each one is a shift id or nothing.
  @ValidateBy({
    name: 'shiftOrOff',
    validator: {
      validate: (v: unknown) =>
        Array.isArray(v) && v.every((x) => x === null || isUUID(x)),
      defaultMessage: () => 'pattern holds shift ids and nulls',
    },
  })
  pattern!: (string | null)[];
}

class RosterRangeDto {
  @ApiProperty()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_PEOPLE)
  @IsUUID(undefined, { each: true })
  employeeIds!: string[];
  @ApiProperty() @IsDateString({ strict: true }) from!: string;
  @ApiProperty() @IsDateString({ strict: true }) to!: string;
}

export class SetRosterDto extends RosterRangeDto {
  @ApiPropertyOptional({ description: 'Omit for a day off' })
  @IsOptional()
  @IsUUID()
  shiftId?: string;
}

export class GenerateRosterDto extends RosterRangeDto {
  @ApiProperty() @IsUUID() rotationId!: string;
  @ApiPropertyOptional({
    description: 'How far into the cycle each next person starts',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_CYCLE)
  stagger?: number;
}
