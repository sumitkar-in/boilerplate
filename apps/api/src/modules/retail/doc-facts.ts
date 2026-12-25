import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { TaxService } from '../accounting';
import type { StockService } from '../inventory';

/** The HSN or SAC code and unit of each item, for the tax record of a purchase. */
export async function docFacts(
  db: NodePgDatabase,
  stock: StockService,
  taxes: TaxService,
  itemIds: string[],
) {
  const facts = await stock.itemFacts(db, itemIds);
  const hsn = await taxes.hsnCodes(
    db,
    [...facts.values()].flatMap((f) => (f.hsnCodeId ? [f.hsnCodeId] : [])),
  );
  return new Map(
    [...facts].map(([id, f]) => [
      id,
      {
        hsnCode: hsn.get(f.hsnCodeId ?? ''),
        unitCode: f.unitCode ?? undefined,
      },
    ]),
  );
}
