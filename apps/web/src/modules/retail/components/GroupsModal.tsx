import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  Modal,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { createGroup, listGroups, removeGroup } from "../api/customerExtras";

export function GroupsModal({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("retail.failed");
  const { data, reload } = useAsyncData(listGroups, failed);
  const [name, setName] = useState("");

  const run = async (change: () => Promise<unknown>) => {
    try {
      await change();
      await reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  };

  return (
    <Modal isOpen onClose={onClose} title={t("retail.customers.groups")}>
      <div className="flex flex-col gap-2 [&_.ui-field]:mb-0!">
        {(data ?? []).map((g) => (
          <div key={g.id} className="flex items-center justify-between gap-2">
            <span>{g.name}</span>
            <Button
              variant="ghost"
              onClick={() => void run(() => removeGroup(g.id))}
            >
              {t("retail.remove")}
            </Button>
          </div>
        ))}
        <div className="flex items-end gap-2">
          <Input
            label={t("retail.customers.groupName")}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button
            variant="outline"
            disabled={!name.trim()}
            onClick={() =>
              void run(async () => {
                await createGroup(name);
                setName("");
              })
            }
          >
            {t("retail.customers.addGroup")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
