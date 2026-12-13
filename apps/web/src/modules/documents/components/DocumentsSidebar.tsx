import { DocumentTreeSidebar } from "@boilerplate/ui-common";
import type { DocSpace, DocumentPage } from "../api";

interface DocumentsSidebarProps {
  spaces: DocSpace[];
  selectedSpaceId: string;
  onSelectSpace: (spaceId: string) => void;
  onCreateSpace: () => void;
  onDeleteSpace: (spaceId: string) => void;
  pages: DocumentPage[];
  selectedPageId: string;
  onSelectPage: (pageId: string) => void;
  onCreatePage: (parentId?: string | null) => void;
  onDeletePage: (pageId: string) => void;
  search: string;
  onSearchChange: (value: string) => void;
  label: string;
  onLabelChange: (value: string) => void;
}

export function DocumentsSidebar(props: DocumentsSidebarProps) {
  return <DocumentTreeSidebar {...props} />;
}
