export interface CrmCustomer {
  name: string;
  email: string;
  phone: string | null;
}

/**
 * The body of HubSpot's batch upsert, matched on email. Only what is filled in is named, so an empty field here
 * does not clear one kept there. A batch may not name an address twice: the last one given wins.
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
