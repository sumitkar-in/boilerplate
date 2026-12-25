/**
 * The earnings most Indian salaries are made of, as a starting point. Each is a fixed amount set per person; a
 * tenant renames them, turns them into formulas and gives them ledgers. Basic and dearness allowance carry the
 * wage tag that provident fund, gratuity, bonus and overtime are worked on.
 */
export const DEFAULT_COMPONENTS = [
  { code: 'BASIC', name: 'Basic', tags: ['basic'], sortOrder: 10 },
  { code: 'DA', name: 'Dearness allowance', tags: ['basic'], sortOrder: 20 },
  { code: 'HRA', name: 'House rent allowance', tags: ['hra'], sortOrder: 30 },
  { code: 'CONVEYANCE', name: 'Conveyance allowance', tags: [], sortOrder: 40 },
  { code: 'MEDICAL', name: 'Medical allowance', tags: [], sortOrder: 50 },
  { code: 'SPECIAL', name: 'Special allowance', tags: [], sortOrder: 60 },
].map((c) => ({
  ...c,
  kind: 'earning',
  calc: 'fixed',
  taxable: true,
  countsInGross: true,
}));
