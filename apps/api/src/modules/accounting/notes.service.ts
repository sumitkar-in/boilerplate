import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { and, asc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { allocate, currency, money } from '../../core/money';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AllocationsService } from './allocations.service';
import {
  InvoiceRuleError,
  purchaseReturnLines,
  salesReturnLines,
  type ItemInput,
} from './domain/invoice';
import { noteTax, NoteRuleError } from './domain/note';
import type { DraftLine, TaxLineDraft } from './domain/voucher';
import type { CreateNoteDto } from './dto/note.dto';
import { acLineCostCentre } from './entities/cost-centre';
import { acSystemLedger } from './entities/settings-maps';
import { acTaxDocument } from './entities/tax';
import { acVoucher } from './entities/voucher';
import { acVoucherType } from './entities/voucher-type';
import { lockOriginal, noteSource } from './note-source';
import { PostingService } from './posting.service';

type Source = Awaited<ReturnType<typeof noteSource>>;

/** One entry a ledger, leaving out what comes to nothing. */
function byLedger(lines: readonly TaxLineDraft[]): ItemInput[] {
  const sums = new Map<string, bigint>();
  for (const l of lines)
    sums.set(l.ledgerId, (sums.get(l.ledgerId) ?? 0n) + l.amountMinor);
  return [...sums]
    .filter(([, minor]) => minor > 0n)
    .map(([ledgerId, minor]) => ({ ledgerId, minor }));
}

/** The note's amount shared between cost centres as the original line was. */
function splitLike(
  original: ReadonlyArray<{ costCentreId: string; amountMinor: bigint }>,
  amount: bigint,
  code: string,
) {
  if (!original.length) return undefined;
  return allocate(
    money(amount, currency(code)),
    original.map((s) => s.amountMinor),
  )
    .map((share, i) => ({
      costCentreId: original[i].costCentreId,
      minor: share.minor,
    }))
    .filter((s) => s.minor > 0n);
}

/**
 * Under reverse charge the buyer owes the tax itself, on lines that are not recorded as tax lines: they are the
 * credits ahead of the supplier's. The note debits them back in the same proportion, adding up to its tax.
 */
function selfAssessed(
  original: ReadonlyArray<{
    lineNo: number;
    ledgerId: string;
    creditMinor: bigint;
  }>,
  partyLineNo: number,
  tax: readonly ItemInput[],
  code: string,
): ItemInput[] {
  const owed = original.filter(
    (l) => l.lineNo < partyLineNo && l.creditMinor > 0n,
  );
  const total = tax.reduce((s, t) => s + t.minor, 0n);
  if (!owed.length || total === 0n) return [];
  return allocate(
    money(total, currency(code)),
    owed.map((l) => l.creditMinor),
  )
    .map((share, i) => ({ ledgerId: owed[i].ledgerId, minor: share.minor }))
    .filter((l) => l.minor > 0n);
}

/**
 * Credit and debit notes against one invoice or bill. The tax is the original's, the party and branch are the
 * original's, and whatever is still owed on the original is settled by the note as it is posted.
 */
