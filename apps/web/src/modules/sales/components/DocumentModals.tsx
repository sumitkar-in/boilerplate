import type { SalesDocumentKind } from "@boilerplate/contracts";
import type { SalesDocument } from "../api";
import { ConvertModal } from "./ConvertModal";
import { DocumentModal } from "./DocumentModal";
import { DocumentShare } from "./DocumentShare";

export type Open = { reload: () => unknown } & (
  | { type: "edit"; doc?: SalesDocument }
  | { type: "convert" | "share"; doc: SalesDocument }
);

type Props = { kind: SalesDocumentKind; open: Open; onClose: () => void };

export function DocumentModals({ kind, open, onClose }: Props) {
  const reload = () => void open.reload();
  if (open.type === "convert")
    return <ConvertModal doc={open.doc} onClose={onClose} onDone={reload} />;
  if (open.type === "share")
    return <DocumentShare doc={open.doc} onClose={onClose} />;
  return (
    <DocumentModal
      kind={kind}
      current={open.doc}
      onClose={onClose}
      onSaved={reload}
    />
  );
}
