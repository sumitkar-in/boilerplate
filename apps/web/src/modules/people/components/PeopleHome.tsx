import { Navigate } from "react-router-dom";
import { useAccess } from "@boilerplate/ui-common";

/** Administrators start at the directory, everyone else at their own record. */
export function PeopleHome() {
  const { canConfigure } = useAccess();
  return <Navigate to={canConfigure ? "employees" : "me"} replace />;
}
