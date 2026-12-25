import { createHmac, timingSafeEqual } from 'node:crypto';
import { currency, parse } from '../../../core/money';

export const STORE_PROVIDERS = ['shopify', 'woocommerce'] as const;
export type StoreProvider = (typeof STORE_PROVIDERS)[number];

export const SIGNATURE_HEADER: Record<StoreProvider, string> = {
  shopify: 'x-shopify-hmac-sha256',
  woocommerce: 'x-wc-webhook-signature',
};

/** Both shops sign the exact bytes they send: base64 of HMAC-SHA256 with the shared secret. */
export function signedBy(
  raw: Buffer,
  secret: string,
  signature: string | undefined,
): boolean {
  if (!signature) return false;
  const expected = createHmac('sha256', secret).update(raw).digest();
  const given = Buffer.from(signature, 'base64');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** WooCommerce checks a new webhook's address with this, unsigned. It carries nothing to act on. */
export const isSetupPing = (provider: StoreProvider, raw: Buffer) =>
  provider === 'woocommerce' && /^webhook_id=\d{1,20}$/.test(raw.toString());

export interface StoreLine {
  sku: string;
  name: string;
  quantity: number;
  /** The whole line before discounts, a decimal in the order currency. */
  gross: string;
  /** Money off the whole line. */
  discount: string;
}

export interface StoreOrderContent {
  currency: string;
  total: string;
  shipping: string;
  taxIncluded: boolean;
  /** Where the goods go, for the tax: ISO country and the shop's state code. No other address is kept. */
  country: string;
  state: string;
  lines: StoreLine[];
}

export interface StoreOrder {
  externalId: string;
  number: string;
  orderedOn: string;
  paid: boolean;
  cancelled: boolean;
  partRefunded: boolean;
  /** When the shop last changed the order; the time of receipt when it does not say. */
  changedAt: Date;
  content: StoreOrderContent;
}

export class StoreOrderError extends Error {}

/** ISO 3166-2 codes that shops send where the Indian state list is abbreviated differently. */
const SHOP_STATE_CODES: Record<string, string> = {
  'IN-UT': 'UK',
  'IN-OR': 'OD',
  'IN-CT': 'CG',
  'IN-TG': 'TS',
  'IN-DH': 'DD',
  'IN-DN': 'DD',
};
export const shopState = (country: string, state: string) =>
  SHOP_STATE_CODES[`${country}-${state}`.toUpperCase()] ?? state;

type Json = Record<string, unknown>;

const rows = (v: unknown): Json[] => (Array.isArray(v) ? (v as Json[]) : []);
const DECIMAL = /^\d{1,15}(\.\d{1,8})?$/;
const text = (v: unknown, max: number) =>
  (typeof v === 'string' || typeof v === 'number' ? String(v) : '')
    .trim()
    .slice(0, max);
const amount = (v: unknown, what: string) => {
  const s = text(v ?? '0', 30) || '0';
  if (!DECIMAL.test(s)) throw new StoreOrderError(`Unreadable ${what}`);
  return s;
};
const day = (v: unknown) => {
  const d = text(v, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d))
    throw new StoreOrderError('Unreadable order date');
  return d;
};
const quantity = (v: unknown) => {
  if (!Number.isInteger(v) || (v as number) <= 0)
    throw new StoreOrderError('Unreadable quantity');
  return v as number;
};
const time = (v: unknown) => {
  const t = new Date(text(v, 40));
  return Number.isNaN(t.getTime()) ? new Date() : t;
};
const object = (v: unknown) => (v && typeof v === 'object' ? (v as Json) : {});

const PLACES = 8;
const scaled = (s: string) => {
  const [whole, fraction = ''] = s.split('.');
  return BigInt(whole + fraction.padEnd(PLACES, '0'));
};
const unscaled = (n: bigint) => {
  const s = n.toString().padStart(PLACES + 1, '0');
  const fraction = s.slice(-PLACES).replace(/0+$/, '');
  return s.slice(0, -PLACES) + (fraction ? `.${fraction}` : '');
};
const sum = (...values: string[]) =>
  unscaled(values.reduce((t, v) => t + scaled(v), 0n));
const difference = (from: string, take: string) => {
  const d = scaled(from) - scaled(take);
  return unscaled(d > 0n ? d : 0n);
};

/** A decimal as the shop writes it, in the currency's minor units; more places than it has are refused. */
export function minorOf(decimal: string, code: string): bigint {
  const trimmed = decimal.includes('.')
    ? decimal.replace(/0+$/, '').replace(/\.$/, '')
    : decimal;
  return parse(trimmed, 'en-US', currency(code)).minor;
}

