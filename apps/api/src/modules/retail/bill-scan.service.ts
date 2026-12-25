import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AiService } from '../../core/ai/ai.service';
import { aiLimits } from '../../core/config/ai.config';
import { currency, exponentOf } from '../../core/money';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AccountingSettingsService } from '../accounting';
import { BILL_PROMPT, BILL_SCHEMA, readBill } from './domain/bill-scan';

const MAGIC = [
  Buffer.from([0x89, 0x50, 0x4e, 0x47]),
  Buffer.from([0xff, 0xd8, 0xff]),
];

/** Turns a photo of a supplier's bill into values for the purchase form. It saves and posts nothing. */
@Injectable()
export class BillScanService {
  constructor(
    private readonly ai: AiService,
    private readonly accounting: AccountingSettingsService,
  ) {}

  async scan(tenant: TenantContext, image?: Buffer) {
    if (!image || !MAGIC.some((m) => image.subarray(0, m.length).equals(m)))
      throw new BadRequestException('Send a PNG or JPEG photo of the bill');
    const { baseCurrency } = await this.accounting.get(tenant);
    if (!baseCurrency)
      throw new ConflictException('Set the base currency first');
    const source = await this.ai.readImage(tenant, image);
    const unreadable = () =>
      new UnprocessableEntityException(
        'The bill could not be read. Try a sharper, straight photo.',
      );
    if (!source) throw unreadable();
    const answer = await this.ai.complete(tenant, {
      system: BILL_PROMPT,
      prompt: source.slice(0, aiLimits().scanChars),
      format: BILL_SCHEMA,
    });
    const bill = readBill(answer, source, aiLimits().scanLines);
    if (!bill) throw unreadable();
    const scale = 10 ** exponentOf(currency(baseCurrency));
    return {
      ...bill,
      lines: bill.lines.map(({ unitPrice, ...line }) => ({
        ...line,
        unitCostMinor: unitPrice
          ? String(Math.round(Number(unitPrice) * scale))
          : '',
      })),
    };
  }
}
