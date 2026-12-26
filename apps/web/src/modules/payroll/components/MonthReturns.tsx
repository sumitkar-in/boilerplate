import { useTranslation } from "react-i18next";
import { Button } from "@boilerplate/ui-common";
import { ecrFile, esiReturnFile } from "../api/payroll";
import { saveBlob } from "./money";

const RETURNS = [
  { label: "payroll.runs.ecr", file: ecrFile, name: "ecr", type: "txt" },
  {
    label: "payroll.runs.esic",
    file: esiReturnFile,
    name: "esic",
    type: "csv",
  },
];

/** The month's contribution files, from every approved run of the month together. */
export function MonthReturns({
  month,
  company,
  busy,
  go,
}: {
  month: string;
  company: string;
  busy: boolean;
  go: (work: () => Promise<unknown>, done: string) => Promise<unknown> | void;
}) {
  const { t } = useTranslation();
  return (
    <>
      {RETURNS.map((r) => (
        <Button
          key={r.name}
          disabled={busy}
          onClick={() =>
            void go(
              async () =>
                saveBlob(
                  await r.file(month, company),
                  `${r.name}-${month}.${r.type}`,
                ),
              "payroll.runs.fileReady",
            )
          }
        >
          {t(r.label)}
        </Button>
      ))}
    </>
  );
}
