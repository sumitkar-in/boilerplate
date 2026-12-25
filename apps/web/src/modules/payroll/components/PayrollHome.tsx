import { Navigate } from "react-router-dom";
import { useAccess } from "@boilerplate/ui-common";

/** Administrators start at the runs, everyone else at their own payslips. */
export function PayrollHome() {
  const { isAdmin } = useAccess();
  return <Navigate to={isAdmin ? "runs" : "my-pay"} replace />;
}
