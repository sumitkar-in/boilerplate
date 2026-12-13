import { check } from 'k6';
import { jsonOrNull, makeRequest } from '../utils/api.js';

const headers = (token, tenantId) => ({
  Authorization: `Bearer ${token}`,
  'x-tenant-id': tenantId,
});

/** An HR profile belongs to an employee: create the employee, then its profile. Returns { id: employeeId }. */
export function createHrProfile(token, tenantId, index) {
  const tag = `${index}-${__VU}-${__ITER}`;
  const employee = jsonOrNull(
    makeRequest(
      'POST',
      '/employees',
      { name: `HR k6 ${tag}`, phone: `+9199${String(__VU).padStart(4, '0')}${String(__ITER).padStart(4, '0')}`, email: `hr-k6-${tag}@example.com` },
      headers(token, tenantId),
    ),
  );
  if (!employee) return null;
  const res = makeRequest(
    'POST',
    '/people/profiles',
    { employeeId: employee.id, joiningDate: '2026-01-01', designation: `Designation ${tag}` },
    headers(token, tenantId),
  );
  check(res, { 'hr profile created': (r) => r && r.status === 201 });
  return { id: employee.id };
}

export function listHrProfiles(token, tenantId) {
  const res = makeRequest('GET', '/people/profiles', null, headers(token, tenantId));
  check(res, { 'hr profiles listed': (r) => r && r.status === 200 });
}

export function updateHrProfile(token, tenantId, id) {
  const res = makeRequest(
    'PATCH',
    `/people/profiles/${id}`,
    { designation: `Updated designation for ${id}` },
    headers(token, tenantId),
  );
  check(res, { 'hr profile updated': (r) => r && r.status === 200 });
}

/** Profiles are never deleted (their history is append-only); the test employee is removed instead. */
export function deleteHrProfile(token, tenantId, id) {
  const res = makeRequest('DELETE', `/employees/${id}`, null, headers(token, tenantId));
  check(res, { 'hr test employee deleted': (r) => r && r.status === 200 });
}
