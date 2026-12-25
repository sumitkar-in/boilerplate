import { PAYMENT_MODE_KINDS, type PaymentModeKind } from '../entities/retail';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { IsMoneyMinor } from '../../../core/money';

/** The most lines on one counter bill or purchase entry. */
export const MAX_RETAIL_LINES = 200;
const QUANTITY = /^\d{1,12}(\.\d{1,4})?$/;
const ROUNDING = ['HALF_UP', 'HALF_EVEN', 'HALF_DOWN', 'UP', 'DOWN'];

class KeyDto {
  @ApiProperty({ description: 'Sent again on a retry so nothing posts twice.' })
  @IsString()
  @MinLength(8)
  @MaxLength(100)
  idempotencyKey!: string;
}

export class BillLineDto {
  @ApiProperty()
  @IsUUID()
  itemId!: string;

  @ApiProperty({ example: '2.5' })
  @Matches(QUANTITY)
  quantity!: string;

  @ApiProperty({ description: 'Price of one unit in minor units.' })
  @IsMoneyMinor()
  unitPriceMinor!: string;

  @ApiPropertyOptional({
    description: 'Money off the whole line, minor units.',
  })
  @IsOptional()
  @IsMoneyMinor()
  discountMinor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  taxCodeId?: string | null;

  @ApiPropertyOptional({
    description:
      'The lot, serial or IMEI sold; needed for an item tracked by lot.',
  })
  @IsOptional()
  @IsUUID()
  lotId?: string;
}

export class BillPaymentDto {
  @ApiProperty()
  @IsUUID()
  modeId!: string;

  @ApiProperty()
  @IsMoneyMinor()
  amountMinor!: string;

  @ApiPropertyOptional({ description: 'UTR, card slip or transaction id.' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  reference?: string;
}

export class BillPreviewDto {
  @ApiPropertyOptional({ description: 'Loyalty points to take off this bill.' })
  @IsOptional()
  @IsInt()
  @Min(1)
  redeemPoints?: number;

  @ApiProperty({ example: '2026-12-13' })
  @IsDateString()
  billDate!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ description: 'A customer, when the buyer is known.' })
  @IsOptional()
  @IsUUID()
  partyId?: string;

  @ApiPropertyOptional({ description: 'Prices already include tax.' })
  @IsOptional()
  @IsBoolean()
  priceInclusive?: boolean;

  @ApiPropertyOptional({
    description: 'Money off the whole bill, before tax.',
  })
  @IsOptional()
  @IsMoneyMinor()
  billDiscountMinor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(32)
  couponCode?: string;

