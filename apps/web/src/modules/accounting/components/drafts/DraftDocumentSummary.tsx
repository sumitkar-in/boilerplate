import { useTranslation } from "react-i18next";
import { MoneyDisplay } from "@boilerplate/ui-common";
import type { VoucherDraft } from "../../api/drafts";

/** What a note or write-off would do, for the person asked to approve it. */
export function DraftDocumentSummary({ draft }: { draft: VoucherDraft }) {
  const { t } = useTranslation();
  const { document, narration } = draft.payload;
  const about = draft.about;
  return (
    <div className="flex flex-col gap-1 text-sm">
      <p>{document && t(`accounting.drafts.document.${document.type}`)}</p>
      {about && (
        <>
          <p>
            {about.number} · {about.party}
          </p>
          {about.reason && (
            <p>{t(`accounting.registers.note.reasons.${about.reason}`)}</p>
          )}
          {about.ledger && <p>{about.ledger}</p>}
          <ul>
            {about.items.map((item, i) => (
              <li key={item.itemNo ?? i}>
                {item.itemNo !== undefined && `#${item.itemNo}: `}
                <MoneyDisplay
                  minorUnits={item.amountMinor}
                  currency={draft.currency}
                />
              </li>
            ))}
          </ul>
        </>
      )}
      {narration && <p>{narration}</p>}
    </div>
  );
}
