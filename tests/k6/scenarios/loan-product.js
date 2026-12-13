import { check } from 'k6';
import { jsonOrNull, makeRequest } from '../utils/api.js';

export function createLoanProduct(token, tenantId, index) {
  const payload = {
    code: `Code ${index} - ${__VU}-${__ITER}`,
    name: `Name ${index} - ${__VU}-${__ITER}`,
  };

  const res = makeRequest('POST', '/loans/products', payload, {
    Authorization: `Bearer ${token}`,
    'x-tenant-id': tenantId,
  });

  check(res, {
    'loan product created': (r) => r && r.status === 201,
  });

  return jsonOrNull(res);
}

export function listLoanProducts(token, tenantId) {
  const res = makeRequest('GET', '/loans/products', null, {
    Authorization: `Bearer ${token}`,
    'x-tenant-id': tenantId,
  });

  check(res, {
    'loan products listed': (r) => r && r.status === 200,
  });

  return jsonOrNull(res);
}

export function updateLoanProduct(token, tenantId, id) {
  const payload = {
    code: `Updated code for ${id}`,
  };

  const res = makeRequest('PATCH', `/loans/products/${id}`, payload, {
    Authorization: `Bearer ${token}`,
    'x-tenant-id': tenantId,
  });

  check(res, {
    'loan product updated': (r) => r && r.status === 200,
  });
}

export function deleteLoanProduct(token, tenantId, id) {
  const res = makeRequest('DELETE', `/loans/products/${id}`, null, {
    Authorization: `Bearer ${token}`,
    'x-tenant-id': tenantId,
  });

  check(res, {
    'loan product deleted': (r) => r && r.status === 200,
  });
}
