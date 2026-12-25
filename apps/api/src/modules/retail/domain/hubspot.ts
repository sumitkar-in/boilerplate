export interface CrmCustomer {
  name: string;
  email: string;
  phone: string | null;
}

/**
 * The body of HubSpot's batch upsert, matched on email. A batch may not name an address twice: the last one given
 * wins. HubSpot does not support partial updates by email, so what it already holds for a contact may be replaced.
 */
export function upsertBody(customers: readonly CrmCustomer[]) {
  const byEmail = new Map(
    customers.map((c) => [c.email.trim().toLowerCase(), c]),
  );
  return {
    inputs: [...byEmail].map(([email, c]) => ({
      idProperty: 'email',
      id: email,
      properties: {
        email,
        firstname: c.name,
        ...(c.phone ? { phone: c.phone } : {}),
      },
    })),
  };
}