  @ApiProperty({ type: [BillLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_RETAIL_LINES)
  @ValidateNested({ each: true })
  @Type(() => BillLineDto)
  lines!: BillLineDto[];
}

export class CreateBillDto extends BillPreviewDto {
  @ApiPropertyOptional({
    description: 'Answers to the bill fields, by field id.',
  })
  @IsOptional()
  @IsObject()
  customFields?: Record<string, string>;

  @ApiPropertyOptional({ description: 'The employee who made the sale.' })
  @IsOptional()
  @IsUUID()
  salespersonId?: string;

  @ApiPropertyOptional({ description: "One of the customer's addresses." })
  @IsOptional()
  @IsUUID()
  shipToId?: string;

  @ApiPropertyOptional({ description: 'Defaults to the retail settings.' })
  @IsOptional()
  @IsUUID()
  warehouseId?: string;

  @ApiPropertyOptional({ type: [BillPaymentDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => BillPaymentDto)
  payments?: BillPaymentDto[];

  @ApiPropertyOptional({ description: 'Number from this series.' })
  @IsOptional()
  @IsUUID()
  seriesId?: string;

  @ApiPropertyOptional({ description: 'The held draft this bill comes from.' })
  @IsOptional()
  @IsUUID()
  draftId?: string;

  @ApiPropertyOptional({
    description: 'A bill to take back and replace with this one.',
  })
  @IsOptional()
  @IsUUID()
  replacesBillId?: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  @MaxLength(100)
  idempotencyKey!: string;
}

export class ReturnBillDto extends KeyDto {
  @ApiProperty({ example: '2026-12-14' })
  @IsDateString()
  returnDate!: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

export class PurchaseLineDto {
  @ApiProperty()
  @IsUUID()
  itemId!: string;

  @ApiProperty({ example: '10' })
  @Matches(QUANTITY)
  quantity!: string;

  @ApiProperty({ description: 'Cost of one unit in minor units, without tax.' })
  @IsMoneyMinor()
  unitCostMinor!: string;

  @ApiPropertyOptional({
    description: 'Money off the whole line, minor units.',
  })
  @IsOptional()
  @IsMoneyMinor()
  discountMinor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  taxCodeId?: string | null;
}

export class CreatePurchaseDto extends KeyDto {
  @ApiProperty()
  @IsUUID()
  partyId!: string;

  @ApiProperty({ description: "The supplier's own bill number." })
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  supplierBillNo!: string;

  @ApiProperty({ example: '2026-12-13' })
  @IsDateString()
  purchaseDate!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiProperty({ type: [PurchaseLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_RETAIL_LINES)
  @ValidateNested({ each: true })
  @Type(() => PurchaseLineDto)
  lines!: PurchaseLineDto[];
}

/** One lot (batch, serial or IMEI) of the quantity received on a line. */
export class GrnLotDto {
  @ApiProperty({ example: '10' })
  @Matches(QUANTITY)
  quantity!: string;

  @ApiProperty({ description: 'Batch number, serial number or IMEI.' })
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  lotNo!: string;

  @ApiPropertyOptional({ description: 'Second IMEI of a dual SIM phone.' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  imei2?: string;

  @ApiPropertyOptional({ example: '2027-06-30' })
  @IsOptional()
  @IsDateString()
  expiryDate?: string;

  @ApiPropertyOptional({ example: '2026-06-30' })
  @IsOptional()
  @IsDateString()
  mfgDate?: string;

  @ApiPropertyOptional({ description: 'Sale price of one unit, minor units.' })
  @IsOptional()
  @IsMoneyMinor()
  salePriceMinor?: string;

  @ApiPropertyOptional({ description: 'Values of the lot fields, by code.' })
  @IsOptional()
  @IsObject()
  attributes?: Record<string, unknown>;
}

export class GrnLineDto {
  @ApiProperty()
  @IsUUID()
  purchaseLineId!: string;

  @ApiProperty({ example: '10' })
  @Matches(QUANTITY)
  quantity!: string;

  @ApiPropertyOptional({
    type: [GrnLotDto],
    description:
      'For an item tracked by lot: the lots that make up the quantity (their quantities add up to it).',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => GrnLotDto)
  lots?: GrnLotDto[];
}

export class CreateGrnDto extends KeyDto {
  @ApiProperty()
  @IsUUID()
  warehouseId!: string;

  @ApiProperty({ example: '2026-12-14' })
  @IsDateString()
  receiptDate!: string;

  @ApiProperty({ type: [GrnLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_RETAIL_LINES)
  @ValidateNested({ each: true })
  @Type(() => GrnLineDto)
  lines!: GrnLineDto[];
}

export class UpdateRetailSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  receiptShowLogo?: boolean;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  receiptTerms?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  signatoryName?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'A PNG or JPEG data URL, printed above the signatory.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(60000)
  signatureImage?: string | null;

  @ApiPropertyOptional({
    description:
      'Bills at or above this total need approval. Empty means no limit.',
  })
  @IsOptional()
  @Matches(/^[1-9]\d{0,14}$/)
  approvalAboveMinor?: string | null;

  @ApiPropertyOptional({ description: 'Refuse cash without an open drawer.' })
  @IsOptional()
  @IsBoolean()
  requireRegister?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cashDifferenceLedgerId?: string;

  @ApiPropertyOptional({ description: 'Where cash in and out is booked.' })
  @IsOptional()
  @IsUUID()
  cashMovementLedgerId?: string;

  @ApiPropertyOptional({ description: 'Empty means no limit.' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  memberDiscountLimitBp?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  adminDiscountLimitBp?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1440)
  discountApprovalMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  loyaltyEnabled?: boolean;

  @ApiPropertyOptional({ description: 'Spend, in minor units, for one point.' })
  @IsOptional()
  @Matches(/^[1-9]\d{0,11}$/)
  loyaltyEarnPerMinor?: string;

  @ApiPropertyOptional({ description: 'What one point takes off a bill.' })
  @IsOptional()
  @Matches(/^[1-9]\d{0,11}$/)
  loyaltyPointValueMinor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  loyaltyMinRedeem?: number;

  @ApiPropertyOptional({
    nullable: true,
    description: 'null: points do not lapse.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3650)
  loyaltyExpiryDays?: number | null;

  @ApiPropertyOptional({ enum: ['warn', 'block'] })
  @IsOptional()
  @IsIn(['warn', 'block'])
  creditLimitAction?: 'warn' | 'block';

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  salesLedgerId?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description:
      'Where a purchase return books the gap between stock cost and purchase cost.',
  })
  @IsOptional()
  @IsUUID()
  purchaseVarianceLedgerId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  defaultWarehouseId?: string | null;

  @ApiPropertyOptional({ enum: ROUNDING })
  @IsOptional()
  @IsIn(ROUNDING)
  roundingMode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[A-Za-z0-9/_-]{0,12}$/)
  billPrefix?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[A-Za-z0-9/_-]{0,12}$/)
  purchasePrefix?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[A-Za-z0-9/_-]{0,12}$/)
  grnPrefix?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[A-Za-z0-9/_-]{0,12}$/)
  salesReturnPrefix?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[A-Za-z0-9/_-]{0,12}$/)
  purchaseReturnPrefix?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  codePadding?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[A-Za-z0-9/_-]{0,12}$/)
  advancePrefix?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  invoiceTitle?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  invoiceTerms?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  invoiceFooter?: string | null;

  @ApiPropertyOptional({ enum: ['A4', 'A5'] })
  @IsOptional()
  @IsIn(['A4', 'A5'])
  invoicePaper?: 'A4' | 'A5';

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  invoiceShowHsn?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  invoiceShowDiscount?: boolean;

  @ApiPropertyOptional({
    description:
      'Let a bill sell more than is on hand; the shortfall moves no stock.',
  })
  @IsOptional()
  @IsBoolean()
  allowWithoutStock?: boolean;
}

const VPA = /^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9.-]{1,63}$/;

export class CreatePaymentModeDto {
  @ApiProperty()
  @IsString()
  @Matches(/^[A-Za-z0-9._-]{1,32}$/)
  code!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name!: string;

  @ApiProperty({ description: 'The cash or bank ledger the money lands in.' })
  @IsUUID()
  ledgerId!: string;

  @ApiPropertyOptional({ enum: PAYMENT_MODE_KINDS })
  @IsOptional()
  @IsIn(PAYMENT_MODE_KINDS)
  kind?: PaymentModeKind;

  @ApiPropertyOptional({ description: 'The UPI ID money is paid to.' })
  @IsOptional()
  @Matches(VPA)
  upiVpa?: string | null;

  @ApiPropertyOptional({ description: 'The name payers see.' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  upiPayeeName?: string | null;
}

export class UpdatePaymentModeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ledgerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ enum: PAYMENT_MODE_KINDS })
  @IsOptional()
  @IsIn(PAYMENT_MODE_KINDS)
  kind?: PaymentModeKind;

  @ApiPropertyOptional({ description: 'The UPI ID money is paid to.' })
  @IsOptional()
  @Matches(VPA)
  upiVpa?: string | null;

  @ApiPropertyOptional({ description: 'The name payers see.' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  upiPayeeName?: string | null;
}

export class CashierReportQueryDto {
  @ApiProperty({ example: '2026-12-01' })
  @IsDateString()
  from!: string;

  @ApiProperty({ example: '2026-12-31' })
  @IsDateString()
  to!: string;
}

export class DayReportQueryDto {
  @ApiProperty({ example: '2026-12-13' })
  @IsDateString()
  date!: string;
}
