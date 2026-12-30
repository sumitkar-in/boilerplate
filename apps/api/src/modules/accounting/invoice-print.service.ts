import { Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { toBuffer } from 'qrcode';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EinvoiceService } from './einvoice.service';
import { acBill } from './entities/bill';
import { acEinvoice } from './entities/einvoice';
import { acLedger } from './entities/ledger';
import { acParty } from './entities/party';
import { acVoucher, acVoucherLine } from './entities/voucher';
import type { TaxInvoicePrint } from './prints/tax-invoice.print';

const OUTWARD = ['sales', 'sales_return'];

/** Gathers what the printed tax invoice or credit note shows; every figure is as it was posted. */
@Injectable()
export class InvoicePrintService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly einvoices: EinvoiceService,
  ) {}

  async printData(
    tenant: TenantContext,
    voucherId: string,
  ): Promise<TaxInvoicePrint> {
    // Reads as not found outside the caller's branches.
    const source = await this.einvoices.source(tenant, voucherId);
    if (!OUTWARD.includes(source.kind))
      throw new NotFoundException('Only a sales invoice or credit note prints');
    const { voucher, lines, bill, issued, reversed } =
      await this.tenantDb.withTenantDb(tenant, async (db) => {
        const [v] = await db
          .select()
          .from(acVoucher)
          .where(eq(acVoucher.id, voucherId));
        const [undone] = await db
          .select({ id: acVoucher.id })
          .from(acVoucher)
          .where(eq(acVoucher.reversalOfId, voucherId));
        const [due] = await db
          .select({ dueDate: acBill.dueDate })
          .from(acBill)
          .where(eq(acBill.voucherId, voucherId));
        const [irn] = await db
          .select()
          .from(acEinvoice)
          .where(
            and(
              eq(acEinvoice.voucherId, voucherId),
              eq(acEinvoice.docType, 'einvoice'),
              eq(acEinvoice.status, 'generated'),
            ),
          );
        const rows = await db
          .select({ line: acVoucherLine, ledger: acLedger.name })
          .from(acVoucherLine)
          .innerJoin(acLedger, eq(acLedger.id, acVoucherLine.ledgerId))
          .where(eq(acVoucherLine.voucherId, voucherId))
          .orderBy(asc(acVoucherLine.lineNo));
        const partyLedgers = rows.length
          ? await db
              .select({ id: acParty.receivableLedgerId })
              .from(acParty)
              .where(
                inArray(
                  acParty.receivableLedgerId,
                  rows.map((r) => r.line.ledgerId),
                ),
              )
          : [];
        const own = new Set(partyLedgers.map((p) => p.id));
        return {
          voucher: v,
          bill: due,
          issued: irn,
          reversed: !!undone,
          lines: rows.map((r) => ({
            text: r.line.narration || r.ledger,
            minor:
              r.line.debitMinor > 0n ? r.line.debitMinor : r.line.creditMinor,
            isParty: own.has(r.line.ledgerId),
          })),
        };
      });
    const items = lines.filter((l) => !l.isParty);
    return {
      ...source,
      branchId: voucher.branchId,
      totalMinor: lines
        .filter((l) => l.isParty)
        .reduce((s, l) => s + l.minor, 0n),
      dueDate: bill?.dueDate ?? null,
      narration: voucher.narration,
      // The items are posted first and in order; one that does not match its line is left without words.
      descriptions: source.items.map((item, i) =>
        items[i]?.minor === item.taxableMinor ? items[i].text : '',
      ),
      isReversed: reversed,
      irn: issued?.reference
        ? {
            number: issued.reference,
            ackNo: issued.ackNo,
            qr: issued.signedQr
              ? await toBuffer(issued.signedQr, { margin: 0 })
              : null,
          }
        : undefined,
    };
  }
}
