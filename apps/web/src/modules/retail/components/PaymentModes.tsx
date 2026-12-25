import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pencil } from "lucide-react";
import {
  Button,
  Input,
  SearchableSelect,
  Switch,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { ledgerRefs } from "../api/refs";
import {
  createMode,
  listModes,
  updateMode,
  type PaymentMode,
  type PaymentModeKind,
} from "../api/retail";
import { ModeEditModal } from "./ModeEditModal";
import { ModeKindSelect } from "./ModeKindSelect";

/** Cash, card, UPI and so on: each mode names the cash or bank ledger the money lands in. */
export function PaymentModes() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("retail.failed");
  const { data: modes, reload } = useAsyncData(listModes, failed);
  const { data: ledgers } = useAsyncData(ledgerRefs, failed);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [ledgerId, setLedgerId] = useState("");
  const [editing, setEditing] = useState<PaymentMode | null>(null);
  const [kind, setKind] = useState<PaymentModeKind>("other");
  const ledgerById = new Map((ledgers ?? []).map((l) => [l.id, l.name]));
  const ledgerOptions = [
    { value: "", label: t("retail.choose") },
    ...(ledgers ?? []).map((l) => ({ value: l.id, label: l.name })),
  ];

  const run = async (job: () => Promise<unknown>) => {
    try {
      await job();
      await reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  };
  const add = () =>
    run(async () => {
      await createMode({
        code: code.trim(),
        name: name.trim(),
        ledgerId,
        kind,
      });
      setCode("");
      setName("");
      setLedgerId("");
    });

  return (
    <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
      <h2 className="mb-3 text-base font-semibold">
        {t("retail.settings.modes")}
      </h2>
      {(modes ?? []).map((m) => (
        <div
          key={m.id}
          className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] py-2"
        >
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium text-[var(--text-h)]">{m.name}</span>
            <span className="font-mono text-xs text-[var(--text-muted)]">
              {m.code}
            </span>
            {ledgerById.get(m.ledgerId) && (
              <span className="text-xs text-[var(--text-muted)]">
                → {ledgerById.get(m.ledgerId)}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Edit ${m.name}`}
              onClick={() => setEditing(m)}
            >
              <Pencil size={14} aria-hidden="true" />
            </Button>
            <Switch
              checked={m.isActive}
              ariaLabel={m.name}
              onChange={(v) =>
                void run(() => updateMode(m.id, { isActive: v }))
              }
            />
          </div>
        </div>
      ))}
      <div className="mt-3 grid grid-cols-1 sm:grid-cols-[1fr_2fr_2fr_1fr_auto] items-end gap-2 [&_.ui-field]:mb-0">
        <Input
          label={t("retail.settings.modeCode")}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <Input
          label={t("retail.settings.modeName")}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <SearchableSelect
          label={t("retail.settings.modeLedger")}
          value={ledgerId}
          options={ledgerOptions}
          onValueChange={setLedgerId}
        />
        <ModeKindSelect value={kind} onChange={setKind} />
        <Button
          variant="primary"
          disabled={!code.trim() || !name.trim() || !ledgerId}
          onClick={() => void add()}
        >
          {t("retail.settings.addMode")}
        </Button>
      </div>

      {editing && (
        <ModeEditModal
          mode={editing}
          ledgerOptions={ledgerOptions}
          onClose={() => setEditing(null)}
          onSave={(patch) =>
            run(async () => {
              await updateMode(editing.id, patch);
              setEditing(null);
            })
          }
        />
      )}
    </section>
  );
}
