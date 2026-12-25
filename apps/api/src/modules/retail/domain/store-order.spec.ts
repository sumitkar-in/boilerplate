import { createHmac } from 'node:crypto';
import {
  isSetupPing,
  minorOf,
  readOrder,
  signedBy,
  StoreOrderError,
  unitAndDiscount,
} from './store-order';

const sign = (raw: Buffer, secret: string) =>
  createHmac('sha256', secret).update(raw).digest('base64');

describe('online shop deliveries', () => {
  const raw = Buffer.from('{"id":1}');

  it('accepts only the exact bytes signed with the secret', () => {
    const good = sign(raw, 's3cret');
    expect(signedBy(raw, 's3cret', good)).toBe(true);
    expect(signedBy(raw, 'other', good)).toBe(false);
    expect(signedBy(Buffer.from('{"id":2}'), 's3cret', good)).toBe(false);
    expect(signedBy(raw, 's3cret', undefined)).toBe(false);
    expect(signedBy(raw, 's3cret', 'short')).toBe(false);
  });

  it('knows the WooCommerce setup ping and nothing like it', () => {
    expect(isSetupPing('woocommerce', Buffer.from('webhook_id=5'))).toBe(true);
    expect(isSetupPing('shopify', Buffer.from('webhook_id=5'))).toBe(false);
    expect(isSetupPing('woocommerce', Buffer.from('webhook_id=5&x=1'))).toBe(
      false,
    );
  });

  it('reads a Shopify order', () => {
    const order = readOrder('shopify', {
      id: 450789469,
      name: '#1001',
      created_at: '2026-06-01T10:00:00+05:30',
      currency: 'INR',
      total_price: '398.00',
      taxes_included: true,
      financial_status: 'paid',
      line_items: [{ sku: 'PEN', name: 'Pen', quantity: 2, price: '199.00' }],
    });
    expect(order).toMatchObject({
      externalId: '450789469',
      number: '#1001',
      orderedOn: '2026-06-01',
      paid: true,
      cancelled: false,
      content: { total: '398.00', shipping: '0', taxIncluded: true },
    });
  });

  const woo = {
    id: 12,
    number: '12',
    date_created: '2026-06-01T10:00:00',
    currency: 'INR',
    total: '270.00',
    status: 'processing',
    payment_method: 'razorpay',
    date_paid: '2026-06-01T10:01:00',
    line_items: [
      {
        sku: 'PEN',
        name: 'Pen',
        quantity: 3,
        subtotal: '300.00',
        total: '270.00',
      },
    ],
  };

  it('reads a WooCommerce order before coupons', () => {
    expect(readOrder('woocommerce', woo)).toMatchObject({
      paid: true,
      content: { lines: [{ gross: '300.00', discount: '30' }] },
    });
  });

  it('does not call cash on delivery or a failed payment paid', () => {
    const read = (o: object) => readOrder('woocommerce', { ...woo, ...o })!;
    expect(read({ payment_method: 'cod' }).paid).toBe(false);
    expect(read({ payment_method: 'cod', status: 'completed' }).paid).toBe(
      true,
    );
    expect(read({ status: 'failed' })).toMatchObject({
      paid: false,
      cancelled: false,
    });
    expect(read({ refunds: [{ id: 1 }] })).toMatchObject({
      cancelled: false,
      partRefunded: true,
    });
  });

  it('adds the tax back where the shop prices include it', () => {
    const order = readOrder('woocommerce', {
      ...woo,
      prices_include_tax: true,
      shipping_total: '50.00',
      shipping_tax: '9.00',
      line_items: [
        {
          sku: 'PEN',
          quantity: 3,
          subtotal: '84.75',
          subtotal_tax: '15.25',
          total: '84.75',
          total_tax: '15.25',
        },
      ],
    });
    expect(order?.content).toMatchObject({
      shipping: '59',
      taxIncluded: true,
      lines: [{ gross: '100', discount: '0' }],
    });
  });

  it('keeps a line amount that does not divide by its quantity', () => {
    const { unit, off } = unitAndDiscount(10000n, 0n, 3);
    expect(unit * 3n - off).toBe(10000n);
  });

  it('takes Shopify discounts from the allocations and drops test orders', () => {
    const order = {
      id: 1,
      created_at: '2026-06-01',
      currency: 'INR',
      total_price: '90.00',
      line_items: [
        {
          sku: 'PEN',
          quantity: 1,
          price: '100.00',
          total_discount: '0.00',
          discount_allocations: [{ amount: '10.00' }],
        },
      ],
    };
    expect(readOrder('shopify', order)?.content.lines[0].discount).toBe('10');
    expect(readOrder('shopify', { ...order, test: true })).toBeNull();
  });

  it('takes money exactly and refuses what it cannot', () => {
    expect(minorOf('199.00', 'INR')).toBe(19900n);
    expect(minorOf('30.00', 'JPY')).toBe(30n);
    expect(() => minorOf('33.33333333', 'INR')).toThrow();
    expect(() =>
      readOrder('shopify', {
        id: 1,
        created_at: '2026-06-01',
        currency: 'INR',
        total_price: '1e3',
        line_items: [],
      }),
    ).toThrow(StoreOrderError);
    expect(readOrder('shopify', { id: 1, title: 'a product' })).toBeNull();
  });
});
