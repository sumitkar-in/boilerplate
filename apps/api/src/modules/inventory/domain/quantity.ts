/** Quantities are integers scaled by the unit's decimal places, so no float ever holds stock. */
export class QuantityError extends Error {}

/** "2.5" at 3 decimal places is 2500n. More decimals than the unit allows is refused, never rounded. */
export function parseQuantity(text: string, scale: number): bigint {
  const match = /^(-?)(\d{1,12})(?:\.(\d+))?$/.exec(text);
  if (!match) throw new QuantityError(`${text} is not a quantity`);
  const [, sign, whole, fraction = ''] = match;
  if (fraction.length > scale)
    throw new QuantityError(
      `${text} has more decimal places than the unit allows (${scale})`,
    );
  const units = BigInt(whole + fraction.padEnd(scale, '0'));
  return sign ? -units : units;
}

export function formatQuantity(units: bigint, scale: number): string {
  const digits = (units < 0n ? -units : units)
    .toString()
    .padStart(scale + 1, '0');
  const whole = digits.slice(0, digits.length - scale);
  const fraction = scale ? `.${digits.slice(-scale)}` : '';
  return `${units < 0n ? '-' : ''}${whole}${fraction}`;
}
