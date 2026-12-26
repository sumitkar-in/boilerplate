const DAY_MS = 86_400_000;

/** Days of the notice period that will not be worked. */
export function noticeShortfall(
  submittedOn: string,
  lastWorkingDay: string,
  noticeDays: number,
): number {
  const served =
    (Date.parse(lastWorkingDay) - Date.parse(submittedOn)) / DAY_MS;
  return Math.max(0, noticeDays - Math.max(0, served));
}
