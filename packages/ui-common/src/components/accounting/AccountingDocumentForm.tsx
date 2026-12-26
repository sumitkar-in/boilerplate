import React from "react";
import { Button } from "../Button";
import { Card } from "../FeedbackContainers";
import { Input, SearchableSelect, Select } from "../FormControls";
import { MoneyDisplay } from "../Money";
import {
  DocumentItemsTable,
  type DocumentLineItem,
} from "./DocumentItemsTable";
import { NarrationField } from "./NarrationField";

export interface SelectOption {
  value: string;
  label: string;
}

export interface AccountingDocumentFormProps {
  kind: "sales" | "sales_return" | "purchase" | "purchase_return" | "expense" | "income";
  currency: string;
  date: string;
  dueDate: string;
  paidMode: "now" | "credit";
  onCredit: boolean;
  needsParty: boolean;
  partyId: string;
  partyLabel: string;
  billNo: string;
  paidFromLedgerId: string;
  narration: string;
  items: DocumentLineItem[];
  totalMinor: string;
  partyOptions: SelectOption[];
  paidFromOptions: SelectOption[];
  itemLedgerOptions: SelectOption[];
  canWrite?: boolean;
  ready?: boolean;
  saving?: boolean;
  labels?: {
    date?: string;
    dueDate?: string;
    payment?: string;
    paidNow?: string;
    onCredit?: string;
    selectParty?: string;
    selectLedger?: string;
    search?: string;
    billNo?: string;
    paidFrom?: string;
    ledger?: string;
    amount?: string;
    itemNarration?: string;
    removeItem?: string;
    addItem?: string;
    narration?: string;
    total?: string;
    post?: string;
    posting?: string;
    readOnly?: string;
  };
  onDateChange: (value: string) => void;
  onDueDateChange: (value: string) => void;
  onPaidModeChange: (value: "now" | "credit") => void;
  onPartyChange: (value: string) => void;
  onBillNoChange: (value: string) => void;
  onPaidFromChange: (value: string) => void;
  onItemsChange: (items: DocumentLineItem[]) => void;
  onAddItem: () => void;
  onNarrationChange: (value: string) => void;
  onSubmit: () => void;
  /** Rendered in the header field grid right after the date (e.g. branch picker). */
  headerExtra?: React.ReactNode;
  /** Rendered between the item lines and the narration, for module-specific fields such as tax. */
  extraContent?: React.ReactNode;
}

export const AccountingDocumentForm: React.FC<AccountingDocumentFormProps> = ({
  kind,
  currency,
  date,
  dueDate,
  paidMode,
  onCredit,
  needsParty,
  partyId,
  partyLabel,
  billNo,
  paidFromLedgerId,
  narration,
  items,
  totalMinor,
  partyOptions,
  paidFromOptions,
  itemLedgerOptions,
  canWrite = true,
  ready = true,
  saving = false,
  labels = {},
  onDateChange,
  onDueDateChange,
  onPaidModeChange,
  onPartyChange,
  onBillNoChange,
  onPaidFromChange,
  onItemsChange,
  onAddItem,
  onNarrationChange,
  onSubmit,
  headerExtra,
  extraContent,
}) => {
  const search = labels.search ?? "Search…";
  return (
    <Card>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Input
          type="date"
          label={labels.date ?? "Date"}
          value={date}
          onChange={(e) => onDateChange(e.target.value)}
        />
        {headerExtra}
        {(kind === "sales" ||
          kind === "purchase" ||
          ((kind === "expense" || kind === "income") && onCredit)) && (
          <Input
            type="date"
            label={labels.dueDate ?? "Due date"}
            value={dueDate}
            onChange={(e) => onDueDateChange(e.target.value)}
          />
        )}
        {(kind === "expense" || kind === "income") && (
          <Select
            label={labels.payment ?? "Payment"}
            value={paidMode}
            options={[
              { value: "now", label: labels.paidNow ?? "Paid now" },
              { value: "credit", label: labels.onCredit ?? "On credit" },
            ]}
            onChange={(e) =>
              onPaidModeChange(e.target.value as "now" | "credit")
            }
          />
        )}
        {needsParty && (
          <SearchableSelect
            label={partyLabel}
            value={partyId}
            options={partyOptions}
            placeholder={labels.selectParty ?? "Select party"}
            searchPlaceholder={search}
            onValueChange={onPartyChange}
          />
        )}
        {onCredit && kind !== "income" && (
          <Input
            label={labels.billNo ?? "Bill no."}
            value={billNo}
            maxLength={64}
            onChange={(e) => onBillNoChange(e.target.value)}
          />
        )}
        {(kind === "expense" || kind === "income") && paidMode === "now" && (
          <SearchableSelect
            label={labels.paidFrom ?? "Paid from"}
            value={paidFromLedgerId}
            options={paidFromOptions}
            placeholder={labels.selectLedger ?? "Select ledger"}
            searchPlaceholder={search}
            onValueChange={onPaidFromChange}
          />
        )}
      </div>

      <DocumentItemsTable
        items={items}
        onChange={onItemsChange}
        onAddItem={onAddItem}
        ledgerOptions={itemLedgerOptions}
        currency={currency}
        ledgerLabel={labels.ledger}
        amountLabel={labels.amount}
        narrationLabel={labels.itemNarration}
        selectLedgerPlaceholder={labels.selectLedger}
        searchPlaceholder={search}
        removeItemAriaLabel={labels.removeItem}
        addItemLabel={labels.addItem}
      />

      {extraContent}

      <NarrationField
        rows={2}
        label={labels.narration ?? "Narration"}
        kind={kind}
        value={narration}
        onChange={onNarrationChange}
      />

      <div className="flex items-center justify-between gap-4">
        <span className="text-sm">
          {labels.total ?? "Total"}{" "}
          <strong>
            <MoneyDisplay minorUnits={totalMinor} currency={currency} />
          </strong>
        </span>
        <Button
          variant="primary"
          disabled={!canWrite || !ready || saving}
          onClick={onSubmit}
        >
          {saving ? (labels.posting ?? "Posting…") : (labels.post ?? "Post")}
        </Button>
      </div>
      {!canWrite && (
        <p className="text-xs opacity-75">
          {labels.readOnly ?? "Read-only access"}
        </p>
      )}
    </Card>
  );
};
