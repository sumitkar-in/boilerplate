import { NotFoundException } from '@nestjs/common';
import type { SQL } from 'drizzle-orm';
import { inScope, type BranchScope } from '../../core/org';
import { scopeCondition } from '../accounting';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';

/** The extra list condition for a user limited to some branches (ADR 0092); empty when unrestricted. */
export function inBranches(column: AnyPgColumn, scope: BranchScope): SQL[] {
  const condition = scopeCondition(column, scope);
  return condition ? [condition] : [];
}

/** A document of another branch does not exist for a restricted user. */
export function assertVisible(
  scope: BranchScope,
  branchId: string | null,
  entity: string,
): void {
  if (!inScope(scope, branchId))
    throw new NotFoundException(`${entity} not found`);
}
