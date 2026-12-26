import type { VoucherDraftPayload } from './entities/voucher-draft';
import type { PostVoucherInput } from './posting.service';

/** A validated posting request (from the API or a stored draft) as the posting engine takes it. */
export const toPostInput = (
  dto: VoucherDraftPayload,
  idempotencyKey: string,
): PostVoucherInput => ({
  voucherTypeId: dto.voucherTypeId,
  seriesId: dto.seriesId,
  voucherDate: dto.voucherDate,
  currency: dto.currency,
  narration: dto.narration,
  reference: dto.reference,
  instrumentNo: dto.instrumentNo,
  instrumentDate: dto.instrumentDate,
  branchId: dto.branchId,
  idempotencyKey,
  lines: dto.lines.map((l) => ({
    ledgerId: l.ledgerId,
    side: l.side,
    minor: BigInt(l.minor),
    narration: l.narration,
    bill: l.bill,
    costCentres: l.costCentres?.map((c) => ({
      costCentreId: c.costCentreId,
      minor: BigInt(c.minor),
    })),
  })),
});
