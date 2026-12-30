import { eq, inArray } from 'drizzle-orm';
import { InvoicesService } from './invoices.service';
import { acBill } from './entities/bill';
import { acLedger } from './entities/ledger';
import { acParty } from './entities/party';
import { acVoucher } from './entities/voucher';
import { Injectable } from '@nestjs/common';
import type { DocumentDraftKind } from '@boilerplate/contracts';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type {
  DraftDocument,
  VoucherDraftPayload,
} from './entities/voucher-draft';
import { NotesService } from './notes.service';
import { PostingService, type PostResult } from './posting.service';
import { WriteOffsService } from './write-offs.service';

/** Who a draft posts as: the event relay has no more of the caller than this. */
export type DraftTenant = Pick<
  TenantContext,
  'tenantId' | 'schemaName' | 'userId'
>;

export type DocumentRequest = {
  kind: DocumentDraftKind;
  idempotencyKey: string;
  date: string;
  narration?: string;
  document: DraftDocument;
};

type Postable = {
  id: string;
  voucherDate: string;
  payload: Pick<VoucherDraftPayload, 'narration' | 'document'>;
};

const SOURCE = 'accounting.voucher-draft';

class Checked extends Error {
  constructor(readonly result: PostResult) {
    super('checked');
  }
}

/** Posts the document a draft holds, by the same services that post one outright. */
@Injectable()
export class DraftDocumentsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
    private readonly notes: NotesService,
    private readonly writeOffs: WriteOffsService,
    private readonly invoices: InvoicesService,
    private readonly posting: PostingService,
  ) {}

  /** What a person asked to approve needs to see; the stored request holds only ids. */
  async describe(db: NodePgDatabase, document: DraftDocument) {
    if ('input' in document) {
      const { input } = document;
      const [party] = input.partyId
        ? await db
            .select({ name: acParty.name })
            .from(acParty)
            .where(eq(acParty.id, input.partyId))
        : [];
      const names = await db
        .select({ name: acLedger.name })
        .from(acLedger)
        .where(
          inArray(
            acLedger.id,
            input.items.map((i) => i.ledgerId!),
          ),
        );
      return {
        number: input.billNo,
        party: party?.name,
        ledger: names.map((n) => n.name).join(', '),
        reason: undefined,
        items: input.items.map((i) => ({
          itemNo: undefined,
          amountMinor: i.amountMinor,
        })),
      };
    }
    if (document.type === 'write_off') {
      const [bill] = await db
        .select({
          number: acBill.billNo,
          party: acParty.name,
        })
        .from(acBill)
        .innerJoin(acParty, eq(acParty.id, acBill.partyId))
        .where(eq(acBill.id, document.billId));
      const [ledger] = await db
        .select({ name: acLedger.name })
        .from(acLedger)
        .where(eq(acLedger.id, document.expenseLedgerId));
      return {
        ...bill,
        ledger: ledger?.name,
        reason: undefined,
        items: [{ itemNo: undefined, amountMinor: document.amountMinor }],
      };
    }
    const [original] = await db
      .select({ number: acVoucher.number, party: acParty.name })
      .from(acVoucher)
      .leftJoin(acBill, eq(acBill.voucherId, acVoucher.id))
      .leftJoin(acParty, eq(acParty.id, acBill.partyId))
      .where(eq(acVoucher.id, document.originalVoucherId))
      .limit(1);
    return {
      number: original?.number,
      party: original?.party ?? undefined,
      ledger: undefined,
      reason: 'reason' in document ? document.reason : undefined,
      items: 'items' in document ? document.items : [],
    };
  }

  async postWithin(
    tenant: DraftTenant,
    tx: NodePgDatabase,
    draft: Postable,
  ): Promise<PostResult> {
    const { document, narration } = draft.payload;
    const source = { type: SOURCE, id: draft.id };
    const idempotencyKey = `voucher-draft:${draft.id}`;
    // Posting and allocating read the tenant and the user, and nothing else of the context.
    const as = tenant as TenantContext;
    if (!document) throw new Error('The draft holds no document');
    if ('input' in document) {
      let result: PostResult | undefined;
      await this.invoices.postEntry(
        as,
        document.type,
        document.input,
        { date: draft.voucherDate, narration, idempotencyKey },
        { tx, posted: (r) => (result = r) },
      );
      return result!;
    }
    if (document.type === 'reversal')
      return this.posting.reverseWithin(
        tx,
        document.originalVoucherId,
        {
          voucherDate: draft.voucherDate,
          narration,
          idempotencyKey,
          actorId: tenant.userId,
        },
        { byHand: true },
      );
    if (document.type === 'note')
      return (
        await this.notes.postWithin(
          as,
          tx,
          {
            ...document,
            date: draft.voucherDate,
            narration,
            idempotencyKey,
          },
          source,
        )
      ).result;
    return this.writeOffs.postWithin(as, tx, {
      ...document,
      date: draft.voucherDate,
      narration,
      idempotencyKey,
      source,
    });
  }

  /** Posts it and rolls it all back, so a draft that could never post is refused when it is raised. */
  async check(tenant: TenantContext, request: DocumentRequest) {
    let result: PostResult;
    try {
      await this.tenantDb.withTenantDb(tenant, (db) =>
        db.transaction(async (tx) => {
          throw new Checked(
            await this.postWithin(tenant, tx, {
              id: crypto.randomUUID(),
              voucherDate: request.date,
              payload: {
                narration: request.narration,
                document: request.document,
              },
            }),
          );
        }),
      );
      throw new Error('A check must roll back');
    } catch (e) {
      if (!(e instanceof Checked)) throw e;
      result = e.result;
    }
    const { voucher } = result;
    await this.access.assertCanPost(tenant, voucher.branchId ?? undefined);
    return {
      totalMinor: voucher.totalMinor,
      currency: voucher.currency,
      branchId: voucher.branchId,
    };
  }
}