@Injectable()
export class NotesService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly posting: PostingService,
    private readonly allocations: AllocationsService,
    private readonly access: BranchAccessService,
  ) {}

  /** What is left on each item of an invoice or bill. */
  async returnable(tenant: TenantContext, voucherId: string) {
    const source = await this.tenantDb.withTenantDb(tenant, (db) =>
      noteSource(db, voucherId),
    );
    await this.access.assertCanPost(
      tenant,
      source.voucher.branchId ?? undefined,
    );
    return {
      voucherId,
      noteKind:
        source.document.kind === 'sales'
          ? ('credit_note' as const)
          : ('debit_note' as const),
      number: source.document.documentNo,
      date: source.voucher.voucherDate,
      currency: source.voucher.currency,
      items: source.items.map((i) => ({
        itemNo: i.itemNo,
        hsnCode: i.hsnCode,
        quantity: i.quantity,
        rateBp: i.rateBp,
        taxableMinor: i.taxableMinor.toString(),
        leftMinor: (
          i.taxableMinor - (source.taken.get(i.itemNo) ?? 0n)
        ).toString(),
      })),
    };
  }

  async create(tenant: TenantContext, dto: CreateNoteDto) {
    const branch = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [v] = await db
        .select({ branchId: acVoucher.branchId })
        .from(acVoucher)
        .where(eq(acVoucher.id, dto.originalVoucherId));
      return v?.branchId ?? undefined;
    });
    await this.access.assertCanPost(tenant, branch);
    const { result, ...note } = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await lockOriginal(tx, dto.originalVoucherId);
        const prior = await this.replay(tx, dto);
        if (prior) return { ...prior, replayed: true, result: null };
        return { ...(await this.post(tenant, tx, dto)), replayed: false };
      }),
    );
    if (result) await this.posting.auditPosted(tenant, result);
    return note;
  }

  /** Posts inside the caller's transaction, for a note that was approved first. */
  async postWithin(
    tenant: TenantContext,
    tx: NodePgDatabase,
    dto: CreateNoteDto,
    source?: { type: string; id: string },
  ) {
    await lockOriginal(tx, dto.originalVoucherId);
    return this.post(tenant, tx, dto, source);
  }

  /** What kind of note a document takes, and the branch it belongs to. */
  async kindOf(tenant: TenantContext, voucherId: string) {
    const found = await this.tenantDb.withTenantDb(tenant, (db) =>
      noteSource(db, voucherId),
    );
    return found.document.kind === 'sales'
      ? ('credit_note' as const)
      : ('debit_note' as const);
  }

  private async replay(tx: NodePgDatabase, dto: CreateNoteDto) {
    const [found] = await tx
      .select({
        id: acVoucher.id,
        number: acVoucher.number,
        original: acTaxDocument.originalVoucherId,
      })
      .from(acVoucher)
      .leftJoin(acTaxDocument, eq(acTaxDocument.voucherId, acVoucher.id))
      .where(eq(acVoucher.idempotencyKey, dto.idempotencyKey));
    if (!found) return null;
    if (found.original !== dto.originalVoucherId)
      throw new ConflictException(
        'This idempotency key was used for a different voucher',
      );
    return { id: found.id, number: found.number };
  }

  private async post(
    tenant: TenantContext,
    tx: NodePgDatabase,
    dto: CreateNoteDto,
    from?: { type: string; id: string },
  ) {
    const source = await noteSource(tx, dto.originalVoucherId);
    const { voucher, document } = source;
    if (dto.date < voucher.voucherDate)
      throw new BadRequestException(
        'A note cannot be dated before the document it corrects',
      );
    if (new Set(dto.items.map((i) => i.itemNo)).size !== dto.items.length)
      throw new BadRequestException('Name each item once');
    const sale = document.kind === 'sales';
    const original = await this.posting.linesWithin(tx, voucher.id);
    // The builders put the items after the customer's line on a sale and first on a purchase.
    const itemLines = sale
      ? original.slice(1, 1 + source.items.length)
      : original.slice(0, source.items.length);
    // The line that raised the bill is the party's.
    const bill = await this.allocations.billOfVoucher(tx, voucher.id);
    const party = original.find((l) => l.lineNo === bill?.lineNo);
    if (!party)
      throw new ConflictException('This document has no bill to correct');
    const [clearing] = await tx
      .select({ ledgerId: acSystemLedger.ledgerId })
      .from(acSystemLedger)
      .where(eq(acSystemLedger.role, 'stock_received_not_billed'));
    if (itemLines.some((l) => l.ledgerId === clearing?.ledgerId))
      throw new ConflictException(
        'This bill received stock: return it where the stock was received',
      );
    // 4: a note takes back from the same cost centres the document charged.
    const shares = await tx
      .select()
      .from(acLineCostCentre)
      .where(eq(acLineCostCentre.voucherId, voucher.id));
    const picked = this.pick(source, dto, itemLines, shares);
    const taxLines = picked.flatMap((p) => p.tax);
    const side = sale ? 'output' : 'input';
    const tax = byLedger(taxLines.filter((l) => l.direction === side));
    const items = picked.map((p) => p.item);
    let lines: DraftLine[];
    try {
      lines = sale
        ? salesReturnLines({ partyLedgerId: party.ledgerId, items, tax })
        : purchaseReturnLines({
            partyLedgerId: party.ledgerId,
            items,
            tax,
            selfAssessed: document.reverseCharge
              ? selfAssessed(original, party.lineNo, tax, voucher.currency)
              : undefined,
          });
    } catch (e) {
      if (e instanceof InvoiceRuleError)
        throw new BadRequestException(e.message);
      throw e;
    }
    const [type] = await tx
      .select({ id: acVoucherType.id })
      .from(acVoucherType)
      .where(
        and(
          eq(acVoucherType.kind, sale ? 'credit_note' : 'debit_note'),
          eq(acVoucherType.isActive, true),
        ),
      )
      .orderBy(asc(acVoucherType.code))
      .limit(1);
    if (!type)
      throw new ConflictException('Install the default voucher types first');
    const result = await this.posting.postWithin(tx, {
      voucherTypeId: type.id,
      voucherDate: dto.date,
      currency: voucher.currency,
      narration: dto.narration,
      branchId: voucher.branchId ?? undefined,
      idempotencyKey: dto.idempotencyKey,
      lines,
      taxLines,
      taxDocument: {
        kind: sale ? 'sales_return' : 'purchase_return',
        partyId: document.partyId ?? undefined,
        sellerGstin: document.sellerGstin,
        buyerGstin: document.buyerGstin,
        placeOfSupply: document.placeOfSupply,
        supplyCategory: document.supplyCategory,
        reverseCharge: document.reverseCharge,
        originalVoucherId: voucher.id,
        reason: dto.reason,
        items: picked.map((p) => p.document),
      },
      actorId: tenant.userId,
      source: from,
    });
    const settledMinor = await this.settle(tenant, tx, dto, {
      noteId: result.voucher.id,
      lines: result.lines,
      partyLedgerId: party.ledgerId,
    });
    return {
      result,
      id: result.voucher.id,
      number: result.voucher.number,
      totalMinor: result.voucher.totalMinor.toString(),
      settledMinor: settledMinor.toString(),
    };
  }

  private pick(
    source: Source,
    dto: CreateNoteDto,
    itemLines: ReadonlyArray<{ lineNo: number; ledgerId: string }>,
    shares: ReadonlyArray<{
      lineNo: number;
      costCentreId: string;
      amountMinor: bigint;
    }>,
  ) {
    return dto.items.map((wanted, index) => {
      const at = source.items.findIndex((i) => i.itemNo === wanted.itemNo);
      const item = source.items[at];
      if (!item)
        throw new BadRequestException(`There is no item ${wanted.itemNo}`);
      const amount = BigInt(wanted.amountMinor);
      let tax: TaxLineDraft[];
      try {
        tax = noteTax({
          itemTaxable: item.taxableMinor,
          taken: source.taken.get(item.itemNo) ?? 0n,
          amount,
          original: source.taxLines
            .filter((l) => l.itemNo === item.itemNo)
            .map((l) => l as TaxLineDraft),
        }).map((l) => ({ ...l, itemNo: index + 1 }));
      } catch (e) {
        if (e instanceof NoteRuleError)
          throw new BadRequestException(e.message);
        throw e;
      }
      const side = source.document.kind === 'sales' ? 'output' : 'input';
      return {
        item: {
          ledgerId: itemLines[at].ledgerId,
          minor: amount,
          costCentres: splitLike(
            shares.filter((s) => s.lineNo === itemLines[at].lineNo),
            amount,
            source.voucher.currency,
          ),
        },
        tax,
        document: {
          itemNo: index + 1,
          originalItemNo: item.itemNo,
          taxCodeId: item.taxCodeId ?? undefined,
          hsnCode: item.hsnCode,
          unitCode: item.unitCode,
          quantity: wanted.quantity ?? null,
          rateBp: item.rateBp,
          taxableMinor: amount,
          taxMinor: tax
            .filter((l) => l.direction === side)
            .reduce((s, l) => s + l.amountMinor, 0n),
        },
      };
    });
  }

  /** Sets the note against what is still owed on its document; the rest stays for a later bill or a refund. */
  private async settle(
    tenant: TenantContext,
    tx: NodePgDatabase,
    dto: CreateNoteDto,
    a: {
      noteId: string;
      lines: ReadonlyArray<{
        lineNo: number;
        ledgerId: string;
        debitMinor: bigint;
        creditMinor: bigint;
      }>;
      partyLedgerId: string;
    },
  ): Promise<bigint> {
    const bill = await this.allocations.billOfVoucher(
      tx,
      dto.originalVoucherId,
    );
    const line = a.lines.find((l) => l.ledgerId === a.partyLedgerId);
    if (!bill || !line) return 0n;
    const owed = (
      await this.allocations.outstandingOfVouchers(tx, [dto.originalVoucherId])
    ).get(dto.originalVoucherId)!;
    const note = line.debitMinor + line.creditMinor;
    const amount = note < owed ? note : owed;
    if (amount <= 0n) return 0n;
    await this.allocations.allocateWithin(
      tx,
      tenant,
      `note:${a.noteId}`,
      createHash('sha256').update(`note|${a.noteId}|${amount}`).digest('hex'),
      {
        bill,
        voucherId: a.noteId,
        lineNo: line.lineNo,
        voucherDate: dto.date,
        amount,
      },
    );
    return amount;
  }
}
