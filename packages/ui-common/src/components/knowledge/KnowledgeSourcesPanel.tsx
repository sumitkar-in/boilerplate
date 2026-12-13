import { Database, FileText, Plus, Trash2 } from 'lucide-react';
import { Button } from '../Button';
import { Input, Select, Textarea } from '../FormControls';
import { Badge } from '../StatusIndicators';

export type KnowledgeSourceType = 'text' | 'url' | 'file' | 'database' | 'api';

export interface KnowledgeSourceItem {
  id: string;
  name: string;
  kind: KnowledgeSourceType;
}

const SOURCE_KIND_OPTIONS = [
  { value: 'text', label: 'Text' },
  { value: 'url', label: 'URL' },
  { value: 'file', label: 'File' },
  { value: 'database', label: 'Database' },
  { value: 'api', label: 'API' },
];

export interface KnowledgeSourcesPanelProps<T extends KnowledgeSourceItem = KnowledgeSourceItem> {
  sources: T[];
  sourceName: string;
  sourceKind: KnowledgeSourceType;
  sourceContent: string;
  onSourceNameChange: (value: string) => void;
  onSourceKindChange: (value: KnowledgeSourceType) => void;
  onSourceContentChange: (value: string) => void;
  onSaveSource: () => void;
  onDeleteSource: (source: T) => void;
}

export function KnowledgeSourcesPanel<T extends KnowledgeSourceItem>({
  sources,
  sourceName,
  sourceKind,
  sourceContent,
  onSourceNameChange,
  onSourceKindChange,
  onSourceContentChange,
  onSaveSource,
  onDeleteSource,
}: KnowledgeSourcesPanelProps<T>) {
  return (
    <section className="flex flex-col gap-3 text-[var(--text)]">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-h)]">
        <Database size={16} aria-hidden="true" /> Sources
      </h2>
      <Input
        label="Name"
        value={sourceName}
        onChange={(e) => onSourceNameChange(e.target.value)}
        placeholder="Support runbook"
      />
      <Select
        label="Type"
        value={sourceKind}
        options={SOURCE_KIND_OPTIONS}
        onChange={(e) => onSourceKindChange(e.target.value as KnowledgeSourceType)}
      />
      <Textarea
        label="Data"
        value={sourceContent}
        rows={7}
        onChange={(e) => onSourceContentChange(e.target.value)}
        placeholder="Paste tenant-specific knowledge here"
      />
      <div>
        <Button variant="primary" size="sm" onClick={onSaveSource}>
          <Plus size={16} aria-hidden="true" /> Add source
        </Button>
      </div>
      <div className="flex flex-col divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--surface)]">
        {sources.map((source) => (
          <div key={source.id} className="flex items-center gap-2 px-3 py-2 text-sm">
            <FileText size={14} className="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            <span className="flex-1 font-medium text-[var(--text-h)] truncate">{source.name}</span>
            <Badge tone="neutral">{source.kind}</Badge>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onDeleteSource(source)}
              aria-label={`Delete ${source.name}`}
            >
              <Trash2 size={14} aria-hidden="true" />
            </Button>
          </div>
        ))}
      </div>
    </section>
  );
}
