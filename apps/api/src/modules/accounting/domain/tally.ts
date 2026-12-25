import {
  TALLY_GROUP_BY_NATURE,
  TALLY_GROUP_BY_TEMPLATE,
  TALLY_VOUCHER_TYPES,
} from '../rules/presets/tally-groups';

export type TallyGroup = {
  id: string;
  name: string;
  nature: string;
  parentId: string | null;
  templateCode: string | null;
};
export type TallyLedger = {
  id: string;
  code: string;
  name: string;
  groupId: string;
};
export type TallyLine = {
  ledgerId: string;
  debitMinor: bigint;
  creditMinor: bigint;
};
export type TallyVoucher = {
  number: string;
  date: string;
  kind: string;
  narration: string;
  lines: TallyLine[];
};

const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
};
/** Escapes text and drops the control characters XML 1.0 cannot carry. */
const text = (value: string) =>
  value
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/[&<>"']/g, (c) => ENTITIES[c]);

const tag = (name: string, value: string) =>
  `<${name}>${text(value)}</${name}>`;

/** A decimal with the currency's own number of places, from integer minor units. */
export function tallyAmount(minor: bigint, exponent: number): string {
  const sign = minor < 0n ? '-' : '';
  const digits = String(minor < 0n ? -minor : minor).padStart(
    exponent + 1,
    '0',
  );
  return exponent === 0
    ? sign + digits
    : `${sign}${digits.slice(0, -exponent)}.${digits.slice(-exponent)}`;
}

/** The Tally group a chart group's ledgers go under, and the groups that have to be created for it. */
function placeGroups(groups: TallyGroup[]) {
  const byId = new Map(groups.map((g) => [g.id, g]));
  const created = new Map<string, string>();
  const place = (id: string): string => {
    const group = byId.get(id);
    if (!group) return TALLY_GROUP_BY_NATURE.asset;
    const own = TALLY_GROUP_BY_TEMPLATE[group.templateCode ?? ''];
    if (own) return own;
    const parent = group.parentId
      ? place(group.parentId)
      : TALLY_GROUP_BY_NATURE[group.nature];
    // A group with the name of its Tally parent is that parent.
    if (parent !== group.name) created.set(group.name, parent);
    return group.name;
  };
  return { place, created };
}

/**
 * One import file: the groups and ledgers the vouchers use, then the vouchers. Tally's convention: a debit is
 * "deemed positive" with a negative amount, a credit the other way round, so every voucher sums to zero.
 */
export function tallyXml(
  groups: TallyGroup[],
  ledgers: TallyLedger[],
  vouchers: TallyVoucher[],
  exponent: number,
): string {
  const { place, created } = placeGroups(groups);
  const seen = new Map<string, number>();
  for (const l of ledgers)
    seen.set(l.name.toLowerCase(), (seen.get(l.name.toLowerCase()) ?? 0) + 1);
  // Tally knows a ledger by its name alone, so a shared name carries the code.
  const nameOf = new Map(
    ledgers.map((l) => [
      l.id,
      seen.get(l.name.toLowerCase())! > 1 ? `${l.name} (${l.code})` : l.name,
    ]),
  );
  const ledgerXml = ledgers.map(
    (l) =>
      `<LEDGER NAME="${text(nameOf.get(l.id)!)}" ACTION="Create">` +
      tag('NAME', nameOf.get(l.id)!) +
      tag('PARENT', place(l.groupId)) +
      '</LEDGER>',
  );
  // `place` adds a group before its child, so parents come first.
  const groupXml = [...created].map(
    ([name, parent]) =>
      `<GROUP NAME="${text(name)}" ACTION="Create">` +
      tag('NAME', name) +
      tag('PARENT', parent) +
      '</GROUP>',
  );
  const voucherXml = vouchers.map((v) => {
    const type = TALLY_VOUCHER_TYPES[v.kind] ?? 'Journal';
    const lines = v.lines.map((line) => {
      const debit = line.debitMinor > 0n;
      return (
        '<LEDGERENTRIES.LIST>' +
        tag('LEDGERNAME', nameOf.get(line.ledgerId) ?? '') +
        tag('ISDEEMEDPOSITIVE', debit ? 'Yes' : 'No') +
        tag(
          'AMOUNT',
          tallyAmount(debit ? -line.debitMinor : line.creditMinor, exponent),
        ) +
        '</LEDGERENTRIES.LIST>'
      );
    });
    return (
      `<VOUCHER VCHTYPE="${type}" ACTION="Create">` +
      tag('DATE', v.date.replace(/-/g, '')) +
      tag('VOUCHERTYPENAME', type) +
      tag('VOUCHERNUMBER', v.number) +
      tag('PERSISTEDVIEW', 'Accounting Voucher View') +
      tag('ISINVOICE', 'No') +
      tag('NARRATION', v.narration) +
      lines.join('') +
      '</VOUCHER>'
    );
  });
  const messages = [...groupXml, ...ledgerXml, ...voucherXml]
    .map((body) => `<TALLYMESSAGE xmlns:UDF="TallyUDF">${body}</TALLYMESSAGE>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
<HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER>
<BODY><IMPORTDATA>
<REQUESTDESC><REPORTNAME>All Masters</REPORTNAME></REQUESTDESC>
<REQUESTDATA>
${messages}
</REQUESTDATA>
</IMPORTDATA></BODY>
</ENVELOPE>
`;
}
