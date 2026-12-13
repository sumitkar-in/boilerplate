import { check } from 'k6';
import { jsonOrNull, makeRequest } from '../utils/api.js';

const headers = (token, tenantId) => ({
  Authorization: `Bearer ${token}`,
  'x-tenant-id': tenantId,
});

// Inventory lifecycle: UoM, category, item, warehouse, stock receipt, reports, and item history.
export function inventoryFlow(token, tenantId, index) {
  const h = headers(token, tenantId);
  const probe = makeRequest('GET', '/inventory/uoms', null, h);
  if (!probe || probe.status === 404) return;

  const suffix = `${index}-${__VU}-${__ITER}`;
  const post = (path, body) => jsonOrNull(makeRequest('POST', path, body, h));

  const uom = post('/inventory/uoms', {
    code: `U${suffix.slice(0, 12)}`,
    name: `Unit ${suffix}`,
    qtyScale: 0,
  });
  check(uom, { 'uom created': (u) => u && u.id });
  if (!uom || !uom.id) return;

  const category = post('/inventory/categories', {
    name: `Cat ${suffix}`,
  });
  check(category, { 'category created': (c) => c && c.id });

  const item = post('/inventory/items', {
    name: `Item ${suffix}`,
    kind: 'goods',
    baseUomId: uom.id,
    categoryId: category && category.id ? category.id : undefined,
    isStocked: true,
    reorderLevel: '5',
    reorderQty: '20',
  });
  check(item, { 'item created': (i) => i && i.id });
  if (!item || !item.id) return;

  makeRequest('GET', '/inventory/items', null, h);
  makeRequest('GET', '/inventory/item-history?type=tax', null, h);
  makeRequest('GET', '/inventory/reports/stock-on-hand', null, h);
  makeRequest('GET', '/inventory/reports/valuation', null, h);
  makeRequest('GET', '/inventory/reports/reorder', null, h);
  makeRequest('GET', '/inventory/reports/in-transit', null, h);
  makeRequest('GET', '/inventory/reports/transfer-register', null, h);
}
