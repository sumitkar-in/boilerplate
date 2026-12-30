import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { acTaxDocument, acTaxDocumentItem, acTaxLine } from './entities/tax';
import { acVoucher } from './entities/voucher';

/** Holds other notes on the same document back until this transaction ends. */
export const lockOriginal = (tx: NodePgDatabase, voucherId: string) =>
  tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtext(${`ac-note:${voucherId}`}))`,
  );

/** The notes against a document that have not been reversed. */
export const liveNotes = (voucherId: string) =>
  and(
    eq(acTaxDocument.originalVoucherId, voucherId),
    sql`NOT EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = ${acTaxDocument.voucherId})`,
  );

/** Those that take back from the document; a debit note that adds to an invoice is not one. */
const takingBack = (voucherId: string) =>
  and(liveNotes(voucherId), ne(acTaxDocument.kind, 'sales'));

/** Refuses a debit note that could not add to the invoice it names. */
export async function assertCanAddTo(
  db: Pick<NodePgDatabase, 'select'>,
  invoiceId: string,
  note: { partyId: string; date: string },
) {
  const [found] = await db
    .select({
      kind: acTaxDocument.kind,
      partyId: acTaxDocument.partyId,
      adds: acTaxDocument.originalVoucherId,
      date: acVoucher.voucherDate,
      reversed: sql<boolean>`EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = ${acVoucher.id})`,
    })
    .from(acVoucher)
    .innerJoin(acTaxDocument, eq(acTaxDocument.voucherId, acVoucher.id))
    .where(eq(acVoucher.id, invoiceId));
  if (!found || found.kind !== 'sales' || found.adds)
    throw new BadRequestException(
      'A debit note can only add to a sales invoice',
    );
  if (found.partyId !== note.partyId)
    throw new BadRequestException('That invoice belongs to another customer');
  if (found.reversed)
    throw new ConflictException('That invoice has been reversed');
  if (note.date < found.date)
    throw new BadRequestException(
      'A note cannot be dated before the document it corrects',
    );
}

/** A document with notes against it cannot be reversed from under them. */
export async function assertNoLiveNotes(tx: NodePgDatabase, voucherId: string) {
  await lockOriginal(tx, voucherId);
  const [note] = await tx
    .select({ id: acTaxDocument.voucherId })
    .from(acTaxDocument)
    .where(liveNotes(voucherId))
    .limit(1);
  if (note)
    throw new ConflictException(
      'Reverse the credit or debit notes against this document first',
    );
}

/** Refuses notes that come to more than the document they correct, whoever posts them. */
export async function assertNotesWithin(
  tx: NodePgDatabase,
  originalVoucherId: string,
) {
  await lockOriginal(tx, originalVoucherId);
  const gross = sql<string>`COALESCE(sum(${acTaxDocumentItem.taxableMinor} + ${acTaxDocumentItem.taxMinor}), 0)::text`;
  const [recorded] = await tx
    .select({ gross, items: sql<number>`count(*)::int` })
    .from(acTaxDocumentItem)
    .where(eq(acTaxDocumentItem.voucherId, originalVoucherId));
  // A voucher posted before tax details were recorded has no items: it is capped by its own total.
  const [voucher] = await tx
    .select({ total: acVoucher.totalMinor })
    .from(acVoucher)
    .where(eq(acVoucher.id, originalVoucherId));
  const cap = recorded.items ? BigInt(recorded.gross) : voucher.total;
  const [notes] = await tx
    .select({ gross })
    .from(acTaxDocumentItem)
    .innerJoin(
      acTaxDocument,
      eq(acTaxDocument.voucherId, acTaxDocumentItem.voucherId),
    )
    .where(takingBack(originalVoucherId));
  if (BigInt(notes.gross) > cap)
    throw new ConflictException(
      'The notes against this document would come to more than the document',
    );
}

/** An invoice or bill that a note may correct, with what has been taken back from each item. */
export async function noteSource(tx: NodePgDatabase, voucherId: string) {
  const [found] = await tx
    .select({
      voucher: acVoucher,
      document: acTaxDocument,
      reversed: sql<boolean>`EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = ${acVoucher.id})`,
    })
    .from(acVoucher)
    .leftJoin(acTaxDocument, eq(acTaxDocument.voucherId, acVoucher.id))
    .where(eq(acVoucher.id, voucherId));
  if (!found) throw new NotFoundException('Invoice or bill not found');
  const { voucher, document, reversed } = found;
  if (document?.kind !== 'sales' && document?.kind !== 'purchase')
    throw new BadRequestException(
      'A note can only correct a sales invoice or a purchase bill',
    );
  if (reversed) throw new ConflictException('This document has been reversed');
  // Retail tracks what has come back on its own bills; a note from here would not be counted there.
  if (voucher.sourceType?.startsWith('retail'))
    throw new ConflictException('Return a retail bill in Retail');
  const items = await tx
    .select()
    .from(acTaxDocumentItem)
    .where(eq(acTaxDocumentItem.voucherId, voucherId))
    .orderBy(asc(acTaxDocumentItem.itemNo));
  const taxLines = await tx
    .select()
    .from(acTaxLine)
    .where(eq(acTaxLine.voucherId, voucherId));
  const notes = (
    await tx
      .select({ id: acTaxDocument.voucherId })
      .from(acTaxDocument)
      .where(takingBack(voucherId))
  ).map((n) => n.id);
  const takenItems = notes.length
    ? await tx
        .select()
        .from(acTaxDocumentItem)
        .where(inArray(acTaxDocumentItem.voucherId, notes))
    : [];
  const taken = new Map<number, bigint>();
  for (const i of takenItems)
    if (i.originalItemNo !== null)
      taken.set(
        i.originalItemNo,
        (taken.get(i.originalItemNo) ?? 0n) + i.taxableMinor,
      );
  return { voucher, document, items, taxLines, taken };
}
