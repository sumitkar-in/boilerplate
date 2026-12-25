import { Injectable } from '@nestjs/common';
import { and, eq, gte, isNotNull, lte, ne } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { BranchScope } from '../../core/org';
import { TaxService } from '../accounting';
import { StockService } from '../inventory';
import { inBranches } from './branch';
import {
  retailBill,
  retailBillLine,
  retailPurchase,
  retailPurchaseLine,
  retailReturn,
  retailReturnLine,
} from './entities/retail';
import { scaledOrNil } from './domain/returns';

// Only what a report reads: the invoice snapshot of a bill is large and would repeat on every line.
const billColumns = {
  id: retailBill.id,
  billDate: retailBill.billDate,
  returnedOn: retailBill.returnedOn,
  partyId: retailBill.partyId,
  branchId: retailBill.branchId,
  voucherId: retailBill.voucherId,
  stockDocumentId: retailBill.stockDocumentId,
};
const billLineColumns = {
  lineNo: retailBillLine.lineNo,
  itemId: retailBillLine.itemId,
  quantity: retailBillLine.quantity,
  amountMinor: retailBillLine.amountMinor,
};
const returnColumns = {
  returnDate: retailReturn.returnDate,
  partyId: retailReturn.partyId,
  stockDocumentId: retailReturn.stockDocumentId,
};
const returnLineColumns = {
  itemId: retailReturnLine.itemId,
  quantity: retailReturnLine.quantity,
  netMinor: retailReturnLine.netMinor,
  taxMinor: retailReturnLine.taxMinor,
};

/** A line of a sale or purchase with everything a report may group by. */
export type Line = {
  date: string;
  doc: string;
  partyId: string | null;
  branchId: string | null;
  itemId: string;
  quantity: bigint;
  net: bigint;
  tax: bigint;
  cost: bigint;
};

@Injectable()
export class ReportFactsService {
  constructor(
    private readonly taxes: TaxService,
    private readonly stock: StockService,
  ) {}

  /** Sales by bill date, less whole and item returns by the date they came back. */
  async sales(
    db: NodePgDatabase,
    scope: BranchScope,
    from: string,
    to: string,
  ): Promise<Line[]> {
    const mine = inBranches(retailBill.branchId, scope);
    const sold = await db
      .select({ bill: billColumns, line: billLineColumns })
      .from(retailBillLine)
      .innerJoin(retailBill, eq(retailBill.id, retailBillLine.billId))
      .where(
        and(
          gte(retailBill.billDate, from),
          lte(retailBill.billDate, to),
          ...mine,
        ),
      )
      .orderBy(retailBillLine.billId, retailBillLine.lineNo);
    const whole = await db
      .select({ bill: billColumns, line: billLineColumns })
      .from(retailBillLine)
      .innerJoin(retailBill, eq(retailBill.id, retailBillLine.billId))
      .where(
        and(
          isNotNull(retailBill.returnedOn),
          gte(retailBill.returnedOn, from),
          lte(retailBill.returnedOn, to),
          ...mine,
        ),
      )
      .orderBy(retailBillLine.billId, retailBillLine.lineNo);
    const all = [...sold, ...whole];
    const taxes = await this.taxes.amountsByLine(
      db,
      all.map((r) => r.bill.voucherId),
    );
    const costs = await this.stock.costByItem(
      db,
      all.flatMap((r) => r.bill.stockDocumentId ?? []),
    );
    // A document's cost of an item is given once, to its first line of that item.
    const cost = (
      document: string | null,
      itemId: string,
      used: Set<string>,
    ) => {
      const key = `${document}:${itemId}`;
      if (used.has(key)) return 0n;
      used.add(key);
      return costs.get(key) ?? 0n;
    };
    const line = (
      r: (typeof sold)[number],
      date: string,
      sign: bigint,
      used: Set<string>,
    ): Line => {
      const taxed = taxes.get(`${r.bill.voucherId}:${r.line.lineNo}`);
      return {
        date,
        doc: sign > 0n ? r.bill.id : '',
        partyId: r.bill.partyId,
        branchId: r.bill.branchId,
        itemId: r.line.itemId,
        quantity: sign * scaledOrNil(r.line.quantity),
        net: sign * (taxed?.net ?? r.line.amountMinor),
        tax: sign * (taxed?.tax ?? 0n),
        cost: sign * cost(r.bill.stockDocumentId, r.line.itemId, used),
      };
    };
    const once = new Set<string>();
    const back = new Set<string>();
    const out = [
      ...sold.map((r) => line(r, r.bill.billDate, 1n, once)),
      ...whole.map((r) => line(r, r.bill.returnedOn!, -1n, back)),
    ];

    const returns = await db
      .select({
        doc: returnColumns,
        line: returnLineColumns,
        bill: { partyId: retailBill.partyId, branchId: retailBill.branchId },
      })
      .from(retailReturnLine)
      .innerJoin(retailReturn, eq(retailReturn.id, retailReturnLine.returnId))
      .innerJoin(retailBill, eq(retailBill.id, retailReturn.sourceId))
      .where(
        and(
          eq(retailReturn.kind, 'sale'),
          gte(retailReturn.returnDate, from),
          lte(retailReturn.returnDate, to),
          ...mine,
        ),
      )
      .orderBy(retailReturnLine.returnId, retailReturnLine.lineNo);
    const restocked = await this.stock.costByItem(
      db,
      returns.flatMap((r) => r.doc.stockDocumentId ?? []),
    );
    const given = new Set<string>();
    for (const r of returns) {
      const key = `${r.doc.stockDocumentId}:${r.line.itemId}`;
      const value = given.has(key) ? 0n : (restocked.get(key) ?? 0n);
      given.add(key);
      out.push({
        date: r.doc.returnDate,
        doc: '',
        partyId: r.bill.partyId,
        branchId: r.bill.branchId,
        itemId: r.line.itemId,
        quantity: -scaledOrNil(r.line.quantity),
        net: -r.line.netMinor,
        tax: -r.line.taxMinor,
        // Goods coming back move stock in, so the value is already negative.
        cost: value,
      });
    }
    return out;
  }

