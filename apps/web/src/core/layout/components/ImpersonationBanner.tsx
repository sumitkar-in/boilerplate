import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  ImpersonationBanner as UiImpersonationBanner,
  useTenant,
} from "@boilerplate/ui-common";
import { restorePlatformSessionBackup } from "../../api-client";

/**
 * Always-visible bar while a super admin is impersonating a tenant user:
 * shows who is being viewed, in which tenant, by whom — and the way out.
 * Exiting restores the platform session saved when impersonation started
 * (see AdminTenantsPage.handleImpersonate); if that backup is gone (new
 * tab, cleared sessionStorage) it falls back to a clean logout.
 */
export function ImpersonationBanner() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, tenantSlug, role, impersonatedByEmail, refreshMe, logout } =
    useTenant();
  const [isExiting, setIsExiting] = useState(false);

  async function handleExit() {
    setIsExiting(true);
    try {
      if (restorePlatformSessionBackup()) {
        await refreshMe();
        navigate("/admin/tenants", { replace: true });
      } else {
        await logout();
        navigate("/super-admin/login", { replace: true });
      }
    } finally {
      setIsExiting(false);
    }
  }

  const viewedUser = user?.fullName || user?.email || "";

  return (
    <UiImpersonationBanner
      label={t("shell.impersonationMode")}
      details={t("shell.impersonationViewing", {
        user: viewedUser,
        tenant: tenantSlug ?? "",
      })}
      meta={
        <>
          {t("shell.impersonationRole", { role: role ?? "viewer" })}
          {impersonatedByEmail && (
            <> · {t("shell.impersonationBy", { admin: impersonatedByEmail })}</>
          )}
        </>
      }
      exitLabel={t("shell.exitImpersonation")}
      exitingLabel={t("shell.impersonationExiting")}
      isExiting={isExiting}
      onExit={() => void handleExit()}
    />
  );
}
