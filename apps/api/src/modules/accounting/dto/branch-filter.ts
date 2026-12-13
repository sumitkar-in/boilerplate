import { applyDecorators } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, Matches } from 'class-validator';

/** The `branchId` filter value for vouchers that have no branch. */
export const BRANCH_NONE = 'none';

const UUID =
  '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';

/** Optional `branchId` query parameter: a branch id, or "none" for vouchers without a branch. Omit for all branches. */
export const BranchFilter = () =>
  applyDecorators(
    ApiPropertyOptional({
      description:
        'Only vouchers of this branch, or "none" for those without a branch. Omit for all branches.',
    }),
    IsOptional(),
    Matches(new RegExp(`^(${BRANCH_NONE}|${UUID})$`), {
      message: 'branchId must be a branch id or "none"',
    }),
  );