  async purchases(
    db: NodePgDatabase,
    scope: BranchScope,
    from: string,
    to: string,
  ): Promise<Line[]> {
    const mine = inBranches(retailPurchase.branchId, scope);
    const bought = await db
      .select({
        doc: {
          id: retailPurchase.id,
          purchaseDate: retailPurchase.purchaseDate,
          partyId: retailPurchase.partyId,
          branchId: retailPurchase.branchId,
          voucherId: retailPurchase.voucherId,
        },
        line: {
          lineNo: retailPurchaseLine.lineNo,
          itemId: retailPurchaseLine.itemId,
          quantity: retailPurchaseLine.quantity,
          amountMinor: retailPurchaseLine.amountMinor,
        },
      })
      .from(retailPurchaseLine)
      .innerJoin(
        retailPurchase,
        eq(retailPurchase.id, retailPurchaseLine.purchaseId),
      )
      .where(
        and(
          ne(retailPurchase.status, 'cancelled'),
          gte(retailPurchase.purchaseDate, from),
          lte(retailPurchase.purchaseDate, to),
          ...mine,
        ),
      );
    const taxes = await this.taxes.amountsByLine(
      db,
      bought.map((r) => r.doc.voucherId),
    );
    const out: Line[] = bought.map((r) => {
      const taxed = taxes.get(`${r.doc.voucherId}:${r.line.lineNo}`);
      return {
        date: r.doc.purchaseDate,
        doc: r.doc.id,
        partyId: r.doc.partyId,
        branchId: r.doc.branchId,
        itemId: r.line.itemId,
        quantity: scaledOrNil(r.line.quantity),
        net: taxed?.net ?? r.line.amountMinor,
        tax: taxed?.tax ?? 0n,
        cost: 0n,
      };
    });
    const returns = await db
      .select({
        doc: returnColumns,
        line: returnLineColumns,
        branchId: retailPurchase.branchId,
      })
      .from(retailReturnLine)
      .innerJoin(retailReturn, eq(retailReturn.id, retailReturnLine.returnId))
      .innerJoin(retailPurchase, eq(retailPurchase.id, retailReturn.sourceId))
      .where(
        and(
          eq(retailReturn.kind, 'purchase'),
          gte(retailReturn.returnDate, from),
          lte(retailReturn.returnDate, to),
          ...mine,
        ),
      );
    for (const r of returns)
      out.push({
        date: r.doc.returnDate,
        doc: '',
        partyId: r.doc.partyId,
        branchId: r.branchId,
        itemId: r.line.itemId,
        quantity: -scaledOrNil(r.line.quantity),
        net: -r.line.netMinor,
        tax: -r.line.taxMinor,
        cost: 0n,
      });
    return out;
  }
}
