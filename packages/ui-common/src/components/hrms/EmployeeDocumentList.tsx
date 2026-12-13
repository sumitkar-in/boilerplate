import React from 'react';
import { FileText } from 'lucide-react';
import { Card } from '../FeedbackContainers';
import { StatusPill, type StatusTone } from '../StatusIndicators';

export interface EmployeeDocumentItem {
  id: string;
  title: string;
  category: string;
  uploadedAt: string;
  status: 'verified' | 'pending' | 'expired';
}

export interface EmployeeDocumentListProps {
  title?: string;
  documents: EmployeeDocumentItem[];
  onOpen?: (doc: EmployeeDocumentItem) => void;
}

const DOC_TONE: Record<EmployeeDocumentItem['status'], StatusTone> = {
  verified: 'success',
  pending: 'warning',
  expired: 'danger',
};

export const EmployeeDocumentList: React.FC<EmployeeDocumentListProps> = ({
  title = 'Employee Documents',
  documents,
  onOpen,
}) => (
  <Card title={title}>
    <ul className="flex flex-col gap-2 m-0 p-0 list-none text-sm">
      {documents.map((doc) => (
        <li
          key={doc.id}
          className="flex items-center justify-between gap-3 rounded-md border border-[var(--border)] px-3 py-2"
        >
          <div className="flex items-center gap-2 min-w-0">
            <FileText size={15} className="text-[var(--text-muted)] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <div className="font-medium truncate">{doc.title}</div>
              <div className="text-xs text-[var(--text-muted)]">{doc.category} · {doc.uploadedAt}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <StatusPill label={doc.status} tone={DOC_TONE[doc.status]} />
            {onOpen && (
              <button
                type="button"
                onClick={() => onOpen(doc)}
                className="text-xs font-medium text-[var(--accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] rounded"
              >
                View
              </button>
            )}
          </div>
        </li>
      ))}
    </ul>
  </Card>
);
