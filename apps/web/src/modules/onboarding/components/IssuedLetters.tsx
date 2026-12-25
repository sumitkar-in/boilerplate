import { useTranslation } from "react-i18next";
import { Button } from "@boilerplate/ui-common";
import {
  letterPdf,
  listLetters,
  withdrawLetter,
  type Letter,
} from "../api/onboarding";
import { saveBlob } from "./download";
import { PagedTable } from "./PagedTable";
import { useAct } from "./useAct";

export function IssuedLetters() {
  const { t } = useTranslation();
  const act = useAct();
  return (
    <PagedTable<Letter>
      load={listLetters}
      columns={(reload) => [
        {
          key: "employee",
          title: t("onboarding.employee"),
          value: (r) => r.employeeName,
        },
        {
          key: "title",
          title: t("onboarding.fields.name"),
          value: (r) => r.title,
        },
        {
          key: "status",
          title: t("onboarding.status"),
          value: (r) =>
            [t(`onboarding.letterStatuses.${r.status}`), r.acceptedName]
              .filter(Boolean)
              .join(" · "),
        },
        {
          key: "actions",
          title: "",
          render: (r) => (
            <div className="flex gap-1">
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  void act(() =>
                    saveBlob(() => letterPdf(r.id), `${r.kind}-letter.pdf`),
                  )
                }
              >
                {t("onboarding.download")}
              </Button>
              {r.status === "issued" && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    void act(() => withdrawLetter(r.id)).then(reload)
                  }
                >
                  {t("onboarding.letters.withdraw")}
                </Button>
              )}
            </div>
          ),
        },
      ]}
    />
  );
}
