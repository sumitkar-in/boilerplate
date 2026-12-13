import { useCallback, useState } from "react";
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
import type { EntryKind, PostedVoucher } from "../api/vouchers";
import { VoucherEntryForm } from "../components/voucher/VoucherEntryForm";

const KINDS: EntryKind[] = ["journal", "payment", "receipt", "contra"];

/** Manual vouchers: journal, payment, receipt and contra. Each posts a voucher; there is no editing. */
export function VoucherEntryPage() {
  const { t } = useTranslation();
  const [kind, setKind] = useState<EntryKind>("payment");
  const [last, setLast] = useState<PostedVoucher | null>(null);
  const load = useCallback(
    async () => ({
      periods: await getPeriods(),
      types: (
        await listVoucherTypes({ limit: 200, sortBy: "code", sortDir: "asc" })
      ).rows,
      ledgers: (await listLedgers()).rows,
    }),
    [],
  );
  const { data, loading, error, reload } = useAsyncData(
    load,
    t("accounting.loadFailed"),
  );
  const currency = data?.periods.baseCurrency ?? null;
  const type = data?.types.find((x) => x.kind === kind && x.isActive);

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
          items={KINDS.map((k) => ({
            id: k,
            label: t(`accounting.voucherTypes.kinds.${k}`),
          }))}
          activeId={kind}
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
            key={kind}
            kind={kind}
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
