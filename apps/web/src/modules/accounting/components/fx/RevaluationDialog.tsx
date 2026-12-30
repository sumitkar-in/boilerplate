import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  Modal,
  localDay,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { useIdempotentKey } from "../../../../core/hooks/useIdempotentKey";
import {
  bookRevaluation,
  listFxBills,
  previewRevaluation,
  type Revaluation,
} from "../../api/fx";
import { RevaluationRows } from "./RevaluationRows";

/** The most recent foreign bills looked at for the currencies to ask a rate for. */
const BILLS = 200;

/** Values the open foreign bills at the rates of a period end; the books take it back the next day. */
export function RevaluationDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const keyFor = useIdempotentKey("fx-revalue");
  const load = useCallback(
    async () => [
      ...new Set(
        (await listFxBills({ limit: BILLS, offset: 0 })).rows.map(
          (b) => b.currency,
        ),
      ),
    ],
    [],
  );
  const { data: currencies } = useAsyncData(load, t("accounting.loadFailed"));
  const [asOf, setAsOf] = useState(() => localDay());
  const [rates, setRates] = useState<Record<string, string>>({});
  const [found, setFound] = useState<Revaluation | null>(null);
  const [busy, setBusy] = useState(false);
  const body = {
    asOf,
    rates: Object.entries(rates)
      .filter(([, rate]) => rate.trim())
      .map(([currency, rate]) => ({ currency, rate: rate.trim() })),
  };

  async function run(work: () => Promise<void>) {
    setBusy(true);
    try {
      await work();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.fx.failed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }
  const book = async () => {
    const { number } = await bookRevaluation({
      ...body,
      idempotencyKey: keyFor(body),
    });
    showToast(
      number
        ? t("accounting.fx.posted", { number })
        : t("accounting.itc.waiting"),
      "success",
    );
    onClose();
  };

  return (
    <Modal isOpen onClose={onClose} title={t("accounting.fx.revalue")}>
      <div className="flex flex-col gap-3 text-sm">
        <p>{t("accounting.fx.revalueHelp")}</p>
        <Input
          type="date"
          label={t("accounting.fx.asOf")}
          value={asOf}
          onChange={(e) => {
            setAsOf(e.target.value);
            setFound(null);
          }}
        />
        {(currencies ?? []).map((currency) => (
          <Input
            key={currency}
            inputMode="decimal"
            label={t("accounting.fx.rate", { currency })}
            value={rates[currency] ?? ""}
            onChange={(e) => {
              setRates({ ...rates, [currency]: e.target.value });
              setFound(null);
            }}
          />
        ))}
        {found && <RevaluationRows found={found} />}
        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={busy || !asOf}
            onClick={() =>
              void run(async () => setFound(await previewRevaluation(body)))
            }
          >
            {t("accounting.fx.preview")}
          </Button>
          <Button
            variant="primary"
            disabled={busy || !found || found.adjustmentMinor === "0"}
            onClick={() => void run(book)}
          >
            {t("accounting.fx.bookRevaluation")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
