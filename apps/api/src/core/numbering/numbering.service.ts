import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { numberSeries } from '../database/schema/tenant-schema';
import { assertSeriesKeys, formatNumber } from './format';

export interface SeriesOptions {
  /** Applied the first time the series is created; later changes need an explicit admin action. */
  prefix?: string;
  padding?: number;
}

export interface IssuedNumber {
  value: bigint;
  formatted: string;
}

/**
 * Gapless numbering. Limits: it is gapless only if documents are CANCELLED, never deleted, and the
 * caller owns what a "period" is (fiscal year, month, '' for none).
 */
@Injectable()
export class NumberingService {
  /**
   * Must be called with the caller's transaction handle (`db.transaction(tx => ...)`). The series row is
   * locked with FOR UPDATE until that transaction ends, so a rollback hands the number back (no gap) and
   * concurrent issuers queue up. Never use a Postgres SEQUENCE for this: sequences skip on rollback.
   */
  async next(
    tx: NodePgDatabase,
    seriesKey: string,
    periodKey = '',
    options: SeriesOptions = {},
  ): Promise<IssuedNumber> {
    assertSeriesKeys(seriesKey, periodKey);
    await tx
      .insert(numberSeries)
      .values({
        seriesKey,
        periodKey,
        prefix: options.prefix ?? '',
        padding: options.padding ?? 0,
      })
      .onConflictDoNothing();
    const [row] = await tx
      .select()
      .from(numberSeries)
      .where(
        and(
          eq(numberSeries.seriesKey, seriesKey),
          eq(numberSeries.periodKey, periodKey),
        ),
      )
      .for('update');
    const value = row.lastNumber + 1n;
    await tx
      .update(numberSeries)
      .set({ lastNumber: value, updatedAt: new Date() })
      .where(eq(numberSeries.id, row.id));
    return { value, formatted: formatNumber(row.prefix, value, row.padding) };
  }
}
