import { Navigate } from "react-router-dom";
import { useAccess } from "@boilerplate/ui-common";

/** Administrators start at the register, everyone else at what they hold. */
export function AssetsHome() {
  const { isAdmin } = useAccess();
  return <Navigate to={isAdmin ? "register" : "mine"} replace />;
}
