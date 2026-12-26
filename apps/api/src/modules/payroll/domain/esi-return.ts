import { toCsv } from '../../../core/common/csv';

export interface EsiMember {
  ipNumber: string;
  name: string;
  days: number;
  wageMinor: bigint;
  /** Set when they left in the month: DD/MM/YYYY. */
  lastWorkingDay?: string;
}

/**
 * The state insurance monthly contribution sheet. The columns follow published descriptions of the ESIC
 * upload template; unverified until a file passes the portal, which takes it saved as a spreadsheet.
 */
const HEADER = [
  'IP Number',
  'IP Name',
  'No of Days for which wages paid/payable during the month',
  'Total Monthly Wages',
  'Reason Code for Zero workings days',
  'Last Working Day',
];

export function esiSheet(members: EsiMember[]): string {
  return toCsv([
    HEADER,
    ...members.map((m) => [
      m.ipNumber,
      m.name,
      String(Math.ceil(m.days)),
      // Whole rupees, rounded to the nearest.
      String((m.wageMinor + 50n) / 100n),
      // Why nobody worked is for the person filing to say.
      '',
      m.lastWorkingDay ?? '',
    ]),
  ]);
}
