import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, inArray, or } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  assertNature,
  InvoiceRuleError,
  ITEM_NATURES,
  PAID_FROM_NATURES,
  paidExpenseLines,
  purchaseInvoiceLines,
  salesInvoiceLines,
  type DocumentKind,
  type ItemInput,
} from './domain/invoice';
import type { DraftLine, TaxLineDraft } from './domain/voucher';
import type {
  ExpenseDto,
  ItemDto,
  PurchaseInvoiceDto,
  SalesInvoiceDto,
} from './dto/invoice.dto';
import { acLedger } from './entities/ledger';
import { acParty } from './entities/party';
import { acVoucherType } from './entities/voucher-type';
import { PostingService } from './posting.service';
import { TaxService } from './tax.service';
import { dueDateFromCreditDays } from './domain/credit';
import { PartyCreditService, warningToApi } from './party-credit.service';
import { postResultToApi } from './vouchers.service';

type VoucherKind = 'sales' | 'purchase' | 'payment';

/**
 * Invoice and expense entry. A thin layer: it checks the document (party kind, ledger natures), builds the
 * voucher lines with pure code, and posts through the single `PostingService`, so every rule that protects a
 * voucher (balance, period lock, base currency, numbering, idempotency) applies unchanged. No tables of its own.
 * Tax lines are not here yet (T-178); amounts are whole totals per item.
 */
