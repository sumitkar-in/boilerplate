import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pencil } from "lucide-react";
import {
  Button,
  Input,
  Modal,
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
} from "../api/retail";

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
  const [editName, setEditName] = useState("");
  const [editLedgerId, setEditLedgerId] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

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
      await createMode({ code: code.trim(), name: name.trim(), ledgerId });
      setCode("");
      setName("");
      setLedgerId("");
    });

  function openEdit(mode: PaymentMode) {
    setEditing(mode);
    setEditName(mode.name);
    setEditLedgerId(mode.ledgerId);
  }

  async function saveEdit() {
    if (!editing || !editName.trim() || !editLedgerId) return;
    setSavingEdit(true);
    await run(async () => {
      await updateMode(editing.id, {
        name: editName.trim(),
        ledgerId: editLedgerId,
      });
      setEditing(null);
    });
    setSavingEdit(false);
  }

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
              onClick={() => openEdit(m)}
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
      <div className="mt-3 grid grid-cols-1 sm:grid-cols-[1fr_2fr_2fr_auto] items-end gap-2 [&_.ui-field]:mb-0">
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
        <Button
          variant="primary"
          disabled={!code.trim() || !name.trim() || !ledgerId}
          onClick={() => void add()}
        >
          {t("retail.settings.addMode")}
        </Button>
      </div>

      <Modal
        isOpen={editing !== null}
        onClose={() => setEditing(null)}
        title={
          editing
            ? `${editing.name} (${editing.code})`
            : t("retail.settings.modes")
        }
        maxWidth="480px"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>
              {t("retail.cancel")}
            </Button>
            <Button
              variant="primary"
              disabled={savingEdit || !editName.trim() || !editLedgerId}
              onClick={() => void saveEdit()}
            >
              {t("retail.save")}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3 [&_.ui-field]:mb-0">
          <Input
            label={t("retail.settings.modeName")}
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            required
          />
          <SearchableSelect
            label={t("retail.settings.modeLedger")}
            value={editLedgerId}
            options={ledgerOptions}
            onValueChange={setEditLedgerId}
          />
        </div>
      </Modal>
    </section>
  );
}
