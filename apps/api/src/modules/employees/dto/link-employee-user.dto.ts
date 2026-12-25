import { ApiProperty } from '@nestjs/swagger';
import { IsUUID, ValidateIf } from 'class-validator';

export class LinkEmployeeUserDto {
  @ApiProperty({ nullable: true, description: 'null removes the link' })
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  userId!: string | null;
}
