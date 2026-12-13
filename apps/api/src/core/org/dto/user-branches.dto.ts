import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayUnique, IsArray, IsUUID } from 'class-validator';

/** The most branches one user can be assigned; a tenant's branches are read whole elsewhere, so this stays bounded. */
export const MAX_USER_BRANCHES = 500;

export class ReplaceUserBranchesDto {
  @ApiProperty({
    type: [String],
    description:
      'The branches the user is limited to. An empty list removes the limit.',
  })
  @IsArray()
  @ArrayMaxSize(MAX_USER_BRANCHES)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  branchIds!: string[];
}
