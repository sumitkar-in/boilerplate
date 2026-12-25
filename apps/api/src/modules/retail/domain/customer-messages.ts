const DAY = 86_400_000;

export const addDays = (day: string, days: number): string =>
  new Date(Date.parse(day) + days * DAY).toISOString().slice(0, 10);

export interface OpenBill {
  id: string;
  partyId: string;
  billNo: string;
  dueDate: string | null;
  currency: string;
  outstandingMinor: string;
}

/** Bills about to fall due (today included), and those already past due, by customer. */
export function splitDues(
  bills: OpenBill[],
  today: string,
  alertDays: number | null,
) {
  const until = alertDays === null ? null : addDays(today, alertDays);
  const due = bills.filter(
    (b) =>
      until !== null &&
      b.dueDate !== null &&
      b.dueDate >= today &&
      b.dueDate <= until,
  );
  const overdue = new Map<string, OpenBill[]>();
  for (const bill of bills) {
    if (bill.dueDate === null || bill.dueDate >= today) continue;
    overdue.set(bill.partyId, [...(overdue.get(bill.partyId) ?? []), bill]);
  }
  return { due, overdue };
}
