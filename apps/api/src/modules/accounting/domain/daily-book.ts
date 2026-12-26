export type DayMovement = { date: string; received: bigint; paid: bigint };

/** Each day's opening is the day before's closing; only days with movement are listed. */
export function dailyBalances(opening: bigint, days: readonly DayMovement[]) {
  let balance = opening;
  return days.map((d) => {
    const row = {
      date: d.date,
      opening: balance,
      received: d.received,
      paid: d.paid,
      closing: balance + d.received - d.paid,
    };
    balance = row.closing;
    return row;
  });
}
