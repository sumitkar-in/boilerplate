import { OmitType } from '@nestjs/swagger';
import { PostVoucherDto } from './post-voucher.dto';

/** A draft is a posting request that has not been posted: the same fields, without the idempotency key. */
export class VoucherDraftDto extends OmitType(PostVoucherDto, [
  'idempotencyKey',
] as const) {}
