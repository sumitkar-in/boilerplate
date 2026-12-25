import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  Switch,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { BranchSelect } from "../../../accounting";
import { addTerminal, listTerminals, setTerminal } from "../../api/register";

export function TerminalSettings() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("retail.failed");
  const { data, reload } = useAsyncData(listTerminals, failed);
  const [name, setName] = useState("");
  const [branchId, setBranch] = useState("");

  async function run(job: () => Promise<unknown>) {
    try {
      await job();
      await reload();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  }

  return (
    <section className="flex max-w-md flex-col gap-3 [&_.ui-field]:mb-0">
      <h3 className="font-semibold">{t("retail.register.terminals")}</h3>
      {(data ?? []).map((x) => (
        <Switch
          key={x.id}
          checked={x.isActive}
          label={x.name}
          onChange={(on) => void run(() => setTerminal(x.id, on))}
        />
      ))}
      <Input
        label={t("retail.register.terminalName")}
        value={name}
        maxLength={64}
        onChange={(e) => setName(e.target.value)}
      />
      <BranchSelect value={branchId} onChange={setBranch} />
      <Button
        variant="outline"
        disabled={!name.trim()}
        onClick={() =>
          void run(async () => {
            await addTerminal({
              name: name.trim(),
              ...(branchId ? { branchId } : {}),
            });
            setName("");
          })
        }
      >
        {t("retail.register.addTerminal")}
      </Button>
    </section>
  );
}
