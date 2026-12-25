import { BadRequestException, Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { pointsBalance, pointsEarned, returnShare } from './domain/customer';
import { retailLoyalty } from './entities/customer';
import type { retailSettings } from './entities/retail';

type Settings = typeof retailSettings.$inferSelect;
type Sale = { id: string; partyId: string; billDate: string };

const after = (date: string, days: number | null) =>
  days === null
    ? null
    : new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);

/** Loyalty points. Every call runs inside the caller's transaction, with the bill that causes it. */
@Injectable()
export class LoyaltyService {
  async balance(db: NodePgDatabase, partyId: string, date: string) {
    const rows = await db
      .select()
      .from(retailLoyalty)
      .where(eq(retailLoyalty.partyId, partyId))
      // Rows of one bill share a time: spending comes before what that bill earns.
      .orderBy(asc(retailLoyalty.createdAt), asc(retailLoyalty.points));
    return pointsBalance(rows, date);
  }

  /** Refuses points that cannot be spent. The caller holds the customer's lock. */
  async assertSpendable(
    db: NodePgDatabase,
    cfg: Settings,
    partyId: string,
    points: number,
    date: string,
  ) {
    if (points < cfg.loyaltyMinRedeem)
      throw new BadRequestException(
        `At least ${cfg.loyaltyMinRedeem} points can be redeemed`,
      );
    const have = await this.balance(db, partyId, date);
    if (points > have)
      throw new BadRequestException(
        `The customer has ${Math.max(have, 0)} points`,
      );
  }

  async record(
    db: NodePgDatabase,
    cfg: Settings,
    sale: Sale,
    totalMinor: bigint,
    redeemed: number,
  ) {
    if (!cfg.loyaltyEnabled) return;
    const base = {
      partyId: sale.partyId,
      billId: sale.id,
      refId: sale.id,
      entryDate: sale.billDate,
    };
    if (redeemed > 0)
      await db
        .insert(retailLoyalty)
        .values({ ...base, kind: 'redeem', points: -redeemed });
    const earned = pointsEarned(totalMinor, cfg.loyaltyEarnPerMinor);
    if (earned > 0)
      await db.insert(retailLoyalty).values({
        ...base,
        kind: 'earn',
        points: earned,
        expiresOn: after(sale.billDate, cfg.loyaltyExpiryDays),
      });
  }

  /** Takes back the share of a bill's points that a return covers, and gives back the share it had spent. */
  async takeBack(
    db: NodePgDatabase,
    cfg: Settings,
    back: {
      billId: string;
      refId: string;
      date: string;
      billMinor: bigint;
      returnedBefore: bigint;
      returnedNow: bigint;
    },
  ) {
    const rows = await db
      .select()
      .from(retailLoyalty)
      .where(eq(retailLoyalty.billId, back.billId));
    for (const [from, kind] of [
      ['earn', 'reverse'],
      ['redeem', 'restore'],
    ] as const) {
      const made = rows.find((r) => r.kind === from);
      if (!made) continue;
      const share = returnShare(
        Math.abs(made.points),
        back.billMinor,
        back.returnedBefore,
        back.returnedNow,
      );
      if (share === 0) continue;
      await db.insert(retailLoyalty).values({
        partyId: made.partyId,
        billId: back.billId,
        refId: back.refId,
        kind,
        points: kind === 'reverse' ? -share : share,
        entryDate: back.date,
        expiresOn:
          kind === 'restore' ? after(back.date, cfg.loyaltyExpiryDays) : null,
      });
    }
  }
}
