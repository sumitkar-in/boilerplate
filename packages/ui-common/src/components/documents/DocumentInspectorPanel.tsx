import React from 'react';
import { Clock3, MessageSquare, PanelRightClose, RotateCcw } from 'lucide-react';
import { Button } from '../Button';
import { Textarea } from '../FormControls';

export interface DocumentCommentItem {
  id: string;
  body: string;
  createdAt: string;
}

export interface DocumentRevisionItem {
  id: string;
  version: number | string;
  createdAt: string;
}

export interface DocumentInspectorPanelProps {
  panel: 'comments' | 'history';
  comments: DocumentCommentItem[];
  revisions: DocumentRevisionItem[];
  comment: string;
  onCommentChange: (value: string) => void;
  onSaveComment: () => void;
  onRestore: (revisionId: string) => void;
  onClose: () => void;
}

export const DocumentInspectorPanel: React.FC<DocumentInspectorPanelProps> = ({
  panel,
  comments,
  revisions,
  comment,
  onCommentChange,
  onSaveComment,
  onRestore,
  onClose,
}) => (
  <aside className="flex h-full flex-col gap-3 bg-[var(--surface)] p-4 text-[var(--text)] overflow-y-auto">
    <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border)]">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-h)]">
        {panel === 'comments' ? <MessageSquare size={16} aria-hidden="true" /> : <Clock3 size={16} aria-hidden="true" />}
        {panel === 'comments' ? 'Comments' : 'History'}
      </h2>
      <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close panel">
        <PanelRightClose size={16} aria-hidden="true" />
      </Button>
    </div>
    {panel === 'comments' ? (
      <>
        <Textarea label="Add comment" value={comment} rows={3} onChange={(e) => onCommentChange(e.target.value)} />
        <div className="flex justify-end">
          <Button variant="primary" size="sm" onClick={onSaveComment} disabled={!comment.trim()}>
            Comment
          </Button>
        </div>
        <div className="flex flex-col gap-2 pt-2">
          {comments.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No comments yet.</p>
          ) : (
            comments.map((item) => (
              <div key={item.id} className="rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] p-2.5 text-sm">
                <p className="text-[var(--text)]">{item.body}</p>
                <small className="block pt-1 text-[11px] text-[var(--text-muted)]">
                  {new Date(item.createdAt).toLocaleString()}
                </small>
              </div>
            ))
          )}
        </div>
      </>
    ) : (
      <div className="flex flex-col gap-2">
        {revisions.map((revision) => (
          <div
            key={revision.id}
            className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] p-2.5 text-sm"
          >
            <div className="flex flex-col">
              <span className="font-medium text-[var(--text-h)]">Version {revision.version}</span>
              <small className="text-[11px] text-[var(--text-muted)]">
                {new Date(revision.createdAt).toLocaleString()}
              </small>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onRestore(revision.id)}>
              <RotateCcw size={12} aria-hidden="true" /> Restore
            </Button>
          </div>
        ))}
      </div>
    )}
  </aside>
);