/**
 * The bill's unit price and line discount, in minor units, that give the shop's line amount exactly: a price that
 * does not divide evenly is rounded up and the difference taken off the line.
 */
export function unitAndDiscount(
  gross: bigint,
  discount: bigint,
  count: number,
): { unit: bigint; off: bigint } {
  const n = BigInt(count);
  const unit = (gross + n - 1n) / n;
  return { unit, off: unit * n - gross + discount };
}

function shopify(o: Json): StoreOrder | null {
  // The shop's own test orders are not sales.
  if (o.test === true) return null;
  const status = text(o.financial_status, 30);
  const lines = rows(o.line_items).map((l) => {
    const count = quantity(l.quantity);
    // Discount codes and automatic discounts are listed as allocations; the line's own figure may leave them out.
    const allocated = rows(l.discount_allocations).map((a) =>
      amount(a.amount, 'discount'),
    );
    return {
      sku: text(l.sku, 64),
      name: text(l.name ?? l.title, 120),
      quantity: count,
      gross: unscaled(scaled(amount(l.price, 'price')) * BigInt(count)),
      discount: allocated.length
        ? sum(...allocated)
        : amount(l.total_discount, 'discount'),
    };
  });
  const charged = rows(o.shipping_lines);
  const shipping = charged.every((s) => s.discounted_price !== undefined)
    ? sum(...charged.map((s) => amount(s.discounted_price, 'shipping')))
    : amount(
        object(object(o.total_shipping_price_set).shop_money).amount,
        'shipping',
      );
  const to = object(o.shipping_address ?? o.billing_address);
  return {
    externalId: text(o.id, 64),
    number: text(o.name ?? o.order_number, 64),
    orderedOn: day(o.created_at),
    paid: status === 'paid' || status === 'partially_refunded',
    cancelled:
      Boolean(o.cancelled_at) || status === 'refunded' || status === 'voided',
    partRefunded: status === 'partially_refunded',
    changedAt: time(o.updated_at),
    content: {
      currency: text(o.currency, 3),
      total: amount(o.total_price, 'total'),
      shipping,
      taxIncluded: o.taxes_included === true,
      country: text(to.country_code, 2),
      state: text(to.province_code, 10),
      lines,
    },
  };
}

function woocommerce(o: Json): StoreOrder {
  const status = text(o.status, 30);
  const taxIncluded = o.prices_include_tax === true;
  // The line's subtotal is before coupons; both it and the total are without tax.
  const lines = rows(o.line_items).map((l) => {
    const subtotal = amount(l.subtotal, 'subtotal');
    const total = amount(l.total, 'line total');
    const gross = taxIncluded
      ? sum(subtotal, amount(l.subtotal_tax, 'tax'))
      : subtotal;
    const net = taxIncluded ? sum(total, amount(l.total_tax, 'tax')) : total;
    return {
      sku: text(l.sku, 64),
      name: text(l.name, 120),
      quantity: quantity(l.quantity),
      gross,
      discount: difference(gross, net),
    };
  });
  const shipping = amount(o.shipping_total, 'shipping');
  const shipped = object(o.shipping);
  const to = text(shipped.country, 2) ? shipped : object(o.billing);
  // Cash on delivery reaches "processing" before any money does.
  const paid =
    status === 'completed' ||
    (status === 'processing' &&
      text(o.payment_method, 30) !== 'cod' &&
      Boolean(o.date_paid));
  return {
    externalId: text(o.id, 64),
    number: text(o.number ?? o.id, 64),
    orderedOn: day(o.date_created),
    paid,
    // A failed payment can be tried again, so it is only unpaid.
    cancelled: status === 'cancelled' || status === 'refunded',
    partRefunded: rows(o.refunds).length > 0,
    changedAt: time(
      o.date_modified_gmt ? `${text(o.date_modified_gmt, 30)}Z` : '',
    ),
    content: {
      currency: text(o.currency, 3),
      total: amount(o.total, 'total'),
      shipping: taxIncluded
        ? sum(shipping, amount(o.shipping_tax, 'shipping tax'))
        : shipping,
      taxIncluded,
      country: text(to.country, 2),
      state: text(to.state, 10),
      lines,
    },
  };
}

/** The order in a delivery, or nothing when the delivery is about something else. */
export function readOrder(
  provider: StoreProvider,
  body: unknown,
): StoreOrder | null {
  if (!body || typeof body !== 'object') return null;
  const o = body as Json;
  if (o.id === undefined || !Array.isArray(o.line_items)) return null;
  const order = provider === 'shopify' ? shopify(o) : woocommerce(o);
  if (
    order &&
    (!order.externalId || !/^[A-Z]{3}$/.test(order.content.currency))
  )
    throw new StoreOrderError('The order has no id or currency');
  return order;
}
