import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import { myTasks } from "../api/onboarding";
import { MyAcceptances } from "../components/MyAcceptances";
import { MyDetails } from "../components/MyDetails";
import { MyDocuments } from "../components/MyDocuments";
import { MyLetters } from "../components/MyLetters";
import { MyTasks } from "../components/MyTasks";

export function MyOnboardingPage() {
  const { t } = useTranslation();
  const [version, setVersion] = useState(0);
  const { data } = useAsyncData(myTasks, t("onboarding.loadFailed"));
  if (!data) return null;
  return (
    <>
      <MyTasks version={version} />
      {data.linked ? (
        <>
          <MyDetails />
          <MyDocuments />
          <MyLetters onChanged={() => setVersion((v) => v + 1)} />
          <MyAcceptances />
        </>
      ) : (
        <p>{t("onboarding.notLinked")}</p>
      )}
    </>
  );
}
