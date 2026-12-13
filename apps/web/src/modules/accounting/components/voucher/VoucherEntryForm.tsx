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
import { EntryFields } from "./EntryFields";
import { useVoucherEntry } from "./useVoucherEntry";

type Props = {
  kind: EntryKind;
  voucherTypeId: string;
  currency: string;
  ledgers: LedgerOption[];
  onPosted: (voucher: PostedVoucher) => void;
};

/** Journal, payment, receipt or contra. The server checks the balance, the period lock and the numbering. */
export function VoucherEntryForm({
  kind,
  voucherTypeId,
  currency,
  ledgers,
  onPosted,
}: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { canWrite } = useAccess();
  const f = useVoucherEntry(kind, voucherTypeId, currency);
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
          {!canWrite && (
            <p className="text-sm">{t("accounting.documents.readOnly")}</p>
          )}
        </div>
      </div>
    </Card>
  );
}
