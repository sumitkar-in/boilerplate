import { ConflictException } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { CurrencyCode, RoundingMode } from '../../core/money';
import type { PayLine, Rules } from './domain/engine';
import { serviceYears } from './domain/exit';
import { gratuityDue } from './domain/statutory';
import { prPayslip, prRun, prRunLine } from './entities/payroll';

export const GRATUITY_LINE = 'GRATUITY';

type Component = {
  code: string;
  statutory: string | null;
  expenseLedgerId: string | null;
  payableLedgerId: string | null;
};

/**
 * What a settlement does about gratuity. Eligible: the payment first clears what was accrued for this person and
 * the rest is cost. Not eligible: their accrual is reversed. Their own approved lines say what was accrued, never
 * the ledger, which holds everyone's.
 */
export async function exitGratuity(
  db: NodePgDatabase,
  input: {
    employeeId: string;
    joinedOn: string;
    leftOn: string;
    /** Death or disablement: no minimum service is asked for. */
    waived?: boolean;
    /** The full month's wage, not prorated for the last one. */
    wageMinor: bigint;
    currency: CurrencyCode;
    mode: RoundingMode;
    rules: Rules;
    accrual: Component;
    /** This settlement's own lines, which may accrue a part of the last month. */
    lines: PayLine[];
  },
): Promise<PayLine[]> {
  const { accrual, rules } = input;
  if (!rules.gratuity || !rules.gratuityExit)
    throw new ConflictException('Install the payroll rules first: gratuity');
  const paid = await db
    .select({ line: prRunLine, run: prRun })
    .from(prRunLine)
    .innerJoin(prPayslip, eq(prPayslip.id, prRunLine.payslipId))
    .innerJoin(prRun, eq(prRun.id, prPayslip.runId))
    .where(
      and(
        eq(prPayslip.employeeId, input.employeeId),
        inArray(prRun.status, ['approved', 'locked']),
      ),
    );
  const own = (code: string) => code === accrual.code;
  const accrued =
    paid.reduce((t, { line }) => {
      if (own(line.componentCode)) return t + line.amountMinor;
      return line.componentCode === GRATUITY_LINE &&
        line.expenseLedgerId === accrual.payableLedgerId
        ? t - line.amountMinor
        : t;
    }, 0n) +
    input.lines.reduce((t, l) => (own(l.code) ? t + l.amountMinor : t), 0n);

  const service = serviceYears(
    input.joinedOn,
    input.leftOn,
    rules.gratuityExit.roundUpAfterMonths,
  );
  // A settlement approved for this employment before the leaving date moved already paid some.
  const already = paid.reduce(
    (t, { line, run }) =>
      line.componentCode === GRATUITY_LINE &&
      run.kind === 'settlement' &&
      (run.leavingDate ?? '') >= input.joinedOn
        ? t + line.amountMinor
        : t,
    0n,
  );
  const entitled =
    !input.waived && service.completed < rules.gratuity.minYears
      ? 0n
      : gratuityDue(
          input.wageMinor,
          service.counted,
          // The amount has its own check of the minimum, waived with the rest.
          input.waived ? { ...rules.gratuity, minYears: 0 } : rules.gratuity,
          input.currency,
          input.mode,
        );
  const due = entitled > already ? entitled - already : 0n;
  const line = {
    source: 'one_off' as const,
    taxable: false,
    countsInGross: true,
  };
  if (due === 0n)
    return accrued
      ? [
          {
            ...line,
            code: accrual.code,
            name: 'Gratuity accrual reversed',
            kind: 'employer',
            amountMinor: -accrued,
            expenseLedgerId: accrual.expenseLedgerId,
            payableLedgerId: accrual.payableLedgerId,
          },
        ]
      : [];
  const cleared = accrued < 0n ? 0n : accrued < due ? accrued : due;
  const part = (amountMinor: bigint, expenseLedgerId: string | null) => ({
    ...line,
    code: GRATUITY_LINE,
    name: 'Gratuity',
    kind: 'earning' as const,
    amountMinor,
    expenseLedgerId,
    payableLedgerId: accrual.payableLedgerId,
  });
  const out: PayLine[] = [];
  if (cleared) out.push(part(cleared, accrual.payableLedgerId));
  if (due > cleared) out.push(part(due - cleared, accrual.expenseLedgerId));
  // More was accrued than is due: the rest is no longer owed.
  if (accrued > due)
    out.push({
      ...line,
      code: accrual.code,
      name: 'Gratuity accrual reversed',
      kind: 'employer',
      amountMinor: due - accrued,
      expenseLedgerId: accrual.expenseLedgerId,
      payableLedgerId: accrual.payableLedgerId,
    });
  return out;
}
