import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { minorToDecimal } from "@boilerplate/contracts";
import {
  AsyncBoundary,
  Button,
  Card,
  MoneyDisplay,
  Tabs,
  useAsyncData,
} from "@boilerplate/ui-common";
import {
  listLedgers,
  listParties,
  type DocKind,
  type PostedDoc,
} from "../api/documents";
import { getPeriods } from "../api";
import { DocumentForm } from "../components/documents/DocumentForm";

const KINDS: DocKind[] = [
  "sales",
  "sales_return",
  "purchase",
  "purchase_return",
  "expense",
];

/** Enter a sales invoice, a purchase invoice or an expense. Each one posts a voucher; there is no editing. */
export function DocumentsPage() {
  const { t } = useTranslation();
  const [kind, setKind] = useState<DocKind>("sales");
  const [last, setLast] = useState<PostedDoc | null>(null);
  const load = useCallback(
    async () => ({
      periods: await getPeriods(),
      parties: (await listParties()).rows,
      ledgers: (await listLedgers()).rows,
    }),
    [],
  );
  const { data, loading, error, reload } = useAsyncData(
    load,
    t("accounting.loadFailed"),
  );
  const currency = data?.periods.baseCurrency ?? null;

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
            label: t(`accounting.documents.kinds.${k}`),
          }))}
          activeId={kind}
          onChange={(id) => {
            setKind(id as DocKind);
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
              {last.bills[0] && (
                <>
                  {" "}
                  ·{" "}
                  {t("accounting.documents.billCreated", {
                    billNo: last.bills[0].billNo,
                  })}
                </>
              )}
              {last.stockDocument && (
                <>
                  {" "}
                  ·{" "}
                  {t("accounting.documents.stockReturned", {
                    number: last.stockDocument.number,
                  })}
                </>
              )}
            </p>
            {last.warnings?.map((w) => (
              <p key={w.code} className="text-sm" role="alert">
                {t(`accounting.documents.warnings.${w.code}`, {
                  limit: minorToDecimal(w.limitMinor, w.currency),
                  exposure: minorToDecimal(w.exposureMinor, w.currency),
                  currency: w.currency,
                })}
              </p>
            ))}
            <div>
              <Button size="sm" variant="outline" onClick={() => setLast(null)}>
                {t("accounting.documents.dismiss")}
              </Button>
            </div>
          </Card>
        )}
        {data && currency ? (
          <DocumentForm
            key={kind}
            kind={kind}
            currency={currency}
            parties={data.parties}
            ledgers={data.ledgers}
            onPosted={setLast}
          />
        ) : (
          data && (
            <Card>
              <p className="text-sm">
                {t("accounting.documents.noBaseCurrency")}
              </p>
            </Card>
          )
        )}
      </div>
    </AsyncBoundary>
  );
}
