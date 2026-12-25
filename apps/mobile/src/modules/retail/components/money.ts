import { formatMinorUnits } from '@boilerplate/ui-common';

export const money = (currency: string | null | undefined, minor: string) =>
  `${currency ?? ''} ${formatMinorUnits(minor)}`.trim();