@Injectable()
export class InvoicesService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly posting: PostingService,
    private readonly taxes: TaxService,
    private readonly credit: PartyCreditService,
  ) {}

  async sales(tenant: TenantContext, dto: SalesInvoiceDto) {
    const items = this.items(dto.items);
    const ctx = await this.prepare(tenant, {
      voucherKind: 'sales',
      docKind: 'sales',
      partyId: dto.partyId,
      itemLedgerIds: items.map((i) => i.ledgerId),
    });
    const tax = await this.taxFor(tenant, 'sales', dto, items);
    const dueDate = await this.dueDate(
      tenant,
      dto.partyId,
      dto.date,
      dto.dueDate,
    );
    const posted = await this.post(
      tenant,
      dto,
      ctx.typeId,
      () =>
        salesInvoiceLines({
          partyLedgerId: ctx.partyLedgerId!,
          items: tax ? tax.items : items,
          tax: tax?.ledgerLines,
          dueDate,
        }),
      tax?.taxLines,
    );
    return {
      ...posted,
      warnings: await this.tenantDb.withTenantDb(tenant, async (db) =>
        (
          await this.credit.warningsFor(db, {
            partyId: dto.partyId,
            voucherId: posted.id,
            currency: dto.currency,
          })
        ).map(warningToApi),
      ),
    };
  }

  /** With `tx` the voucher is posted inside the caller's transaction (retail purchase entry); without it, alone. */
  async purchase(
    tenant: TenantContext,
    dto: PurchaseInvoiceDto,
    tx?: NodePgDatabase,
    /** The stock-received-not-billed ledger of a stock purchase: a liability that items may be booked to (ADR 0090). */
    stockClearingLedgerId?: string,
  ) {
    const items = this.items(dto.items);
    const ctx = await this.prepare(tenant, {
      voucherKind: 'purchase',
      docKind: 'purchase',
      partyId: dto.partyId,
      itemLedgerIds: items.map((i) => i.ledgerId),
      exemptFromNature: stockClearingLedgerId,
    });
    const tax = await this.taxFor(tenant, 'purchase', dto, items);
    const dueDate = await this.dueDate(
      tenant,
      dto.partyId,
      dto.date,
      dto.dueDate,
    );
    return this.post(
      tenant,
      dto,
      ctx.typeId,
      () =>
        purchaseInvoiceLines({
          partyLedgerId: ctx.partyLedgerId!,
          billNo: dto.billNo,
          items: tax ? tax.items : items,
          tax: tax?.ledgerLines,
          dueDate,
        }),
      tax?.taxLines,
      tx,
    );
  }

  async expense(tenant: TenantContext, dto: ExpenseDto) {
    const onCredit = dto.partyId !== undefined;
    if (onCredit === (dto.paidFromLedgerId !== undefined)) {
      throw new BadRequestException(
        'Give exactly one of paidFromLedgerId (paid now) or partyId with billNo (on credit)',
      );
    }
    if (onCredit && !dto.billNo) {
      throw new BadRequestException(
        "billNo (the vendor's invoice number) is required with partyId",
      );
    }
    if (!onCredit && (dto.billNo || dto.dueDate)) {
      throw new BadRequestException(
        'billNo and dueDate apply only to an expense on credit',
      );
    }
    const items = this.items(dto.items);
    const ctx = await this.prepare(tenant, {
      voucherKind: onCredit ? 'purchase' : 'payment',
      docKind: 'expense',
      partyId: dto.partyId,
      paidFromLedgerId: dto.paidFromLedgerId,
      itemLedgerIds: items.map((i) => i.ledgerId),
    });
    const tax = await this.taxFor(tenant, 'expense', dto, items);
    return this.post(
      tenant,
      dto,
      ctx.typeId,
      () =>
        onCredit
          ? purchaseInvoiceLines({
              partyLedgerId: ctx.partyLedgerId!,
              billNo: dto.billNo!,
              items: tax ? tax.items : items,
              tax: tax?.ledgerLines,
              dueDate: dto.dueDate,
            })
          : paidExpenseLines({
              paidFromLedgerId: dto.paidFromLedgerId!,
              items: tax ? tax.items : items,
              tax: tax?.ledgerLines,
            }),
      tax?.taxLines,
    );
  }

  // ---- internals --------------------------------------------------------------------------------------

  private items(dtos: ItemDto[]): ItemInput[] {
    return dtos.map((d) => ({
      ledgerId: d.ledgerId,
      minor: BigInt(d.amountMinor),
      narration: d.narration,
      costCentreId: d.costCentreId,
    }));
  }

  /** Tax for the document, or null when no item has a tax code; `items` are the amounts to post to each item's ledger. */
  private async taxFor(
    tenant: TenantContext,
    docKind: 'sales' | 'purchase' | 'expense',
    dto: {
      date: string;
      currency: string;
      items: ItemDto[];
      partyId?: string;
      counterpartyJurisdiction?: string;
      priceInclusive?: boolean;
      branchId?: string;
    },
    items: ItemInput[],
  ) {
    const plan = await this.taxes.planDocument(tenant, {
      docKind,
      date: dto.date,
      currency: dto.currency,
      items: items.map((it, i) => ({
        amount: it.minor,
        taxCodeId: dto.items[i].taxCodeId,
      })),
      partyId: dto.partyId,
      counterpartyJurisdiction: dto.counterpartyJurisdiction,
      priceInclusive: dto.priceInclusive,
      branchId: dto.branchId,
      itemLedgerIds: items.map((it) => it.ledgerId),
    });
    if (!plan) return null;
    return {
      items: items.map((it, i) => ({ ...it, minor: plan.itemAmounts[i] })),
      ledgerLines: plan.ledgerLines,
      taxLines: plan.taxLines,
    };
  }

  /** The request's due date, else the bill date plus the party's credit days, else none (due on receipt). */
  private async dueDate(
    tenant: TenantContext,
    partyId: string,
    billDate: string,
    given?: string,
  ): Promise<string | undefined> {
    if (given) return given;
    return this.tenantDb.withTenantDb(tenant, async (db) =>
      dueDateFromCreditDays(
        billDate,
        await this.credit.creditDays(db, partyId),
      ),
    );
  }

  private async post(
    tenant: TenantContext,
    dto: {
      date: string;
      currency: string;
      narration?: string;
      branchId?: string;
      idempotencyKey: string;
    },
    voucherTypeId: string,
    build: () => DraftLine[],
    taxLines?: TaxLineDraft[],
    tx?: NodePgDatabase,
  ) {
    let lines: DraftLine[];
    try {
      lines = build();
    } catch (e) {
      if (e instanceof InvoiceRuleError)
        throw new BadRequestException(e.message);
      throw e;
    }
    const input = {
      voucherTypeId,
      voucherDate: dto.date,
      currency: dto.currency,
      narration: dto.narration,
      branchId: dto.branchId,
      taxLines,
      idempotencyKey: dto.idempotencyKey,
      lines,
    };
    return postResultToApi(
      tx
        ? await this.posting.postWithin(tx, {
            ...input,
            actorId: tenant.userId,
          })
        : await this.posting.post(tenant, input),
    );
  }

  /** Reads and checks what the document refers to: the voucher type, the party and every ledger. */
  private async prepare(
    tenant: TenantContext,
    a: {
      voucherKind: VoucherKind;
      docKind: DocumentKind;
      partyId?: string;
      paidFromLedgerId?: string;
      itemLedgerIds: string[];
      /** A ledger whose nature is not checked as an item ledger. */
      exemptFromNature?: string;
    },
  ) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [type] = await db
        .select({ id: acVoucherType.id })
        .from(acVoucherType)
        .where(
          and(
            eq(acVoucherType.kind, a.voucherKind),
            eq(acVoucherType.isActive, true),
          ),
        )
        .orderBy(asc(acVoucherType.code))
        .limit(1);
      if (!type) {
        throw new ConflictException(
          `No active ${a.voucherKind} voucher type. Install the default voucher types first`,
        );
      }

      let partyLedgerId: string | undefined;
      if (a.partyId) {
        const [party] = await db
          .select()
          .from(acParty)
          .where(eq(acParty.id, a.partyId));
        if (!party) throw new NotFoundException('Party not found');
        const sells = a.docKind === 'sales';
        const allowed = sells ? ['customer', 'both'] : ['vendor', 'both'];
        if (!allowed.includes(party.kind)) {
          throw new BadRequestException(
            `A ${sells ? 'sales invoice' : 'purchase or expense on credit'} needs a ${
              sells ? 'customer' : 'vendor'
            } party, not a ${party.kind}`,
          );
        }
        if (!party.isActive) {
          throw new BadRequestException(
            'The party is inactive and cannot receive new documents',
          );
        }
        partyLedgerId =
          (sells ? party.receivableLedgerId : party.payableLedgerId) ??
          undefined;
        if (!partyLedgerId) {
          throw new ConflictException(
            'The party has no ledger for this document',
          );
        }
      }

      const ids = [
        ...new Set([
          ...a.itemLedgerIds,
          ...(a.paidFromLedgerId ? [a.paidFromLedgerId] : []),
        ]),
      ];
      const ledgers = await db
        .select({ id: acLedger.id, nature: acLedger.nature })
        .from(acLedger)
        .where(inArray(acLedger.id, ids));
      const nature = new Map(ledgers.map((l) => [l.id, l.nature]));
      if (ids.some((id) => !nature.has(id))) {
        throw new NotFoundException('A ledger on the document was not found');
      }
      const owned = await db
        .select({ id: acParty.id })
        .from(acParty)
        .where(
          or(
            inArray(acParty.receivableLedgerId, ids),
            inArray(acParty.payableLedgerId, ids),
          ),
        )
        .limit(1);
      if (owned.length > 0) {
        throw new BadRequestException(
          "A party's own ledger cannot be used as an item or payment ledger; use partyId",
        );
      }
      try {
        a.itemLedgerIds.forEach(
          (id, i) =>
            id !== a.exemptFromNature &&
            assertNature(
              `Item ${i + 1} ledger`,
              nature.get(id)!,
              ITEM_NATURES[a.docKind],
            ),
        );
        if (a.paidFromLedgerId) {
          assertNature(
            'The paid-from ledger',
            nature.get(a.paidFromLedgerId)!,
            PAID_FROM_NATURES,
          );
        }
      } catch (e) {
        if (e instanceof InvoiceRuleError)
          throw new BadRequestException(e.message);
        throw e;
      }
      return { typeId: type.id, partyLedgerId };
    });
  }
}
