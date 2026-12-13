import React, { useMemo } from 'react';
import { FileText, Plus, Trash2 } from 'lucide-react';
import { Button } from '../Button';
import { Input } from '../FormControls';
import { SearchBar } from '../SearchBar';
import { Badge } from '../StatusIndicators';

export interface DocumentSpaceItem {
  id: string;
  key: string;
  name: string;
}

export interface DocumentPageNode {
  id: string;
  parentId?: string | null;
  title: string;
}

type TreePage = DocumentPageNode & { children: TreePage[] };

function buildPageTree(pages: DocumentPageNode[]): TreePage[] {
  const byId = new Map<string, TreePage>();
  pages.forEach((page) => byId.set(page.id, { ...page, children: [] }));
  const roots: TreePage[] = [];
  byId.forEach((page) => {
    if (page.parentId && byId.has(page.parentId)) byId.get(page.parentId)!.children.push(page);
    else roots.push(page);
  });
  return roots;
}

export interface DocumentTreeSidebarProps {
  spaces: DocumentSpaceItem[];
  selectedSpaceId: string;
  onSelectSpace: (spaceId: string) => void;
  onCreateSpace: () => void;
  onDeleteSpace: (spaceId: string) => void;
  pages: DocumentPageNode[];
  selectedPageId: string;
  onSelectPage: (pageId: string) => void;
  onCreatePage: (parentId?: string | null) => void;
  onDeletePage: (pageId: string) => void;
  search: string;
  onSearchChange: (value: string) => void;
  label: string;
  onLabelChange: (value: string) => void;
}

export const DocumentTreeSidebar: React.FC<DocumentTreeSidebarProps> = ({
  spaces,
  selectedSpaceId,
  onSelectSpace,
  onCreateSpace,
  onDeleteSpace,
  pages,
  selectedPageId,
  onSelectPage,
  onCreatePage,
  onDeletePage,
  search,
  onSearchChange,
  label,
  onLabelChange,
}) => {
  const pageTree = useMemo(() => buildPageTree(pages), [pages]);

  return (
    <aside className="flex h-full flex-col gap-3 bg-[var(--surface)] p-3 text-[var(--text)] overflow-y-auto">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">Spaces</span>
        <Button variant="ghost" size="sm" onClick={onCreateSpace} aria-label="Create space">
          <Plus size={15} aria-hidden="true" />
        </Button>
      </div>
      <div className="flex flex-col gap-1">
        {spaces.map((space) => {
          const active = space.id === selectedSpaceId;
          return (
            <div
              key={space.id}
              className={`flex items-center gap-1.5 rounded-md px-2 py-1.5 transition-colors ${
                active ? 'bg-[var(--accent-bg)] text-[var(--accent)]' : 'hover:bg-[var(--surface-hover)]'
              }`}
            >
              <button
                type="button"
                aria-pressed={active}
                onClick={() => onSelectSpace(space.id)}
                className="flex flex-1 items-center gap-2 text-start text-sm font-medium truncate focus-visible:outline-2 focus-visible:outline-[var(--accent)] rounded"
              >
                <Badge tone={active ? 'info' : 'neutral'}>{space.key}</Badge>
                <span className="truncate">{space.name}</span>
              </button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onDeleteSpace(space.id)}
                aria-label={`Delete ${space.name}`}
              >
                <Trash2 size={13} aria-hidden="true" />
              </Button>
            </div>
          );
        })}
      </div>

      <SearchBar value={search} onChange={onSearchChange} placeholder="Search docs" ariaLabel="Search docs" />
      <div className="[&_.ui-field]:mb-0!">
        <Input label="Label filter" value={label} onChange={(e) => onLabelChange(e.target.value)} placeholder="runbook" />
      </div>

      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border)]">
        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">Pages</span>
        <Button variant="ghost" size="sm" onClick={() => onCreatePage()} aria-label="Create page">
          <Plus size={15} aria-hidden="true" />
        </Button>
      </div>
      <div className="flex flex-col gap-0.5">
        {pageTree.map((page) => (
          <PageTreeItem
            key={page.id}
            page={page}
            selectedPageId={selectedPageId}
            onSelect={onSelectPage}
            onCreateChild={onCreatePage}
            onDelete={onDeletePage}
          />
        ))}
      </div>
    </aside>
  );
};

function PageTreeItem({
  page,
  selectedPageId,
  onSelect,
  onCreateChild,
  onDelete,
}: {
  page: TreePage;
  selectedPageId: string;
  onSelect: (id: string) => void;
  onCreateChild: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const active = page.id === selectedPageId;
  return (
    <div className="flex flex-col gap-0.5">
      <div
        className={`flex items-center gap-1 rounded-md px-2 py-1 transition-colors ${
          active ? 'bg-[var(--accent-bg)] text-[var(--accent)]' : 'hover:bg-[var(--surface-hover)]'
        }`}
      >
        <button
          type="button"
          aria-pressed={active}
          onClick={() => onSelect(page.id)}
          className="flex flex-1 items-center gap-2 text-start text-sm truncate focus-visible:outline-2 focus-visible:outline-[var(--accent)] rounded"
        >
          <FileText size={14} className="shrink-0" aria-hidden="true" />
          <span className="truncate">{page.title}</span>
        </button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onCreateChild(page.id)}
          aria-label={`Create child page under ${page.title}`}
        >
          <Plus size={12} aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onDelete(page.id)}
          aria-label={`Delete ${page.title}`}
        >
          <Trash2 size={12} aria-hidden="true" />
        </Button>
      </div>
      {page.children.length > 0 && (
        <div className="ms-3 ps-2 border-s border-[var(--border)] flex flex-col gap-0.5">
          {page.children.map((child) => (
            <PageTreeItem
              key={child.id}
              page={child}
              selectedPageId={selectedPageId}
              onSelect={onSelect}
              onCreateChild={onCreateChild}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}
