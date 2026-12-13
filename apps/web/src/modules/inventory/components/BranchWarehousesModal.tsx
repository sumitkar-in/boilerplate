import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Checkbox,
  Input,
  Modal,
  StatusPill,
  useAccess,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { warehouses } from "../api/masters";

/** The server's largest page: a branch has far fewer warehouses than this. */
const PAGE = 500;

/** The warehouses of one branch, with a form to add another. A branch can hold any number of them. */
export function BranchWarehousesModal({
  branchId,
  branchName,
  onClose,
}: {
  branchId: string;
  branchName: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { canConfigure } = useAccess();
  const load = useCallback(
    () =>
      warehouses.list({
        limit: PAGE,
        offset: 0,
        filters: JSON.stringify([
          { field: "branchId", operator: "equals", value: branchId },
        ]),
      }),
    [branchId],
  );
  const { data, reload } = useAsyncData(load, t("inventory.loadFailed"));
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [isDefault, setIsDefault] = useState(false);
  const [saving, setSaving] = useState(false);

  async function add() {
    setSaving(true);
    try {
      await warehouses.create({
        code: code.trim(),
        name: name.trim(),
        branchId,
        isDefault,
      });
      showToast(t("inventory.saved"), "success");
      setCode("");
      setName("");
      setIsDefault(false);
      await reload();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("inventory.loadFailed"),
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
      title={t("inventory.warehouses.ofBranch", { branch: branchName })}
      maxWidth="40rem"
      footer={
        <Button variant="ghost" onClick={onClose}>
          {t("inventory.warehouses.close")}
        </Button>
      }
    >
      {data && data.rows.length === 0 && (
        <p className="text-sm">{t("inventory.warehouses.none")}</p>
      )}
      <ul className="mb-4 flex flex-col gap-1 text-sm">
        {(data?.rows ?? []).map((w) => (
          <li key={w.id} className="flex items-center gap-2">
            <span>
              {w.code} {w.name}
            </span>
            {w.isDefault && (
              <StatusPill
                label={t("inventory.warehouses.default")}
                tone="info"
                dot={false}
              />
            )}
            {!w.isActive && (
              <StatusPill
                label={t("inventory.inactive")}
                tone="neutral"
                dot={false}
              />
            )}
          </li>
        ))}
      </ul>
      {canConfigure && (
        <div className="grid grid-cols-2 items-end gap-3">
          <Input
            label={t("inventory.code")}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <Input
            label={t("inventory.name")}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Checkbox
            label={t("inventory.warehouses.default")}
            checked={isDefault}
            onChange={(e) => setIsDefault(e.target.checked)}
          />
          <Button
            variant="primary"
            disabled={saving || !code.trim() || !name.trim()}
            onClick={() => void add()}
          >
            {t("inventory.warehouses.add")}
          </Button>
        </div>
      )}
    </Modal>
  );
}
