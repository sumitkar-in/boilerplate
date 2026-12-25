import type { HrEmploymentStatus } from '@boilerplate/contracts';
import {
  and,
  gt,
  isNotNull,
  isNull,
  lte,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { hrProfile } from './entities/hr';
import { hrSuspension } from './entities/hr-job-change';

/** The SQL form of `employmentStatus`, so a filtered list counts and pages correctly. */
export function statusWhere(
  status: 'active' | HrEmploymentStatus,
  today: string,
  seeSuspensions: boolean,
): SQL[] {
  const left = and(
    isNotNull(hrProfile.leavingDate),
    lte(hrProfile.leavingDate, today),
  )!;
  if (status === 'left') return [left];
  const employed = or(
    isNull(hrProfile.leavingDate),
    gt(hrProfile.leavingDate, today),
  )!;
  if (status === 'active') return [employed];
  const suspended = sql`exists (select 1 from ${hrSuspension} where ${hrSuspension.employeeId} = ${hrProfile.employeeId} and ${hrSuspension.fromDate} <= ${today} and (${hrSuspension.toDate} is null or ${hrSuspension.toDate} >= ${today}))`;
  if (status === 'suspended') return [employed, suspended];
  const working = seeSuspensions
    ? [employed, sql`not ${suspended}`]
    : [employed];
  if (status === 'notice')
    return [...working, isNotNull(hrProfile.leavingDate)];
  const staying = [...working, isNull(hrProfile.leavingDate)];
  const onTrial = and(
    isNotNull(hrProfile.probationEndDate),
    isNull(hrProfile.confirmationDate),
  )!;
  return status === 'probation'
    ? [...staying, onTrial]
    : [...staying, sql`not (${onTrial})`];
}
