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
import { openRegister } from "../../api/register";
import { listModes } from "../../api/retail";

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
  const options = (list: Array<{ id: string; name: string }>) => [
    { value: "", label: t("retail.choose") },
    ...list.map((x) => ({ value: x.id, label: x.name })),
  ];

  return (
    <div className="flex max-w-md flex-col gap-3 [&_.ui-field]:mb-0">
      <Input
        label={t("retail.register.till")}
        value={till}
        maxLength={64}
        onChange={(e) => setTill(e.target.value)}
      />
      <BranchSelect value={branchId} onChange={setBranch} />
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
        disabled={!till.trim() || !modeId}
        onClick={() =>
          void run(() =>
            openRegister({
              till: till.trim(),
              modeId,
              openingMinor,
              ...(branchId ? { branchId } : {}),
            }),
          )
        }
      >
        {t("retail.register.open")}
      </Button>
    </div>
  );
}
