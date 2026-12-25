/** A GST invoice number: at most 16 characters of letters, digits, "-" and "/". */
export const GST_NUMBER = /^[A-Za-z0-9/-]{1,16}$/;

export const gstNumberProblem = (number: string): string | null =>
  GST_NUMBER.test(number)
    ? null
    : `${number} is not a valid GST document number (16 letters, digits, "-" or "/"): shorten the prefix or the number length`;

/** What a zero-rated invoice has to say about itself, or null for an ordinary one. */
export function supplyEndorsement(category: string | undefined): string | null {
  const match = /^(sez|export)_(with|without)_tax$/.exec(category ?? '');
  if (!match) return null;
  const to = match[1] === 'sez' ? 'SEZ unit or developer' : 'export';
  const paid =
    match[2] === 'with'
      ? 'on payment of integrated tax'
      : 'under letter of undertaking without payment of integrated tax';
  return `Supply meant for ${to} ${paid}`;
}
