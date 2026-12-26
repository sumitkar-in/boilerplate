import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsIn } from 'class-validator';
import {
  TENANT_ROLE_KEYS,
  type TenantRole,
  EXTERNAL_GUEST_ROLE,
} from '@boilerplate/contracts';

export class InviteDto {
  @ApiProperty({ example: 'member@example.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({
    enum: [...TENANT_ROLE_KEYS, EXTERNAL_GUEST_ROLE],
    example: 'member',
  })
  @IsIn([...TENANT_ROLE_KEYS, EXTERNAL_GUEST_ROLE])
  role!: TenantRole | typeof EXTERNAL_GUEST_ROLE;
}
