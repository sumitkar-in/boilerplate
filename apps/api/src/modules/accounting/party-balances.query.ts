import type { PartySide } from '@boilerplate/contracts';
import { sql, type SQL } from 'drizzle-orm';

export type BalanceFilter = {
  side: PartySide;
  asOf: string;
  partyId?: string;
  search?: string;
  /** Branch condition on the voucher alias `v`. */
  branch?: SQL;
};

const all = (conditions: (SQL | undefined)[]) =>
  sql.join(
    conditions.filter((c): c is SQL => Boolean(c)),
    sql` AND `,
  );

const likeOf = (search: string) => `%${search.replace(/[\\%_]/g, '\\$&')}%`;

/** True of a voucher `v` that stood on a date: dated by then and not reversed by then. */
const standing = (asOf: string) => sql`v.voucher_date <= ${asOf}::date
  AND v.reversal_of_id IS NULL AND NOT EXISTS (
    SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = v.id AND r.voucher_date <= ${asOf}::date)`;

/** What is left of bill `b` on a date: only allocations dated by then count. */
export const billLeft = (asOf: string) => sql`(b.amount_minor - COALESCE((
  SELECT sum(CASE WHEN a.reversal_of_id IS NULL THEN a.amount_minor ELSE -a.amount_minor END)
  FROM ac_bill_allocations a WHERE a.bill_id = b.id AND a.allocated_on <= ${asOf}::date), 0))`;

/**
 * One row a party: open bills, receipts or payments not yet set against a bill, everything else on the party's
 * ledger, and the ledger balance. The first two and the third always add up to the balance.
 */
export function partyBalanceRows(f: BalanceFilter): SQL {
  const receivable = f.side === 'receivable';
  const ledger = receivable
    ? sql`p.receivable_ledger_id`
    : sql`p.payable_ledger_id`;
  const settling = receivable ? sql`l.credit_minor` : sql`l.debit_minor`;
  const net = receivable
    ? sql`l.debit_minor - l.credit_minor`
    : sql`l.credit_minor - l.debit_minor`;
  const parties = all([
    sql`${ledger} IS NOT NULL`,
    f.partyId ? sql`p.id = ${f.partyId}::uuid` : undefined,
    f.search
      ? sql`(p.code ILIKE ${likeOf(f.search)} OR p.name ILIKE ${likeOf(f.search)})`
      : undefined,
  ]);
  return sql`
    SELECT p.id AS "partyId", p.code AS "partyCode", p.name AS "partyName", ${ledger} AS "ledgerId",
      bills.open::bigint AS "bills", bills.overdue::bigint AS "overdue", bills.oldest AS "oldestDueDate",
      un.amount::bigint AS "unapplied",
      (bal.amount - bills.open + un.amount)::bigint AS "other", bal.amount::bigint AS "balance"
    FROM ac_parties p
    CROSS JOIN LATERAL (
      SELECT COALESCE(sum(x.left), 0) AS open,
        COALESCE(sum(x.left) FILTER (WHERE x.due < ${f.asOf}::date), 0) AS overdue,
        (min(x.due) FILTER (WHERE x.left > 0))::text AS oldest
      FROM (
        SELECT ${billLeft(f.asOf)} AS left, b.due_date AS due
        FROM ac_bills b JOIN ac_vouchers v ON v.id = b.voucher_id
        WHERE ${all([sql`b.party_id = p.id`, sql`b.direction = ${f.side}`, sql`b.bill_date <= ${f.asOf}::date`, standing(f.asOf), f.branch])}
      ) x
    ) bills
    CROSS JOIN LATERAL (
      SELECT COALESCE(sum(${settling} - COALESCE((
        SELECT sum(CASE WHEN a.reversal_of_id IS NULL THEN a.amount_minor ELSE -a.amount_minor END)
        FROM ac_bill_allocations a WHERE a.settlement_voucher_id = l.voucher_id
          AND a.settlement_line_no = l.line_no AND a.allocated_on <= ${f.asOf}::date), 0)), 0) AS amount
      FROM ac_voucher_lines l JOIN ac_vouchers v ON v.id = l.voucher_id
      WHERE ${all([sql`l.ledger_id = ${ledger}`, sql`${settling} > 0`, standing(f.asOf), f.branch])}
    ) un
    CROSS JOIN LATERAL (
      SELECT COALESCE(sum(${net}), 0) AS amount
      FROM ac_voucher_lines l JOIN ac_vouchers v ON v.id = l.voucher_id
      WHERE ${all([sql`l.ledger_id = ${ledger}`, sql`v.voucher_date <= ${f.asOf}::date`, f.branch])}
    ) bal
    WHERE ${parties}
      AND (bills.open <> 0 OR un.amount <> 0 OR bal.amount <> 0)`;
}

/** Open bills on a date, and what each had open on a second date. */
export function openBillRows(f: BalanceFilter & { compareTo?: string }): SQL {
  const at = (date: string) => sql`(CASE WHEN b.bill_date <= ${date}::date
    AND EXISTS (SELECT 1 FROM ac_vouchers v WHERE v.id = b.voucher_id AND ${standing(date)})
    THEN ${billLeft(date)} ELSE 0 END)::bigint`;
  const compared = f.compareTo ? at(f.compareTo) : sql`NULL::bigint`;
  return sql`
    SELECT * FROM (
      SELECT b.id AS "billId", b.voucher_id AS "voucherId", b.bill_no AS "billNo", b.bill_date::text AS "billDate",
        b.due_date::text AS "dueDate", b.currency AS "currency", p.id AS "partyId", p.code AS "partyCode",
        p.name AS "partyName", b.amount_minor AS "amount", ${at(f.asOf)} AS "outstanding",
        ${compared} AS "compared"
      FROM ac_bills b
      JOIN ac_parties p ON p.id = b.party_id
      JOIN ac_vouchers v ON v.id = b.voucher_id
      WHERE ${all([
        sql`b.direction = ${f.side}`,
        f.partyId ? sql`p.id = ${f.partyId}::uuid` : undefined,
        f.search
          ? sql`(b.bill_no ILIKE ${likeOf(f.search)} OR p.code ILIKE ${likeOf(f.search)} OR p.name ILIKE ${likeOf(f.search)})`
          : undefined,
        f.branch,
      ])}
    ) x WHERE x."outstanding" > 0 OR COALESCE(x."compared", 0) > 0`;
}
