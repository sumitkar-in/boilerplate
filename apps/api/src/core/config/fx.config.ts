import type { RoundingMode } from '../money';

const MODES: readonly RoundingMode[] = [
  'HALF_UP',
  'HALF_EVEN',
  'HALF_DOWN',
  'UP',
  'DOWN',
  'CEILING',
  'FLOOR',
];

/** How a converted amount is rounded to the base currency's minor unit. The default is declared here once. */
export function fxRounding(): RoundingMode {
  const mode = process.env.ACCOUNTING_FX_ROUNDING || 'HALF_EVEN';
  if (!MODES.includes(mode as RoundingMode))
    throw new Error(
      `ACCOUNTING_FX_ROUNDING must be one of ${MODES.join(', ')}, not ${mode}`,
    );
  return mode as RoundingMode;
}
