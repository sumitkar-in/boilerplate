import { useCallback, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  AsyncBoundary,
  Button,
  Card,
  MoneyDisplay,
  Tabs,
  useAsyncData,
} from "@boilerplate/ui-common";
import { getPeriods, listVoucherTypes } from "../api";
import { listLedgers } from "../api/documents";
import { getDraft, getDraftApproval } from "../api/drafts";
import type { EntryKind, PostedVoucher } from "../api/vouchers";
import { VoucherEntryForm } from "../components/voucher/VoucherEntryForm";

const KINDS: EntryKind[] = ["journal", "payment", "receipt", "contra"];

/** Manual vouchers: journal, payment, receipt and contra. Each posts a voucher; there is no editing. */
export function VoucherEntryPage() {
  const { t } = useTranslation();
  const [query] = useSearchParams();
  const [kind, setKind] = useState<EntryKind>(
    () => KINDS.find((k) => k === query.get("kind")) ?? "payment",
  );
  const [last, setLast] = useState<PostedVoucher | null>(null);
  const draftId = query.get("draft");
  // A copy starts a new voucher from a saved one: nothing of the original changes.
  const copyId = query.get("copy");
  const load = useCallback(
    async () => ({
      draft: draftId ? await getDraft(draftId) : undefined,
      copy: copyId ? await getDraft(copyId) : undefined,
      approval: await getDraftApproval(),
      periods: await getPeriods(),
      types: (
        await listVoucherTypes({ limit: 200, sortBy: "code", sortDir: "asc" })
      ).rows,
      ledgers: (await listLedgers()).rows,
    }),
    [draftId, copyId],
  );
  const { data, loading, error, reload } = useAsyncData(
    load,
    t("accounting.loadFailed"),
  );
  const currency = data?.periods.baseCurrency ?? null;
  const draft = data?.draft;
  const source = draft ?? data?.copy;
  const shown = (source?.kind as EntryKind | undefined) ?? kind;
  const type = data?.types.find((x) =>
    source
      ? x.id === source.payload.voucherTypeId
      : x.kind === shown && x.isActive,
  );

  return (
    <AsyncBoundary
      loading={loading}
      error={error}
      onRetry={() => void reload()}
      errorTitle={t("accounting.loadFailed")}
      retryLabel={t("accounting.documents.retry")}
    >
      <div className="flex flex-col gap-4">
        <Tabs
          items={(source ? [shown] : KINDS).map((k) => ({
            id: k,
            label: t(`accounting.voucherTypes.kinds.${k}`),
          }))}
          activeId={shown}
          onChange={(id) => {
            setKind(id as EntryKind);
            setLast(null);
          }}
        />
        {last && (
          <Card
            title={t("accounting.documents.posted", { number: last.number })}
          >
            <p className="text-sm">
              <MoneyDisplay
                minorUnits={last.totalMinor}
                currency={last.currency}
              />
            </p>
            <div>
              <Button size="sm" variant="outline" onClick={() => setLast(null)}>
                {t("accounting.documents.dismiss")}
              </Button>
            </div>
          </Card>
        )}
        {data && !currency && (
          <Card>
            <p className="text-sm">
              {t("accounting.documents.noBaseCurrency")}
            </p>
          </Card>
        )}
        {data && currency && !type && (
          <Card>
            <p className="text-sm">{t("accounting.entry.noType")}</p>
          </Card>
        )}
        {data && currency && type && (
          <VoucherEntryForm
            key={source?.id ?? shown}
            kind={shown}
            draft={draft}
            // Today's date and no reference: both belong to the new voucher.
            startFrom={
              data.copy && {
                ...data.copy.payload,
                voucherDate: new Date().toISOString().slice(0, 10),
                reference: undefined,
              }
            }
            needsApproval={data.approval.kinds.includes(shown)}
            voucherTypeId={type.id}
            currency={currency}
            ledgers={data.ledgers}
            onPosted={setLast}
          />
        )}
      </div>
    </AsyncBoundary>
  );
}
