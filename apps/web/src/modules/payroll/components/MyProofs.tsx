import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Upload } from "lucide-react";
import { HR_DOCUMENT_MIME_TYPES } from "@boilerplate/contracts";
import { Button, useToast } from "@boilerplate/ui-common";
import { addProof, myProof, removeProof, type Declaration } from "../api/self";
import { claimLabel } from "./claimLabel";
import { ProofList } from "./ProofList";

/** The employee's files behind their claims, and adding one. */
export function MyProofs({
  declaration,
  onChange,
}: {
  declaration: Declaration;
  onChange: () => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [claim, setClaim] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const claims = [
    ...declaration.items.map((i) => i.code),
    ...declaration.rent.map((r) => r.id),
    ...(declaration.previousIncomeMinor !== "0" ? ["previous"] : []),
  ];
  const open = declaration.status !== "verified";

  async function upload() {
    try {
      await addProof(declaration.taxYear, claim, file!);
      setFile(null);
      await onChange();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("payroll.loadFailed"),
        "error",
      );
    }
  }

  return (
    <div>
      <h3>{t("payroll.self.proofs")}</h3>
      <ProofList
        declaration={declaration}
        file={myProof}
        onRemove={
          open ? (id) => removeProof(id).then(() => onChange()) : undefined
        }
      />
      {open && claims.length > 0 && (
        <div>
          <select
            aria-label={t("payroll.self.claim")}
            value={claim}
            onChange={(e) => setClaim(e.target.value)}
          >
            <option value="">{t("payroll.self.claim")}</option>
            {claims.map((c) => (
              <option key={c} value={c}>
                {claimLabel(t, declaration, c)}
              </option>
            ))}
          </select>
          <input
            type="file"
            aria-label={t("payroll.self.proofs")}
            accept={HR_DOCUMENT_MIME_TYPES.join(",")}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          <Button
            size="sm"
            disabled={!claim || !file}
            onClick={() => void upload()}
          >
            <Upload size={14} aria-hidden="true" />
            {t("payroll.self.addProof")}
          </Button>
        </div>
      )}
    </div>
  );
}
