import { KnowledgeSourcesPanel as SharedKnowledgeSourcesPanel } from '@boilerplate/ui-common';
import type { KnowledgeSource, KnowledgeSourceKind } from '../api';

interface KnowledgeSourcesPanelProps {
  sources: KnowledgeSource[];
  sourceName: string;
  sourceKind: KnowledgeSourceKind;
  sourceContent: string;
  onSourceNameChange: (value: string) => void;
  onSourceKindChange: (value: KnowledgeSourceKind) => void;
  onSourceContentChange: (value: string) => void;
  onSaveSource: () => void;
  onDeleteSource: (source: KnowledgeSource) => void;
}

export function KnowledgeSourcesPanel(props: KnowledgeSourcesPanelProps) {
  return <SharedKnowledgeSourcesPanel {...props} />;
}
