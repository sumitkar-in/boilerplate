import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import {
  addMyRelation,
  myPersonal,
  myProfile,
  removeMyRelation,
  saveMyAddress,
  saveMyPersonal,
} from "../api/me";
import { MyBankSection } from "../components/MyBankSection";
import { MyDocumentsSection } from "../components/MyDocumentsSection";
import { MyJobCard } from "../components/MyJobCard";
import { PersonalCard } from "../components/PersonalCard";
import { ResignationSection } from "../components/ResignationSection";

const SAVE = {
  details: saveMyPersonal,
  address: saveMyAddress,
  relation: addMyRelation,
};

export function MyProfilePage() {
  const { t } = useTranslation();
  const failed = t("people.loadFailed");
  const profile = useAsyncData(myProfile, failed);
  const personal = useAsyncData(myPersonal, failed);
  if (profile.error) return <p>{t("ess.noRecord")}</p>;
  if (!profile.data) return null;
  return (
    <>
      <MyJobCard profile={profile.data} onSaved={() => void profile.reload()} />
      {personal.data && (
        <PersonalCard
          record={personal.data}
          canEdit
          save={SAVE}
          remove={removeMyRelation}
          onChange={() => void personal.reload()}
        />
      )}
      <MyBankSection />
      <MyDocumentsSection />
      <ResignationSection />
    </>
  );
}
