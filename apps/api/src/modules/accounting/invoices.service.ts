import { currency, exponentOf } from '../../core/money';
import type { RoundOff } from './domain/invoice';
import { assertCanAddTo } from './note-source';
import { AccountingSettingsService } from './settings.service';
import type { EntryInput } from './entities/voucher-draft';
import { receivedIncomeLines } from './domain/invoice';
import type { PostResult } from './posting.service';
import { DefaultsService } from './defaults.service';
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
  purchaseReturnLines,
  salesInvoiceLines,
  salesReturnLines,
  type DocumentKind,
  type ItemInput,
} from './domain/invoice';
import type { DraftLine, TaxLineDraft } from './domain/voucher';
import type {
  ExpenseDto,
  ItemDto,
  PurchaseInvoiceDto,
  PurchaseReturnDto,
  SalesInvoiceDto,
  SalesReturnDto,
  StockReturnLineDto,
} from './dto/invoice.dto';
import { acLedger } from './entities/ledger';
import { acParty } from './entities/party';
import { acVoucherType } from './entities/voucher-type';
import { PostingService } from './posting.service';
import {
  TaxDocumentsService,
  type TaxDocumentDraft,
} from './tax-documents.service';
import { TaxService } from './tax.service';
import { BranchAccessService } from '../../core/org';
import {
  WithholdingService,
  type WithholdingPlan,
} from './withholding.service';
import { dueDateFromCreditDays } from './domain/credit';
import { PartyCreditService, warningToApi } from './party-credit.service';
import { postResultToApi } from './vouchers.service';

/** What a caller that builds on an invoice may add to it (foreign-currency documents, ADR 0129). */
export interface InvoiceExtension {
  /** Runs in the posting transaction, after the voucher exists. Not called on a replay. */
  afterPost: (tx: NodePgDatabase, voucher: { id: string }) => Promise<void>;
}

type VoucherKind =
  'sales' | 'purchase' | 'payment' | 'receipt' | 'credit_note' | 'debit_note';

export interface StockReturnRequest {
  noteVoucherId: string;
  noteNumber: string;
  documentDate: string;
  currency: string;
  narration?: string;
  idempotencyKey: string;
  lines: StockReturnLineDto[];
}

export interface StockReturnSummary {
  id: string;
  number: string;
  replayed: boolean;
  voucherId: string | null;
}

export type StockReturnHandler = (
  tenant: TenantContext,
  tx: NodePgDatabase,
  req: StockReturnRequest,
) => Promise<StockReturnSummary>;

type DocumentLike = { items?: { ledgerId?: string }[]; branchId?: string };

/**
 * Invoice and expense entry. A thin layer: it checks the document (party kind, ledger natures), builds the
 * voucher lines with pure code, and posts through the single `PostingService`, so every rule that protects a
 * voucher (balance, period lock, base currency, numbering, idempotency) applies unchanged. No tables of its own.
 * Tax lines are not here yet (T-178); amounts are whole totals per item.
 */
/** A caller's transaction to post in, and where the posting result goes. */
export type Within = {
  tx: NodePgDatabase;
  posted: (result: PostResult) => void;
};

/** A foreign document is owed in its own currency, so no tax in ours may be added to what the party owes. */
function assertNothingAdded(tax: {
  ledgerLines?: ItemInput[];
  selfAssessed?: ItemInput[];
}) {
  const sum = (lines: ItemInput[] = []) =>
    lines.reduce((s, l) => s + l.minor, 0n);
  if (sum(tax.ledgerLines) !== sum(tax.selfAssessed))
    throw new BadRequestException(
      'A foreign-currency invoice cannot charge tax: export under a letter of undertaking, or use reverse charge for an import',
    );
}

/** A document that can be stored as typed and posted later. */
export type EntryDocument = 'expense' | 'income' | 'sales' | 'purchase';

