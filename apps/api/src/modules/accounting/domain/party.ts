import type { PartyKind } from '@boilerplate/contracts';

/** A broken party rule; the service maps it to 400. */
export class PartyRuleError extends Error {}

const CODE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/;

export function assertPartyCode(code: string): void {
  if (!CODE.test(code)) {
    throw new PartyRuleError(
      'Party code must be 1 to 40 letters, digits, dots, dashes or underscores, starting with a letter or digit',
    );
  }
}

/** Which sub-ledgers a party of this kind owns. */
export function ledgersFor(kind: PartyKind): {
  receivable: boolean;
  payable: boolean;
} {
  return {
    receivable: kind === 'customer' || kind === 'both',
    payable: kind === 'vendor' || kind === 'both',
  };
}

/** Schema limits: a party code is 40 characters at most (above) and a ledger code 64. */
export const LEDGER_CODE_MAX = 64;
export const PARTY_CODE_MAX = 40;

const CODE_TOKEN = '{code}';
const TEMPLATE_CHARS = /^[A-Za-z0-9._{}-]+$/;

/** A party ledger code template holds `{code}` once and, with the longest party code, still fits a ledger code. */
export function assertCodeTemplate(template: string): void {
  const parts = template.split(CODE_TOKEN);
  if (!TEMPLATE_CHARS.test(template) || parts.length !== 2) {
    throw new PartyRuleError(
      'The ledger code template must contain {code} once and only letters, digits, dots, dashes and underscores',
    );
  }
  if (template.length - CODE_TOKEN.length + PARTY_CODE_MAX > LEDGER_CODE_MAX) {
    throw new PartyRuleError(
      `The ledger code template is too long: the longest party code would not fit ${LEDGER_CODE_MAX} characters`,
    );
  }
}

/** The ledger code of a party from its control template, for example `R-{code}` and `C001` give `R-C001`. */
export const partyLedgerCode = (template: string, partyCode: string): string =>
  template.replace(CODE_TOKEN, partyCode);

/** Ledger name for a party: customer ledgers read "<name>", vendor ledgers too; the group says which. */
export const ledgerName = (partyName: string): string => partyName.trim();
