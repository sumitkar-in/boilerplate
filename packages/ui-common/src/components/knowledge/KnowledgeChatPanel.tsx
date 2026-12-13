import React, { type ReactNode } from 'react';
import { Bot, Send } from 'lucide-react';
import { Button } from '../Button';
import { Input, Select, Textarea } from '../FormControls';
import { EmptyState } from '../LoadingEmptyStates';
import { Badge } from '../StatusIndicators';

export interface KnowledgeChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations: Array<{ id?: string; name?: string | null }>;
}

export interface KnowledgeChatPanelProps {
  messages: KnowledgeChatMessage[];
  model: string;
  models: string[];
  message: string;
  isAsking: boolean;
  onModelChange: (value: string) => void;
  onMessageChange: (value: string) => void;
  onAsk: () => void;
  renderMessageContent?: (content: string) => ReactNode;
}

export const KnowledgeChatPanel: React.FC<KnowledgeChatPanelProps> = ({
  messages,
  model,
  models,
  message,
  isAsking,
  onModelChange,
  onMessageChange,
  onAsk,
  renderMessageContent,
}) => (
  <main className="flex h-full flex-col bg-[var(--surface)] text-[var(--text)]">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3">
      <div>
        <p className="text-xs font-medium text-[var(--text-muted)]">Tenant knowledge bot</p>
        <h1 className="text-base font-semibold text-[var(--text-h)]">Ask your workspace data</h1>
      </div>
      <div className="w-52 [&_.ui-field]:mb-0!">
        {models.length > 0 ? (
          <Select
            label="Ollama model"
            value={model}
            options={models.map((item) => ({ value: item, label: item }))}
            onChange={(e) => onModelChange(e.target.value)}
          />
        ) : (
          <Input label="Ollama model" value={model} onChange={(e) => onModelChange(e.target.value)} placeholder="qwen3:0.6b" />
        )}
      </div>
    </div>

    <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
      {messages.length === 0 ? (
        <EmptyState
          icon={<Bot size={32} aria-hidden="true" />}
          title="No chat yet"
          description="Add a source, then ask a question."
        />
      ) : (
        messages.map((item) => (
          <article
            key={item.id}
            className={`flex flex-col gap-1.5 rounded-lg border px-3.5 py-2.5 text-sm ${
              item.role === 'user'
                ? 'ms-auto max-w-[85%] border-[var(--accent)] bg-[var(--accent-bg)]'
                : 'me-auto max-w-[90%] border-[var(--border)] bg-[var(--surface-soft)]'
            }`}
          >
            <strong className="text-xs font-semibold text-[var(--text-h)]">
              {item.role === 'assistant' ? 'Bot' : 'You'}
            </strong>
            <div className="text-[var(--text)] leading-relaxed">
              {renderMessageContent ? renderMessageContent(item.content) : item.content}
            </div>
            {item.citations.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {item.citations.map((citation, idx) => (
                  <Badge key={`${item.id}-${citation.id ?? idx}`} tone="neutral">
                    {citation.name ?? citation.id ?? 'Source'}
                  </Badge>
                ))}
              </div>
            )}
          </article>
        ))
      )}
    </div>

    <form
      className="border-t border-[var(--border)] p-3"
      onSubmit={(e) => {
        e.preventDefault();
        onAsk();
      }}
    >
      <div className="flex items-end gap-2 [&_.ui-field]:mb-0! [&_.ui-field]:flex-1">
        <Textarea
          aria-label="Message"
          value={message}
          rows={1}
          onChange={(e) => onMessageChange(e.target.value)}
          placeholder="Ask about a tenant policy, process, or dataset..."
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              if (message.trim() && !isAsking) onAsk();
            }
          }}
        />
        <Button variant="primary" type="submit" disabled={isAsking || !message.trim()}>
          <Send size={16} aria-hidden="true" />
          <span>{isAsking ? 'Asking...' : 'Send'}</span>
        </Button>
      </div>
    </form>
  </main>
);
