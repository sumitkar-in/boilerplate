import { useEffect, useState } from "react";
import { listAllBankAccounts, type BankAccount } from "../../api/bankAccounts";

/** Bank accounts for pickers. A session that may not read them gets none, so the forms look as before. */
export function useBankAccounts() {
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  useEffect(() => {
    let live = true;
    listAllBankAccounts()
      .then((rows) => live && setAccounts(rows))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return accounts;
}
