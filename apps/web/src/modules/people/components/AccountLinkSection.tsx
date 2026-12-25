import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAsyncData, useToast } from "@boilerplate/ui-common";
import { getAccountLink, searchLogins, setAccountLink } from "../api/account";

/** Which login is this person. Self-service works only once an administrator sets it. */
export function AccountLinkSection({ employeeId }: { employeeId: string }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [search, setSearch] = useState("");
  const load = useCallback(() => getAccountLink(employeeId), [employeeId]);
  const find = useCallback(() => searchLogins(search), [search]);
  const link = useAsyncData(load, t("people.loadFailed"));
  const logins = useAsyncData(find, t("people.loadFailed"));
  // Hidden when the caller may not see members.
  if (!link.data) return null;
  const linked = link.data.userId;

  async function save(userId: string | null) {
    try {
      await setAccountLink(employeeId, userId);
      await link.reload();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("people.loadFailed"),
        "error",
      );
    }
  }

  const current = logins.data?.find((x) => x.userId === linked);
  return (
    <div className="mb-4">
      <h3>{t("people.account.title")}</h3>
      <p>
        {linked
          ? t("people.account.linked", { login: current?.email ?? linked })
          : t("people.account.notLinked")}
      </p>
      <div className="flex gap-2">
        <input
          className="ui-input"
          aria-label={t("people.account.search")}
          placeholder={t("people.account.search")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="ui-input"
          aria-label={t("people.account.choose")}
          value=""
          onChange={(e) => e.target.value && void save(e.target.value)}
        >
          <option value="">{t("people.account.choose")}</option>
          {logins.data?.map((x) => (
            <option key={x.userId} value={x.userId}>
              {x.fullName ? `${x.fullName} (${x.email})` : x.email}
            </option>
          ))}
        </select>
        {linked && (
          <Button variant="ghost" onClick={() => void save(null)}>
            {t("people.account.remove")}
          </Button>
        )}
      </div>
    </div>
  );
}
