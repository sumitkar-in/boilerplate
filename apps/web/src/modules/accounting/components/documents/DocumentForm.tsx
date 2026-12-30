import { useTranslation } from "react-i18next";
import {
  AccountingDocumentForm,
  useAccess,
  useToast,
  Input,
} from "@boilerplate/ui-common";
import { getCompany } from "../../../../core/pages/settings/company/companyApi";
import type {
  DocInput,
  DocKind,
  LedgerOption,
  PartyOption,
  PostedDoc,
} from "../../api/documents";
import { useLoad } from "../../hooks";
import { BranchSelect } from "../branches/BranchSelect";
import { DocumentTaxFields } from "./DocumentTaxFields";
import { WithholdingField } from "./WithholdingField";
import { StockReturnEditor } from "./StockReturnEditor";
import { SuggestAccount } from "./SuggestAccount";
import {
  blankItem,
  useDocumentForm,
  type FormInitial,
} from "./useDocumentForm";

type Props = {
  kind: DocKind;
  currency: string;
  parties: PartyOption[];
  ledgers: LedgerOption[];
  onPosted?: (doc: PostedDoc) => void;
  /** Saves the input as a draft in place of posting it. */
  save?: (body: DocInput) => Promise<void>;
  initial?: FormInitial;
};

const ITEM_NATURES: Record<DocKind, LedgerOption["nature"][]> = {
  sales: ["income"],
  sales_return: ["income"],
  purchase: ["expense", "asset"],
  purchase_return: ["expense", "asset"],
  expense: ["expense"],
  income: ["income"],
};

/** One form for a sales invoice, a purchase invoice or an expense; the server builds and posts the voucher. */
export function DocumentForm({
  kind,
  currency,
  parties,
  ledgers,
  onPosted,
  save,
  initial,
}: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const f = useDocumentForm(kind, currency, initial);
  const { canWrite } = useAccess();
  const company = useLoad(getCompany);
  const branchAccounting = company.data?.branchAccounting ?? false;

  const partyLedgers = new Set(
    parties.flatMap((p) => [p.receivableLedgerId, p.payableLedgerId]),
  );
  const usable = ledgers.filter((l) => !l.isSystem && !partyLedgers.has(l.id));
  const wantKind =
    f.onCredit || kind === "purchase" || kind === "purchase_return"
      ? "vendor"
      : "customer";
  const partyOptions = parties
    .filter((p) => p.isActive && (p.kind === wantKind || p.kind === "both"))
    .map((p) => ({ value: p.id, label: `${p.code} ${p.name}` }));
  const paidFrom = usable
    .filter((l) => l.nature === "asset")
    .map((l) => ({ value: l.id, label: `${l.code} ${l.name}` }));
  const itemLedgers = usable
    .filter((l) => ITEM_NATURES[kind].includes(l.nature))
    .map((l) => ({ value: l.id, label: `${l.code} ${l.name}` }));

  async function onSubmit() {
    if (f.isFutureDate()) {
      showToast(t("accounting.documents.futureDate"), "error");
      return;
    }
    if (!f.amountsOk()) {
      showToast(t("accounting.documents.amountRequired"), "error");
      return;
    }
    if (!f.stockItemsOk()) {
      showToast(t("accounting.documents.stockRowIncomplete"), "error");
      return;
    }
    try {
      if (save) {
        await f.submit(save);
        return;
      }
      const doc = await f.submit();
      if (doc.awaitingApproval) {
        showToast(t("accounting.documents.awaitingApproval"), "success");
        f.reset();
        return;
      }
      showToast(
        t(
          doc.replayed
            ? "accounting.documents.replayed"
            : "accounting.documents.posted",
          { number: doc.number },
        ),
        "success",
      );
      f.reset();
      onPosted?.(doc);
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.documents.failed"),
        "error",
      );
    }
  }

  return (
    <AccountingDocumentForm
      kind={kind}
      currency={currency}
      date={f.date}
      dueDate={f.dueDate}
      paidMode={f.paidMode}
      onCredit={f.onCredit}
      needsParty={f.needsParty}
      partyId={f.partyId}
      partyLabel={t(
        wantKind === "vendor"
          ? "accounting.documents.vendor"
          : "accounting.documents.customer",
      )}
      billNo={f.billNo}
      paidFromLedgerId={f.paidFromLedgerId}
      narration={f.narration}
      items={f.items}
      totalMinor={f.total.toString()}
      partyOptions={partyOptions}
      paidFromOptions={paidFrom}
      itemLedgerOptions={itemLedgers}
      canWrite={canWrite}
      ready={f.ready}
      saving={f.saving}
      labels={{
        date: t("accounting.documents.date"),
        dueDate: t("accounting.documents.dueDate"),
        payment: t("accounting.documents.payment"),
        paidNow: t(
          kind === "income"
            ? "accounting.entries.receivedNow"
            : "accounting.documents.paidNow",
        ),
        onCredit: t("accounting.documents.onCredit"),
        selectParty: t("accounting.documents.selectParty"),
        selectLedger: t("accounting.documents.selectLedger"),
        search: t("accounting.documents.search"),
        billNo: t("accounting.documents.billNo"),
        paidFrom: t(
          kind === "income"
            ? "accounting.entries.receivedInto"
            : "accounting.documents.paidFrom",
        ),
        ledger: t("accounting.documents.ledger"),
        amount: t("accounting.documents.amount"),
        itemNarration: t("accounting.documents.itemNarration"),
        removeItem: t("accounting.documents.removeItem"),
        addItem: t("accounting.documents.addItem"),
        narration: t("accounting.documents.narration"),
        total: t("accounting.documents.total"),
        post: t(
          save ? "accounting.entries.save" : "accounting.documents.post",
        ),
        posting: t("accounting.documents.posting"),
        readOnly: t("accounting.documents.readOnly"),
      }}
      onDateChange={f.setDate}
      onDueDateChange={f.setDueDate}
      onPaidModeChange={f.setPaidMode}
      onPartyChange={f.setPartyId}
      onBillNoChange={f.setBillNo}
      onPaidFromChange={f.setPaidFrom}
      onItemsChange={f.setItems}
      onAddItem={() => f.setItems([...f.items, blankItem()])}
      onNarrationChange={f.setNarration}
      onSubmit={() => void onSubmit()}
      headerExtra={
        <>
          {branchAccounting && (
            <BranchSelect value={f.branchId} onChange={f.setBranchId} />
          )}
          {f.onCredit && kind !== "income" && (
            <Input
              type="date"
              label={t("accounting.documents.billDate")}
              value={f.billDate}
              max={f.date}
              onChange={(e) => f.setBillDate(e.target.value)}
            />
          )}
        </>
      }
      extraContent={
        <div className="flex flex-col gap-3">
          {kind === "expense" && (
            <SuggestAccount items={f.items} onChange={f.setItems} />
          )}
          <DocumentTaxFields kind={kind} form={f} currency={currency} />
          {f.needsParty &&
            kind !== "income" &&
            kind !== "sales_return" &&
            kind !== "purchase_return" && (
              <WithholdingField
                kind={kind === "sales" ? "tcs" : "tds"}
                partyId={f.partyId}
                value={f.withholdingSection}
                onChange={f.setWithholdingSection}
              />
            )}
          {(kind === "sales_return" || kind === "purchase_return") && (
            <StockReturnEditor
              direction={kind === "sales_return" ? "in" : "out"}
              items={f.stockItems}
              currency={currency}
              onChange={f.setStockItems}
            />
          )}
        </div>
      }
    />
  );
}
