import { useTranslation } from "react-i18next";
import {
  Button,
  Card,
  NarrationField,
  useAccess,
  useToast,
} from "@boilerplate/ui-common";
import type { LedgerOption } from "../../api/documents";
import type { EntryKind, PostedVoucher } from "../../api/vouchers";
import type { VoucherDraft } from "../../api/drafts";
import { DraftButtons } from "./DraftButtons";
import { EntryFields } from "./EntryFields";
import { useVoucherEntry } from "./useVoucherEntry";

type Props = {
  kind: EntryKind;
  voucherTypeId: string;
  currency: string;
  ledgers: LedgerOption[];
  onPosted: (voucher: PostedVoucher) => void;
  /** What a new voucher starts filled with, when copying another. */
  startFrom?: VoucherDraft["payload"];
  /** Set while editing a saved draft. */
  draft?: VoucherDraft;
  needsApproval: boolean;
};

/** Journal, payment, receipt or contra. The server checks the balance, the period lock and the numbering. */
export function VoucherEntryForm({
  kind,
  voucherTypeId,
  currency,
  ledgers,
  onPosted,
  draft,
  startFrom,
  needsApproval,
}: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { canWrite } = useAccess();
  const f = useVoucherEntry(
    kind,
    voucherTypeId,
    currency,
    draft?.payload ?? startFrom,
  );
  const usable = ledgers.filter((l) => !l.isSystem);

  async function onSubmit() {
    const problem = f.problem();
    if (problem) return showToast(t(problem), "error");
    try {
      const v = await f.submit();
      showToast(
        t(
          v.replayed
            ? "accounting.documents.replayed"
            : "accounting.documents.posted",
          { number: v.number },
        ),
        "success",
      );
      f.reset();
      onPosted(v);
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.documents.failed"),
        "error",
      );
    }
  }

  if (f.unsupported)
    return (
      <Card>
        <p role="alert" className="text-sm">
          {t("accounting.drafts.cannotEdit")}
        </p>
      </Card>
    );

  return (
    <Card>
      <div className="flex flex-col gap-4">
        <EntryFields kind={kind} f={f} ledgers={usable} currency={currency} />
        <NarrationField
          label={t("accounting.documents.narration")}
          kind={kind}
          value={f.narration}
          onChange={f.setNarration}
        />
        <div>
          <div className="flex flex-wrap gap-2">
            {!draft && !needsApproval && (
              <Button
                variant="primary"
                isLoading={f.saving}
                disabled={!canWrite}
                onClick={() => void onSubmit()}
              >
                {t(
                  f.saving
                    ? "accounting.documents.posting"
                    : "accounting.documents.post",
                )}
              </Button>
            )}
            <DraftButtons
              f={f}
              draftId={draft?.id}
              needsApproval={needsApproval}
              disabled={!canWrite}
            />
          </div>
          {!canWrite && (
            <p className="text-sm">{t("accounting.documents.readOnly")}</p>
          )}
        </div>
      </div>
    </Card>
  );
}