@Injectable()
export class InvoicesService {
  private stockReturnHandler: StockReturnHandler | null = null;
  private purchaseReturnHandler: StockReturnHandler | null = null;

  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly posting: PostingService,
    private readonly defaults: DefaultsService,
    private readonly taxes: TaxService,
    private readonly documents: TaxDocumentsService,
    private readonly credit: PartyCreditService,
    private readonly withholding: WithholdingService,
    private readonly access: BranchAccessService,
    private readonly settings: AccountingSettingsService,
  ) {}

  /** Registered by InventoryModule on init so accounting stays free of an inventory dependency. */
  registerStockReturnHandler(handler: StockReturnHandler): void {
    this.stockReturnHandler = handler;
  }

  /** Registered by InventoryModule on init so accounting stays free of an inventory dependency. */
  registerPurchaseReturnHandler(handler: StockReturnHandler): void {
    this.purchaseReturnHandler = handler;
  }

  /** Fills an entry's defaults once, so what is approved is what posts. */
  async resolveEntry(
    tenant: TenantContext,
    kind: EntryDocument,
    input: EntryInput,
  ): Promise<EntryInput> {
    return this.withDefaults(tenant, input, kind === 'income' ? 'sales' : kind);
  }

  /** Posts a stored entry inside the caller's transaction, by the same path that posts one outright. */
  async postEntry(
    tenant: TenantContext,
    kind: EntryDocument,
    input: EntryInput,
    head: { date: string; narration?: string; idempotencyKey: string },
    within: Within,
  ): Promise<void> {
    const dto = { ...input, ...head };
    if (kind === 'expense') await this.expense(tenant, dto, within);
    else if (kind === 'purchase')
      await this.purchase(
        tenant,
        dto as PurchaseInvoiceDto,
        undefined,
        undefined,
        undefined,
        within,
      );
    else if (dto.partyId)
      await this.sales(tenant, dto as SalesInvoiceDto, undefined, within);
    else await this.receivedIncome(tenant, dto, within);
  }

  /** Income taken straight into cash or bank: no party and no bill. */
  private async receivedIncome(
    tenant: TenantContext,
    dto: EntryInput & {
      date: string;
      narration?: string;
      idempotencyKey: string;
    },
    within: Within,
  ) {
    if (!dto.receivedIntoLedgerId)
      throw new BadRequestException(
        'Give the cash or bank account received into, or a customer',
      );
    const items = this.items(dto.items);
    const ctx = await this.prepare(tenant, {
      voucherKind: 'receipt',
      docKind: 'sales',
      paidFromLedgerId: dto.receivedIntoLedgerId,
      itemLedgerIds: items.map((i) => i.ledgerId),
    });
    const tax = await this.taxFor(
      tenant,
      'sales',
      { ...dto, items: dto.items },
      items,
    );
    await this.post(
      tenant,
      dto,
      ctx.typeId,
      () =>
        receivedIncomeLines({
          receivedIntoLedgerId: dto.receivedIntoLedgerId!,
          items: tax.items,
          tax: tax.ledgerLines,
        }),
      tax.taxLines,
      undefined,
      tax.document,
      undefined,
      undefined,
      within,
    );
  }

  async sales(
    tenant: TenantContext,
    given: SalesInvoiceDto,
    extension?: InvoiceExtension,
    within?: Within,
  ) {
    const dto = within
      ? given
      : await this.withDefaults(tenant, given, 'sales');
    const items = this.items(dto.items);
    const ctx = await this.prepare(tenant, {
      voucherKind: 'sales',
      docKind: 'sales',
      partyId: dto.partyId,
      itemLedgerIds: items.map((i) => i.ledgerId),
    });
    const { addsToInvoiceId, partyId, date } = dto;
    if (addsToInvoiceId)
      await this.tenantDb.withTenantDb(tenant, (db) =>
        assertCanAddTo(db, addsToInvoiceId, { partyId, date }),
      );
    const tax = await this.taxFor(tenant, 'sales', dto, items);
    if (extension) assertNothingAdded(tax);
    const dueDate = await this.dueDate(
      tenant,
      dto.partyId,
      dto.date,
      dto.dueDate,
    );
    const roundOff = await this.roundOff(tenant, dto);
    const posted = await this.post(
      tenant,
      dto,
      ctx.typeId,
      (extra) =>
        salesInvoiceLines({
          partyLedgerId: ctx.partyLedgerId!,
          items: tax.items,
          tax: [...(tax.ledgerLines ?? []), ...extra],
          dueDate,
          roundOff,
        }),
      tax.taxLines,
      undefined,
      tax.document,
      this.withhold(dto, 'tcs', [...tax.items, ...(tax.ledgerLines ?? [])]),
      extension?.afterPost,
      within,
    );
    // Inside a caller's transaction the voucher is not yet visible to read warnings from.
    if (within) return { ...posted, warnings: [] };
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

  /**
   * Sales return (credit note): debits income and output tax, credits the customer's receivable as an
   * unallocated settlement (no bill). When `stockItems` are given, returns them to stock inside the same
   * database transaction via the handler registered by InventoryModule.
   */
  async salesReturn(tenant: TenantContext, given: SalesReturnDto) {
    const dto = await this.withDefaults(tenant, given, 'sales');
    const hasStock = Boolean(dto.stockItems?.length);
    if (hasStock && !this.stockReturnHandler) {
      throw new BadRequestException(
        'Inventory module is required to return stock items',
      );
    }
    const items = this.items(dto.items);
    const ctx = await this.prepare(tenant, {
      voucherKind: 'credit_note',
      docKind: 'sales_return',
      partyId: dto.partyId,
      itemLedgerIds: items.map((i) => i.ledgerId),
    });
    const tax = await this.taxFor(tenant, 'sales_return', dto, items);
    let lines: DraftLine[];
    try {
      lines = salesReturnLines({
        partyLedgerId: ctx.partyLedgerId!,
        items: tax.items,
        tax: tax.ledgerLines,
      });
    } catch (e) {
      if (e instanceof InvoiceRuleError)
        throw new BadRequestException(e.message);
      throw e;
    }

    const { posted, stockDocument } = await this.tenantDb.withTenantDb(
      tenant,
      (db) =>
        db.transaction(async (tx) => {
          const result = await this.posting.postWithin(tx, {
            voucherTypeId: ctx.typeId,
            voucherDate: dto.date,
            currency: dto.currency,
            narration: dto.narration,
            branchId: dto.branchId,
            taxLines: tax.taxLines,
            taxDocument: tax.document,
            idempotencyKey: dto.idempotencyKey,
            lines,
            actorId: tenant.userId,
          });
          const stockDoc = hasStock
            ? await this.stockReturnHandler!(tenant, tx, {
                noteVoucherId: result.voucher.id,
                noteNumber: result.voucher.number,
                documentDate: dto.date,
                currency: dto.currency,
                narration: dto.narration,
                idempotencyKey: `${dto.idempotencyKey}:stock`,
                lines: dto.stockItems!,
              })
            : null;
          return { posted: postResultToApi(result), stockDocument: stockDoc };
        }),
    );

    return stockDocument ? { ...posted, stockDocument } : posted;
  }

  /**
   * Purchase return (debit note): debits the vendor's payable as an unallocated settlement (no bill),
   * credits expense/asset and input tax ledgers. When `stockItems` are given, issues them out of stock
   * inside the same database transaction via the handler registered by InventoryModule.
   */
  async purchaseReturn(tenant: TenantContext, given: PurchaseReturnDto) {
    const dto = await this.withDefaults(tenant, given, 'purchase');
    const hasStock = Boolean(dto.stockItems?.length);
    if (hasStock && !this.purchaseReturnHandler) {
      throw new BadRequestException(
        'Inventory module is required to return stock items',
      );
    }
    const items = this.items(dto.items);
    const ctx = await this.prepare(tenant, {
      voucherKind: 'debit_note',
      docKind: 'purchase_return',
      partyId: dto.partyId,
      itemLedgerIds: items.map((i) => i.ledgerId),
    });
    const tax = await this.taxFor(tenant, 'purchase_return', dto, items);
    let lines: DraftLine[];
    try {
      lines = purchaseReturnLines({
        partyLedgerId: ctx.partyLedgerId!,
        items: tax.items,
        tax: tax.ledgerLines,
        selfAssessed: tax.selfAssessed,
      });
    } catch (e) {
      if (e instanceof InvoiceRuleError)
        throw new BadRequestException(e.message);
      throw e;
    }

    const { posted, stockDocument } = await this.tenantDb.withTenantDb(
      tenant,
      (db) =>
        db.transaction(async (tx) => {
          const result = await this.posting.postWithin(tx, {
            voucherTypeId: ctx.typeId,
            voucherDate: dto.date,
            currency: dto.currency,
            narration: dto.narration,
            branchId: dto.branchId,
            taxLines: tax.taxLines,
            taxDocument: tax.document,
            idempotencyKey: dto.idempotencyKey,
            lines,
            actorId: tenant.userId,
          });
          const stockDoc = hasStock
            ? await this.purchaseReturnHandler!(tenant, tx, {
                noteVoucherId: result.voucher.id,
                noteNumber: result.voucher.number,
                documentDate: dto.date,
                currency: dto.currency,
                narration: dto.narration,
                idempotencyKey: `${dto.idempotencyKey}:stock`,
                lines: dto.stockItems!,
              })
            : null;
          return { posted: postResultToApi(result), stockDocument: stockDoc };
        }),
    );

    return stockDocument ? { ...posted, stockDocument } : posted;
  }

  /** With `tx` the voucher is posted inside the caller's transaction (retail purchase entry); without it, alone. */
  async purchase(
    tenant: TenantContext,
    given: PurchaseInvoiceDto,
    tx?: NodePgDatabase,
    /** The stock-received-not-billed ledger of a stock purchase: a liability that items may be booked to (ADR 0090). */
    stockClearingLedgerId?: string,
    extension?: InvoiceExtension,
    within?: Within,
  ) {
    const dto = within
      ? given
      : await this.withDefaults(tenant, given, 'purchase');
    const items = this.items(dto.items);
    const ctx = await this.prepare(tenant, {
      voucherKind: 'purchase',
      docKind: 'purchase',
      partyId: dto.partyId,
      itemLedgerIds: items.map((i) => i.ledgerId),
      exemptFromNature: stockClearingLedgerId,
    });
    const tax = await this.taxFor(tenant, 'purchase', dto, items);
    if (extension) assertNothingAdded(tax);
    const dueDate = await this.dueDate(
      tenant,
      dto.partyId,
      dto.billDate ?? dto.date,
      dto.dueDate,
    );
    const roundOff = await this.roundOff(tenant, dto);
    return this.post(
      tenant,
      dto,
      ctx.typeId,
      (extra) =>
        purchaseInvoiceLines({
          partyLedgerId: ctx.partyLedgerId!,
          billNo: dto.billNo,
          // A free line of a stock purchase books nothing; tax rows keep their line numbers.
          items: tax.items.filter(
            (i) => !stockClearingLedgerId || i.minor > 0n,
          ),
          tax: tax.ledgerLines,
          selfAssessed: tax.selfAssessed,
          deducted: extra,
          dueDate,
          billDate: dto.billDate,
          roundOff,
        }),
      tax.taxLines,
      tx,
      tax.document,
      this.withhold(dto, 'tds', tax.items),
      extension?.afterPost,
      within,
    );
  }

  async expense(tenant: TenantContext, given: ExpenseDto, within?: Within) {
    const dto = within
      ? given
      : await this.withDefaults(tenant, given, 'expense');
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
    if (!onCredit && (dto.billNo || dto.dueDate || dto.billDate)) {
      throw new BadRequestException(
        'billNo, billDate and dueDate apply only to an expense on credit',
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
      (extra) =>
        onCredit
          ? purchaseInvoiceLines({
              partyLedgerId: ctx.partyLedgerId!,
              billNo: dto.billNo!,
              items: tax.items,
              tax: tax.ledgerLines,
              selfAssessed: [...(tax.selfAssessed ?? []), ...extra],
              dueDate: dto.dueDate,
              billDate: dto.billDate,
            })
          : paidExpenseLines({
              paidFromLedgerId: dto.paidFromLedgerId!,
              items: tax.items,
              tax: tax.ledgerLines,
              selfAssessed: tax.selfAssessed,
            }),
      tax.taxLines,
      undefined,
      tax.document,
      this.withhold(dto, 'tds', tax.items),
      undefined,
      within,
    );
  }

  // ---- internals --------------------------------------------------------------------------------------

  private items(dtos: ItemDto[]): ItemInput[] {
    return dtos.map((d) => ({
      // withDefaults has refused any item still without one.
      ledgerId: d.ledgerId!,
      minor: BigInt(d.amountMinor),
      narration: d.narration,
      costCentreId: d.costCentreId,
    }));
  }

  /** Tax for the document, or null when no item has a tax code; `items` are the amounts to post to each item's ledger. */
  private async taxFor(
    tenant: TenantContext,
    docKind:
      'sales' | 'sales_return' | 'purchase' | 'purchase_return' | 'expense',
    dto: {
      date: string;
      currency: string;
      items: ItemDto[];
      partyId?: string;
      counterpartyJurisdiction?: string;
      priceInclusive?: boolean;
      branchId?: string;
      reverseCharge?: boolean;
      billDate?: string;
      addsToInvoiceId?: string;
    },
    items: ItemInput[],
  ) {
    // The rate is the one in force when the supplier invoiced, not when the bill was booked.
    const date = dto.billDate ?? dto.date;
    const plan = await this.taxes.planDocument(tenant, {
      docKind,
      date,
      bookedOn: dto.date,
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
      reverseCharge: dto.reverseCharge,
    });
    if (dto.reverseCharge && !plan)
      throw new BadRequestException(
        'Reverse charge needs a tax code on at least one item',
      );
    const document = await this.documents.describe(tenant, {
      kind: docKind,
      documentNo: 'billNo' in dto ? (dto.billNo as string) : undefined,
      date,
      partyId: dto.partyId,
      branchId: dto.branchId,
      counterpartyJurisdiction: dto.counterpartyJurisdiction,
      reverseCharge: dto.reverseCharge,
      originalVoucherId: dto.addsToInvoiceId,
      taxLines: plan?.taxLines,
      items: items.map((it, i) => ({
        taxCodeId: dto.items[i].taxCodeId,
        hsnCode: dto.items[i].hsnCode,
        unitCode: dto.items[i].unitCode,
        quantity: dto.items[i].quantity,
        taxableMinor: plan ? plan.itemAmounts[i] : it.minor,
      })),
    });
    const dated = document && { ...document, documentDate: dto.billDate };
    if (!plan)
      return {
        items,
        ledgerLines: undefined,
        selfAssessed: undefined,
        taxLines: undefined,
        document: dated,
      };
    return {
      document: dated,
      items: items.map((it, i) => ({ ...it, minor: plan.itemAmounts[i] })),
      ledgerLines: plan.ledgerLines,
      selfAssessed: plan.selfAssessed,
      taxLines: plan.taxLines,
    };
  }

  /** Where the difference goes when a document is rounded to whole units of its currency. */
  private async roundOff(
    tenant: TenantContext,
    dto: { roundOff?: boolean; currency: string },
  ): Promise<RoundOff | undefined> {
    if (!dto.roundOff) return undefined;
    return {
      ledgerId: await this.tenantDb.withTenantDb(tenant, (db) =>
        this.settings.systemLedgerId(db, 'round_off'),
      ),
      unitMinor: 10n ** BigInt(exponentOf(currency(dto.currency))),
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

  /** Fills what the document left out from the accounting settings. */
  private async withDefaults<T extends DocumentLike>(
    tenant: TenantContext,
    dto: T,
    kind: 'sales' | 'purchase' | 'expense',
  ): Promise<T> {
    const d = await this.defaults.forDocument(tenant);
    const ledgerId =
      kind === 'sales'
        ? d.salesLedgerId
        : kind === 'purchase'
          ? d.purchaseLedgerId
          : null;
    const paid = dto as T & {
      partyId?: string;
      billNo?: string;
      paidFromLedgerId?: string;
    };
    const items = dto.items?.map((item) =>
      item.ledgerId || !ledgerId ? item : { ...item, ledgerId },
    );
    if (items?.some((item) => !item.ledgerId))
      throw new BadRequestException(
        'Choose a ledger for every item, or set a default in Accounting settings',
      );
    return {
      ...dto,
      ...(items ? { items } : {}),
      branchId: dto.branchId ?? d.branchId ?? undefined,
      // An expense that names neither was paid from the usual account.
      ...(kind === 'expense' &&
      !paid.partyId &&
      !paid.billNo &&
      !paid.paidFromLedgerId &&
      d.paidFromLedgerId
        ? { paidFromLedgerId: d.paidFromLedgerId }
        : {}),
    };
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
    build: (extra: ItemInput[]) => DraftLine[],
    taxLines?: TaxLineDraft[],
    tx?: NodePgDatabase,
    taxDocument?: TaxDocumentDraft,
    withhold?: (db: NodePgDatabase) => Promise<WithholdingPlan>,
    afterPost?: InvoiceExtension['afterPost'],
    within?: Within,
  ) {
    tx ??= within?.tx;
    const posted = (r: PostResult) => {
      within?.posted(r);
      return r;
    };
    const linesFor = (extra: ItemInput[]) => {
      try {
        return build(extra);
      } catch (e) {
        if (e instanceof InvoiceRuleError)
          throw new BadRequestException(e.message);
        throw e;
      }
    };
    const input = {
      voucherTypeId,
      voucherDate: dto.date,
      currency: dto.currency,
      narration: dto.narration,
      branchId: dto.branchId,
      taxLines,
      taxDocument,
      idempotencyKey: dto.idempotencyKey,
      afterPost,
    };
    if (!withhold) {
      const plain = { ...input, lines: linesFor([]) };
      return postResultToApi(
        tx
          ? posted(
              await this.posting.postWithin(tx, {
                ...plain,
                actorId: tenant.userId,
              }),
            )
          : await this.posting.post(tenant, plain),
      );
    }
    // The tax depends on the year's total, so it is worked out in the transaction that posts it.
    if (!tx) await this.access.assertCanPost(tenant, dto.branchId);
    const run = async (db: NodePgDatabase) => {
      const plan = await withhold(db);
      const extra =
        plan.amountMinor > 0n
          ? [
              {
                ledgerId: plan.ledgerId,
                minor: plan.amountMinor,
                narration: plan.narration,
              },
            ]
          : [];
      return this.posting.postWithin(db, {
        ...input,
        lines: linesFor(extra),
        actorId: tenant.userId,
        afterPost: async (t, voucher) => {
          await this.withholding.record(t, voucher.id, plan);
          await afterPost?.(t, voucher);
        },
      });
    };
    if (tx) return postResultToApi(posted(await run(tx)));
    const result = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(run),
    );
    await this.posting.auditPosted(tenant, result);
    return postResultToApi(result);
  }

  /** The withholding to work out for this document, when a section was chosen. */
  private withhold(
    dto: {
      withholdingSection?: string;
      partyId?: string;
      date: string;
      currency: string;
      idempotencyKey: string;
    },
    kind: 'tds' | 'tcs',
    base: ItemInput[],
  ) {
    const { withholdingSection, partyId } = dto;
    if (!withholdingSection) return undefined;
    if (!partyId) throw new BadRequestException('TDS and TCS need a party');
    return (db: NodePgDatabase) =>
      this.withholding.plan(db, {
        sectionCode: withholdingSection,
        kind,
        partyId,
        date: dto.date,
        currency: dto.currency,
        baseMinor: base.reduce((sum, i) => sum + i.minor, 0n),
        idempotencyKey: dto.idempotencyKey,
      });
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
        const sells = a.docKind === 'sales' || a.docKind === 'sales_return';
        const allowed = sells ? ['customer', 'both'] : ['vendor', 'both'];
        if (!allowed.includes(party.kind)) {
          throw new BadRequestException(
            `A ${
              a.docKind === 'sales'
                ? 'sales invoice'
                : a.docKind === 'sales_return'
                  ? 'sales return'
                  : a.docKind === 'purchase_return'
                    ? 'purchase return'
                    : 'purchase or expense on credit'
            } needs a ${sells ? 'customer' : 'vendor'} party, not a ${party.kind}`,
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
