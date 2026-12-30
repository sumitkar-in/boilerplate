import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Modal,
  useAsyncData,
  useToast,
  localDay,
} from "@boilerplate/ui-common";
import { useIdempotentKey } from "../../../../core/hooks/useIdempotentKey";
import { listLedgers, listParties } from "../../api/documents";
import { listTaxCodes } from "../../api/tax";
import { createFxInvoice, type FxInvoiceBody } from "../../api/fx";
import { partyLedgerIds } from "./partyLedgerIds";
import { ForeignHeader, type Head } from "./ForeignHeader";
import { ForeignLines, type ForeignLine } from "./ForeignLines";

const today = () => localDay();
const EMPTY: ForeignLine = { ledgerId: "", foreignMinor: "0" };

/** A sales or purchase invoice in another currency; the server converts it at the rate entered. */
export function ForeignInvoiceDialog({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const keyFor = useIdempotentKey("fx-invoice");
  const load = useCallback(
    () =>
      Promise.all([
        listParties(),
        listLedgers(),
        listTaxCodes({ limit: 500, offset: 0, sortBy: "code" }),
      ]),
    [],
  );
  const { data } = useAsyncData(load, t("accounting.loadFailed"));
  const [kind, setKind] = useState<FxInvoiceBody["kind"]>("sales");
  const [head, setHead] = useState<Head>({
    partyId: "",
    date: today(),
    currency: "USD",
    rate: "",
    billNo: "",
    dueDate: "",
    branchId: "",
  });
  const setBranch = useCallback(
    (branchId: string) => setHead((h) => ({ ...h, branchId })),
    [],
  );
  const [lines, setLines] = useState<ForeignLine[]>([EMPTY]);
  const [saving, setSaving] = useState(false);
  const sells = kind === "sales";
  const parties = (data?.[0].rows ?? []).filter(
    (p) => p.isActive && p.kind !== (sells ? "vendor" : "customer"),
  );
  const own = partyLedgerIds(data?.[0].rows ?? []);
  const ledgers = (data?.[1].rows ?? [])
    .filter((l) => !l.isSystem && !own.has(l.id))
    .filter((l) =>
    sells ? l.nature === "income" : ["expense", "asset"].includes(l.nature),
  );
  const ready =
    head.partyId &&
    head.rate &&
    head.currency.length === 3 &&
    (sells || head.billNo) &&
    lines.every((l) => l.ledgerId && BigInt(l.foreignMinor || "0") > 0n);

  async function submit() {
    const body: FxInvoiceBody = {
      kind,
      partyId: head.partyId,
      date: head.date,
      currency: head.currency,
      rate: head.rate,
      ...(sells ? {} : { billNo: head.billNo }),
      ...(head.dueDate ? { dueDate: head.dueDate } : {}),
      ...(head.branchId ? { branchId: head.branchId } : {}),
      ...(lines.some((l) => l.taxCodeId) ? { reverseCharge: true } : {}),
      items: lines,
    };
    setSaving(true);
    try {
      const posted = await createFxInvoice({
        ...body,
        idempotencyKey: keyFor(body),
      });
      showToast(t("accounting.fx.posted", { number: posted.number }), "success");
      onDone();
      onClose();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.fx.failed"),
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t("accounting.fx.newInvoice")}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t("accounting.receivables.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={saving || !ready}
            onClick={() => void submit()}
          >
            {t("accounting.fx.post")}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-xs opacity-75">{t("accounting.fx.noGst")}</p>
        <ForeignHeader
          kind={kind}
          head={head}
          parties={parties}
          onKind={(next) => {
            setKind(next);
            setHead({ ...head, partyId: "" });
            setLines([EMPTY]);
          }}
          onChange={setHead}
          onBranch={setBranch}
        />
        <ForeignLines
          lines={lines}
          ledgers={ledgers}
          currency={head.currency}
          taxCodes={
            sells ? [] : (data?.[2].rows ?? []).filter((c) => c.isActive)
          }
          onChange={setLines}
        />
      </div>
    </Modal>
  );
}
