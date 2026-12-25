import { useTranslation } from "react-i18next";
import { Download, Trash2 } from "lucide-react";
import { Button, useToast } from "@boilerplate/ui-common";
import type { Declaration, Proof } from "../api/self";
import { claimLabel } from "./claimLabel";
import { saveBlob } from "./money";

export function ProofList({
  declaration,
  file,
  onRemove,
}: {
  declaration: Declaration;
  file: (id: string) => Promise<Blob>;
  onRemove?: (id: string) => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const run = (work: () => Promise<unknown>) =>
    work().catch((e: unknown) =>
      showToast(
        e instanceof Error ? e.message : t("payroll.loadFailed"),
        "error",
      ),
    );
  const download = async (p: Proof) => saveBlob(await file(p.id), p.fileName);
  if (!declaration.proofs.length) return <p>{t("payroll.self.noProofs")}</p>;
  return (
    <ul>
      {declaration.proofs.map((p) => (
        <li key={p.id}>
          {claimLabel(t, declaration, p.claim)}: {p.fileName}{" "}
          <Button size="sm" onClick={() => void run(() => download(p))}>
            <Download size={14} aria-hidden="true" />
            {t("payroll.self.download")}
          </Button>
          {onRemove && (
            <Button size="sm" onClick={() => void run(() => onRemove(p.id))}>
              <Trash2 size={14} aria-hidden="true" />
              {t("payroll.self.remove")}
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}
