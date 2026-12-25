import {
  BadGatewayException,
  ConflictException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'node:crypto';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { GatewayError } from '../../core/adapters/payment/payment.port';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService, LegalEntitiesService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AllocationsService, PartiesService } from '../accounting';
import { AdvancesService } from './advances.service';
import { assertVisible } from './branch';
import { retailPaymentLink } from './entities/payment';
import { retailBill } from './entities/retail';
import { GatewayAccountsService } from './gateway-accounts.service';

const OPEN = ['creating', 'unknown', 'pending', 'paid'] as const;

/** Only a link still waiting for money changes state on what the provider says. */
const waiting = (id: string) =>
  and(
    eq(retailPaymentLink.id, id),
    inArray(retailPaymentLink.status, ['pending', 'unknown']),
  );

type Link = typeof retailPaymentLink.$inferSelect;

const toApi = (l: Link) => ({
  ...l,
  amountMinor: l.amountMinor.toString(),
  paidMinor: l.paidMinor?.toString() ?? null,
});

/** A provider-hosted page for what is left to pay on a credit bill. Money is booked once, when it is seen paid. */
@Injectable()
export class PaymentLinksService {
  private readonly logger = new Logger(PaymentLinksService.name);

  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly accounts: GatewayAccountsService,
    private readonly advances: AdvancesService,
    private readonly allocations: AllocationsService,
    private readonly parties: PartiesService,
    private readonly access: BranchAccessService,
    private readonly config: ConfigService,
    private readonly companies: LegalEntitiesService,
  ) {}

  /** What the bill still owes, and its links, newest first. */
  async ofBill(tenant: TenantContext, billId: string) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [bill] = await db
        .select()
        .from(retailBill)
        .where(eq(retailBill.id, billId));
      assertFound(bill, 'Bill');
      assertVisible(scope, bill.branchId, 'Bill');
      const due = await this.allocations.outstandingOfVouchers(db, [
        bill.voucherId,
      ]);
      const links = await db
        .select()
        .from(retailPaymentLink)
        .where(eq(retailPaymentLink.billId, billId))
        .orderBy(desc(retailPaymentLink.createdAt))
        .limit(10);
      return {
        bill,
        dueMinor: (due.get(bill.voucherId) ?? 0n).toString(),
        currency: bill.currency,
        links: links.map(toApi),
      };
    });
  }

  async summary(tenant: TenantContext, billId: string) {
    const { bill, ...rest } = await this.ofBill(tenant, billId);
    return { billId: bill.id, branchId: bill.branchId, ...rest };
  }

  async create(tenant: TenantContext, billId: string) {
    const { bill, dueMinor, links } = await this.ofBill(tenant, billId);
    if (bill.status !== 'posted' || !bill.partyId || dueMinor === '0')
      throw new ConflictException(
        'Only a credit bill with something left to pay can have a link',
      );
    const live = links.find((l) =>
      (OPEN as readonly string[]).includes(l.status),
    );
    if (live) return live;
    if (await this.companies.forBranch(tenant, bill.branchId))
      throw new ConflictException(
        'Payment links are set up for the main company only',
      );
    const party = await this.parties.contact(tenant, bill.partyId);
    const reference = `PL${randomBytes(9).toString('hex').toUpperCase()}`;
    const days = this.config.getOrThrow<number>('payment.linkDays');
    const amountMinor = BigInt(dueMinor);
    // The row is saved before the provider is called: an answer that never comes still leaves a trace.
    const { row, use } = await this.tenantDb.withTenantDb(
      tenant,
      async (db) => {
        const use = await this.accounts.open(db, tenant);
        const [row] = await db
          .insert(retailPaymentLink)
          .values({
            reference,
            provider: use.provider,
            billId,
            partyId: bill.partyId!,
            branchId: bill.branchId,
            currency: bill.currency,
            amountMinor,
            isLive: use.account.isLive,
            expiresAt: new Date(Date.now() + days * 86_400_000),
            status: 'creating',
            createdBy: tenant.userId,
          })
          .returning();
        return { row, use };
      },
    );
    try {
      const made = await use.gateway.create(use.account, {
        reference,
        amountMinor,
        currency: bill.currency,
        description: `Bill ${bill.number}`,
        expiresAt: row.expiresAt!,
        customer: {
          name: party?.name ?? 'Customer',
          phone: party?.phone ?? undefined,
          email: party?.email ?? undefined,
        },
      });
      return this.patch(tenant, row.id, { ...made, status: 'pending' });
    } catch (e) {
      const unknown = e instanceof GatewayError && e.outcomeUnknown;
      const failure =
        e instanceof GatewayError ? e.message : 'The link could not be made';
      await this.patch(tenant, row.id, {
        status: unknown ? 'unknown' : 'failed',
        // PayU knows a link by our reference, so it can still be checked.
        providerId: unknown && use.provider === 'payu' ? reference : null,
        failure,
      });
      throw new BadGatewayException(
        unknown
          ? `${failure}. Look in the provider's dashboard before making another link.`
          : failure,
      );
    }
  }

  /** Gives up on a link whose creation was never confirmed. */
  async dismiss(tenant: TenantContext, id: string) {
    const link = await this.find(tenant, id);
    if (link.status !== 'unknown' && link.status !== 'creating')
      throw new ConflictException('This link cannot be dismissed');
    return this.patch(tenant, id, { status: 'cancelled' });
  }

  /** Asks the provider, and books the money if it has arrived. Safe to run twice at once. */
  async check(tenant: TenantContext, id: string) {
    let link = await this.find(tenant, id);
    // Stamped before asking, so a link that keeps failing goes to the back of the queue.
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(retailPaymentLink)
        .set({ lastCheckedAt: new Date() })
        .where(eq(retailPaymentLink.id, id)),
    );
    if (
      link.providerId &&
      (link.status === 'pending' || link.status === 'unknown')
    ) {
      const use = await this.tenantDb.withTenantDb(tenant, (db) =>
        this.accounts.open(db, tenant, link.provider),
      );
      const seen = await use.gateway
        .status(use.account, link.providerId)
        .catch((e: unknown) => {
          throw new BadGatewayException(
            e instanceof GatewayError
              ? e.message
              : 'The provider did not answer',
          );
        });
      // PayU does not say when a link is paid, so it is given up only once its own expiry has passed.
      const over =
        seen.state === 'cancelled' ||
        (seen.state === 'expired' &&
          (link.provider !== 'payu' ||
            (link.expiresAt !== null && link.expiresAt < new Date())));
      if (over) {
        await this.tenantDb.withTenantDb(tenant, (db) =>
          db
            .update(retailPaymentLink)
            .set({
              status: seen.state === 'cancelled' ? 'cancelled' : 'expired',
              updatedAt: new Date(),
            })
            .where(waiting(id)),
        );
        return toApi(await this.find(tenant, id));
      }
      if (seen.state !== 'paid') return toApi(link);
      const right =
        seen.paidMinor === link.amountMinor && seen.currency === link.currency;
      await this.tenantDb.withTenantDb(tenant, (db) =>
        db
          .update(retailPaymentLink)
          .set({
            // Money on a test account is not money: nothing is booked for it.
            status: !link.isLive ? 'test' : right ? 'paid' : 'mismatch',
            paidMinor: seen.paidMinor,
            paidOn: new Date().toISOString().slice(0, 10),
            paymentId: seen.paymentId,
            failure: right ? null : 'The amount paid is not the amount asked',
            updatedAt: new Date(),
          })
          // Only the first check to see the money records it.
          .where(waiting(id)),
      );
      link = await this.find(tenant, id);
    }
    return link.status === 'paid' ? this.book(tenant, link) : toApi(link);
  }

  /** A receipt on account, then matched to the bill. What cannot be matched stays as the customer's advance. */
  private async book(tenant: TenantContext, link: Link) {
    try {
      const { modeId } = await this.tenantDb.withTenantDb(tenant, (db) =>
        this.accounts.open(db, tenant, link.provider),
      );
      const advance = await this.advances.create(
        tenant,
        {
          advanceDate: link.paidOn!,
          partyId: link.partyId,
          modeId,
          amountMinor: link.paidMinor!.toString(),
          branchId: link.branchId ?? undefined,
          reference: (link.paymentId ?? link.reference).slice(0, 64),
          note: `Payment link ${link.reference}`,
          idempotencyKey: `paylink:${link.id}`,
        },
        true,
      );
      const { dueMinor } = await this.ofBill(tenant, link.billId);
      const due = BigInt(dueMinor);
      const match = due < link.paidMinor! ? due : link.paidMinor!;
      if (match > 0n)
        await this.advances.apply(tenant, advance.id, {
          billId: link.billId,
          amountMinor: match.toString(),
          idempotencyKey: `paylink:${link.id}:apply`,
        });
      return this.patch(tenant, link.id, {
        status: 'posted',
        advanceId: advance.id,
        failure: null,
      });
    } catch (e) {
      // The money is in: the link stays "paid" and is booked on the next check.
      const failure = e instanceof Error ? e.message : 'It could not be booked';
      this.logger.warn(`Payment link ${link.id} not booked: ${failure}`);
      const now = await this.find(tenant, link.id);
      if (now.status === 'posted') return toApi(now);
      return this.patch(tenant, link.id, { failure: failure.slice(0, 255) });
    }
  }

  /** Every link still waiting, for the worker. */
  async checkAll(tenant: TenantContext): Promise<number> {
    const waiting = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ id: retailPaymentLink.id })
        .from(retailPaymentLink)
        .where(
          sql`${retailPaymentLink.status} in ('pending', 'paid') or (${retailPaymentLink.status} = 'unknown' and ${retailPaymentLink.providerId} is not null)`,
        )
        .orderBy(sql`${retailPaymentLink.lastCheckedAt} asc nulls first`)
        .limit(100),
    );
    let booked = 0;
    for (const { id } of waiting) {
      try {
        if ((await this.check(tenant, id)).status === 'posted') booked++;
      } catch (e) {
        this.logger.warn(
          `Payment link ${id} not checked: ${e instanceof Error ? e.message : 'unknown error'}`,
        );
      }
    }
    return booked;
  }

  private async find(tenant: TenantContext, id: string): Promise<Link> {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .select()
        .from(retailPaymentLink)
        .where(eq(retailPaymentLink.id, id));
      assertFound(row, 'Payment link');
      assertVisible(scope, row.branchId, 'Payment link');
      return row;
    });
  }

  private patch(tenant: TenantContext, id: string, set: Partial<Link>) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .update(retailPaymentLink)
        .set({ ...set, updatedAt: new Date() })
        .where(eq(retailPaymentLink.id, id))
        .returning();
      return toApi(row);
    });
  }
}
