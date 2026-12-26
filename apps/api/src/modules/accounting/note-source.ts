import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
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

/** Refuses notes that come to more than the document they correct, whoever posts them. */
export async function assertNotesWithin(
  tx: NodePgDatabase,
  originalVoucherId: string,
) {
  await lockOriginal(tx, originalVoucherId);
  const gross = sql<string>`COALESCE(sum(${acTaxDocumentItem.taxableMinor} + ${acTaxDocumentItem.taxMinor}), 0)::text`;
  const [original] = await tx
    .select({ gross })
    .from(acTaxDocumentItem)
    .where(eq(acTaxDocumentItem.voucherId, originalVoucherId));
  const [notes] = await tx
    .select({ gross })
    .from(acTaxDocumentItem)
    .innerJoin(
      acTaxDocument,
      eq(acTaxDocument.voucherId, acTaxDocumentItem.voucherId),
    )
    .where(liveNotes(originalVoucherId));
  if (BigInt(notes.gross) > BigInt(original.gross))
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
      .where(liveNotes(voucherId))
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
