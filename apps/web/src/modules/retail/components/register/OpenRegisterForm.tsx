import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  MoneyInput,
  SearchableSelect,
  useAsyncData,
} from "@boilerplate/ui-common";
import { BranchSelect } from "../../../accounting";
import { listTerminals, openRegister } from "../../api/register";
import { listModes } from "../../api/retail";

const TERMINAL_KEY = "retail.terminal";

type Props = {
  currency: string;
  run: (job: () => Promise<unknown>) => Promise<void>;
};

export function OpenRegisterForm({ currency, run }: Props) {
  const { t } = useTranslation();
  const failed = t("retail.failed");
  const { data: modes } = useAsyncData(listModes, failed);
  const [till, setTill] = useState("Main");
  const [modeId, setMode] = useState("");
  const [branchId, setBranch] = useState("");
  const [openingMinor, setOpening] = useState("0");
  const { data: terminals } = useAsyncData(listTerminals, failed);
  const inUse = (terminals ?? []).filter((x) => x.isActive);
  // This machine remembers which terminal it is.
  const [terminalId, setTerminal] = useState(
    () => localStorage.getItem(TERMINAL_KEY) ?? "",
  );
  const terminal = inUse.find((x) => x.id === terminalId);
  const options = (list: Array<{ id: string; name: string }>) => [
    { value: "", label: t("retail.choose") },
    ...list.map((x) => ({ value: x.id, label: x.name })),
  ];

  return (
    <div className="flex max-w-md flex-col gap-3 [&_.ui-field]:mb-0">
      {inUse.length > 0 ? (
        <SearchableSelect
          label={t("retail.register.terminal")}
          value={terminal?.id ?? ""}
          options={options(inUse)}
          onValueChange={setTerminal}
        />
      ) : (
        <>
          <Input
            label={t("retail.register.till")}
            value={till}
            maxLength={64}
            onChange={(e) => setTill(e.target.value)}
          />
          <BranchSelect value={branchId} onChange={setBranch} />
        </>
      )}
      <SearchableSelect
        label={t("retail.register.cashMode")}
        value={modeId}
        options={options((modes ?? []).filter((m) => m.kind === "cash"))}
        onValueChange={setMode}
      />
      <MoneyInput
        label={t("retail.register.opening")}
        currency={currency}
        value={openingMinor}
        onChange={setOpening}
      />
      <Button
        variant="primary"
        disabled={!modeId || (inUse.length > 0 ? !terminal : !till.trim())}
        onClick={() => {
          if (terminal) localStorage.setItem(TERMINAL_KEY, terminal.id);
          void run(() =>
            openRegister({
              ...(terminal ? { terminalId: terminal.id } : {}),
              till: till.trim(),
              modeId,
              openingMinor,
              ...(branchId ? { branchId } : {}),
            }),
          );
        }}
      >
        {t("retail.register.open")}
      </Button>
    </div>
  );
}
