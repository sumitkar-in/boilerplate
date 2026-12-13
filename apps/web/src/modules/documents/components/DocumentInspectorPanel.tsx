import { DocumentInspectorPanel as SharedDocumentInspectorPanel } from "@boilerplate/ui-common";
import type { DocumentDetail } from "../api";

export type InspectorPanel = "comments" | "history";

interface DocumentInspectorPanelProps {
  panel: InspectorPanel;
  detail: DocumentDetail;
  comment: string;
  onCommentChange: (value: string) => void;
  onSaveComment: () => void;
  onRestore: (revisionId: string) => void;
  onClose: () => void;
}

export function DocumentInspectorPanel({
  panel,
  detail,
  comment,
  onCommentChange,
  onSaveComment,
  onRestore,
  onClose,
}: DocumentInspectorPanelProps) {
  return (
    <SharedDocumentInspectorPanel
      panel={panel}
      comments={detail.comments}
      revisions={detail.revisions}
      comment={comment}
      onCommentChange={onCommentChange}
      onSaveComment={onSaveComment}
      onRestore={onRestore}
      onClose={onClose}
    />
  );
}
