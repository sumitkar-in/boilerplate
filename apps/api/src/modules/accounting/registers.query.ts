import type { RegisterSide } from '@boilerplate/contracts';
import { sql, type SQL } from 'drizzle-orm';
import type { TaxHead } from './rules/returns/gstr';

export type RegisterFilter = {
  side: RegisterSide;
  from?: string;
  to?: string;
  partyId?: string;
  search?: string;
  /** Only credit notes, or only debit notes. */
  notesOnly?: boolean;
  /** Branch conditions on the voucher alias `v`. */
  branch?: SQL;
  heads: Record<string, TaxHead>;
};

const SIDES: Record<
  RegisterSide,
  { kinds: string[]; documents: string[]; direction: string }
> = {
  sales: {
    kinds: ['sales', 'credit_note'],
    documents: ['sales', 'sales_return'],
    direction: 'output',
  },
  purchase: {
    kinds: ['purchase', 'debit_note'],
    documents: ['purchase', 'purchase_return', 'expense'],
    direction: 'input',
  },
};

const list = (values: readonly string[]) =>
  sql.join(
    values.map((v) => sql`${v}`),
    sql`, `,
  );

/** Tax of one head on the source voucher; `other` is every component no head claims. */
function headSum(heads: RegisterFilter['heads'], head: TaxHead | 'other') {
  const codes = Object.keys(heads).filter(
    (c) => head === 'other' || heads[c] === head,
  );
  if (!codes.length) return sql`0`;
  const of = sql`lower(tl.component) IN (${list(codes)})`;
  return head === 'other'
    ? sql`COALESCE(sum(tl.amount_minor) FILTER (WHERE NOT ${of}), 0)`
    : sql`COALESCE(sum(tl.amount_minor) FILTER (WHERE ${of}), 0)`;
}

/**
 * One row for every posted voucher on one side of trade, read from what was posted. A reversal is its own
 * row on its own date with the amounts negated, and so are returns, so a period adds up like the ledgers.
 */
export function registerRows(f: RegisterFilter): SQL {
  const side = SIDES[f.side];
  const other = SIDES[f.side === 'sales' ? 'purchase' : 'sales'];
  const where: SQL[] = [
    sql`NOT v.is_closing`,
    // A voucher belongs here by its type, by its tax document, or (with neither) by the way its tax ran.
    sql`(vt.kind IN (${list(side.kinds)}) OR d.kind IN (${list(side.documents)}) OR (
      d.voucher_id IS NULL AND vt.kind NOT IN (${list([...side.kinds, ...other.kinds])})
      AND EXISTS (SELECT 1 FROM ac_tax_lines x WHERE x.voucher_id = src.id AND x.direction = ${side.direction})))`,
  ];
  if (f.notesOnly)
    where.push(
      sql`vt.kind = ${f.side === 'sales' ? 'credit_note' : 'debit_note'}`,
    );
  if (f.from) where.push(sql`v.voucher_date >= ${f.from}::date`);
  if (f.to) where.push(sql`v.voucher_date <= ${f.to}::date`);
  if (f.partyId) where.push(sql`p.id = ${f.partyId}::uuid`);
  if (f.branch) where.push(f.branch);
  if (f.search) {
    const like = `%${f.search.replace(/[\\%_]/g, '\\$&')}%`;
    where.push(
      sql`(v.number ILIKE ${like} OR v.reference ILIKE ${like} OR p.name ILIKE ${like} OR d.document_no ILIKE ${like})`,
    );
  }
  const signed = (amount: SQL) => sql`(k.sign * (${amount}))::bigint`;
  return sql`
    SELECT v.id AS "id", src.id AS "sourceId", v.voucher_date::text AS "date", v.number AS "number",
      COALESCE(d.document_no, src.number) AS "documentNo", src.reference AS "reference", vt.kind AS "kind",
      p.id AS "partyId", p.name AS "partyName", d.buyer_gstin AS "buyerGstin",
      d.place_of_supply AS "placeOfSupply", COALESCE(d.reverse_charge, false) AS "reverseCharge",
      v.currency AS "currency",
      ${signed(sql`COALESCE(it.taxable, v.total_minor - tax.own)`)} AS "value",
      ${signed(sql`tax.cgst`)} AS "cgst", ${signed(sql`tax.sgst`)} AS "sgst",
      ${signed(sql`tax.igst`)} AS "igst", ${signed(sql`tax.cess`)} AS "cess",
      ${signed(sql`tax.other`)} AS "otherTax",
      -- Tax the buyer assesses itself is in the voucher's debits but is not owed to the supplier.
      ${signed(sql`v.total_minor - CASE WHEN d.reverse_charge THEN tax.own ELSE 0 END`)} AS "total",
      CASE WHEN ${f.side} <> 'purchase' OR tax.own = 0 THEN NULL
        WHEN tax.blocked = 0 THEN 'eligible' WHEN tax.blocked = tax.own THEN 'blocked' ELSE 'partly' END AS "itc",
      CASE WHEN v.reversal_of_id IS NOT NULL THEN 'reversal'
        WHEN EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = v.id) THEN 'reversed'
        ELSE 'posted' END AS "status",
      bill.due AS "dueDate", bill.paid AS "paid", bill.outstanding AS "outstanding",
      orig.number AS "originalNumber", d.reason AS "reason"
    FROM ac_vouchers v
    JOIN ac_vouchers src ON src.id = COALESCE(v.reversal_of_id, v.id)
    JOIN ac_voucher_types vt ON vt.id = src.voucher_type_id
    LEFT JOIN ac_tax_documents d ON d.voucher_id = src.id
    LEFT JOIN ac_vouchers orig ON orig.id = d.original_voucher_id
    LEFT JOIN LATERAL (
      SELECT sum(taxable_minor) AS taxable FROM ac_tax_document_items i WHERE i.voucher_id = src.id
    ) it ON true
    LEFT JOIN LATERAL (
      SELECT ${headSum(f.heads, 'cgst')} AS cgst, ${headSum(f.heads, 'sgst')} AS sgst,
        ${headSum(f.heads, 'igst')} AS igst, ${headSum(f.heads, 'cess')} AS cess,
        ${headSum(f.heads, 'other')} AS other, COALESCE(sum(tl.amount_minor), 0) AS own,
        COALESCE(sum(tl.amount_minor) FILTER (WHERE tl.recoverable = 'blocked'), 0) AS blocked
      FROM ac_tax_lines tl WHERE tl.voucher_id = src.id AND tl.direction = ${side.direction}
    ) tax ON true
    LEFT JOIN LATERAL (
      SELECT min(b.due_date)::text AS due, (array_agg(b.party_id))[1] AS party,
        CASE WHEN v.reversal_of_id IS NULL
          AND NOT EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = v.id)
          THEN sum(ac_net_allocated_to_bill(b.id)) END::bigint AS paid,
        CASE WHEN v.reversal_of_id IS NULL
          AND NOT EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = v.id)
          THEN sum(b.amount_minor - ac_net_allocated_to_bill(b.id)) END::bigint AS outstanding
      FROM ac_bills b WHERE b.voucher_id = v.id
    ) bill ON true
    LEFT JOIN ac_parties p ON p.id = COALESCE(d.party_id, bill.party)
    CROSS JOIN LATERAL (
      SELECT (CASE WHEN v.reversal_of_id IS NULL THEN 1 ELSE -1 END)
        * (CASE WHEN vt.kind IN ('credit_note', 'debit_note') OR d.kind LIKE '%\_return' THEN -1 ELSE 1 END) AS sign
    ) k
    WHERE ${sql.join(where, sql` AND `)}`;
}
