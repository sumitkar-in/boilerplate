import { KnowledgeChatPanel as SharedKnowledgeChatPanel } from "@boilerplate/ui-common";
import type { KnowledgeMessage } from "../api";
import { formatChatMessage } from "../lib/formatMessage";

interface KnowledgeChatPanelProps {
  messages: KnowledgeMessage[];
  model: string;
  models: string[];
  message: string;
  isAsking: boolean;
  onModelChange: (model: string) => void;
  onMessageChange: (message: string) => void;
  onAsk: () => void;
}

export function KnowledgeChatPanel(props: KnowledgeChatPanelProps) {
  return (
    <SharedKnowledgeChatPanel
      {...props}
      renderMessageContent={formatChatMessage}
    />
  );
}
