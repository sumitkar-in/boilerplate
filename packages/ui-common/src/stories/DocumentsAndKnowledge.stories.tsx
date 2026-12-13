import React, { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  DocumentInspectorPanel,
  DocumentPreviewPane,
  DocumentTreeSidebar,
  KnowledgeChatPanel,
  KnowledgeSkillsPanel,
  KnowledgeSourcesPanel,
} from '../index';

const meta: Meta = { title: 'Modules/Documents & Knowledge' };
export default meta;
type Story = StoryObj;

export const DocumentsSidebar: Story = {
  render: () => (
    <div className="h-[520px] max-w-xs border border-[var(--border)] bg-[var(--surface)] rounded-xl overflow-hidden">
      <DocumentTreeSidebar
        spaces={[
          { id: 'sp-1', key: 'ENG', name: 'Engineering' },
          { id: 'sp-2', key: 'OPS', name: 'Operations' },
        ]}
        selectedSpaceId="sp-1"
        onSelectSpace={() => undefined}
        onCreateSpace={() => undefined}
        onDeleteSpace={() => undefined}
        pages={[
          { id: 'pg-1', title: 'Architecture Overview' },
          { id: 'pg-2', title: 'Deployment Runbook' },
        ]}
        selectedPageId="pg-1"
        onSelectPage={() => undefined}
        onCreatePage={() => undefined}
        onDeletePage={() => undefined}
        search=""
        onSearchChange={() => undefined}
        label=""
        onLabelChange={() => undefined}
      />
    </div>
  ),
};

const DocumentInspectorDemo: React.FC = () => {
  const [comment, setComment] = useState('');
  return (
    <div className="h-[440px] max-w-sm border border-[var(--border)] bg-[var(--surface)] rounded-xl overflow-hidden">
      <DocumentInspectorPanel
        panel="comments"
        comments={[
          {
            id: 'c-1',
            body: 'Please verify the PostgreSQL backup retention window.',
            createdAt: '2026-12-10T10:30:00Z',
          },
        ]}
        revisions={[
          {
            id: 'r-1',
            version: 1,
            createdAt: '2026-12-09T14:00:00Z',
          },
        ]}
        comment={comment}
        onCommentChange={setComment}
        onSaveComment={() => setComment('')}
        onRestore={() => undefined}
        onClose={() => undefined}
      />
    </div>
  );
};

export const DocumentInspector: Story = {
  render: () => <DocumentInspectorDemo />,
};

const KnowledgeChatDemo: React.FC = () => {
  const [model, setModel] = useState('gemini-2.5-flash');
  const [message, setMessage] = useState('');
  return (
    <div className="h-[520px] max-w-2xl border border-[var(--border)] bg-[var(--surface)] rounded-xl overflow-hidden">
      <KnowledgeChatPanel
        messages={[
          { id: 'm-1', role: 'user', content: 'How do we configure tenant isolation?', citations: [] },
          {
            id: 'm-2',
            role: 'assistant',
            content: 'Each tenant runs in a dedicated PostgreSQL schema provisioned via TenantProvisioningService.',
            citations: [{ id: 's-1', name: 'TenantProvisioningService.ts' }],
          },
        ]}
        model={model}
        models={['gemini-2.5-flash', 'gemini-2.5-pro']}
        message={message}
        isAsking={false}
        onModelChange={setModel}
        onMessageChange={setMessage}
        onAsk={() => setMessage('')}
      />
    </div>
  );
};

export const KnowledgeChat: Story = {
  render: () => <KnowledgeChatDemo />,
};

export const KnowledgeSkills: Story = {
  render: () => (
    <div className="max-w-md border border-[var(--border)] bg-[var(--surface)] rounded-xl p-4">
      <KnowledgeSkillsPanel
        skills={[
          {
            id: 'sk-1',
            name: 'Concise SQL',
            enabled: true,
          },
        ]}
        skillName=""
        skillInstruction=""
        onSkillNameChange={() => undefined}
        onSkillInstructionChange={() => undefined}
        onSaveSkill={() => undefined}
        onDeleteSkill={() => undefined}
      />
    </div>
  ),
};

export const KnowledgeSources: Story = {
  render: () => (
    <div className="max-w-md border border-[var(--border)] bg-[var(--surface)] rounded-xl p-4">
      <KnowledgeSourcesPanel
        sources={[
          { id: 'src-1', name: 'API Conventions', kind: 'text' },
          { id: 'src-2', name: 'Runbook URL', kind: 'url' },
        ]}
        sourceName=""
        sourceKind="text"
        sourceContent=""
        onSourceNameChange={() => undefined}
        onSourceKindChange={() => undefined}
        onSourceContentChange={() => undefined}
        onSaveSource={() => undefined}
        onDeleteSource={() => undefined}
      />
    </div>
  ),
};

export const DocumentPreview: Story = {
  render: () => (
    <div className="max-w-2xl border border-[var(--border)] bg-[var(--surface)] rounded-xl p-4">
      <DocumentPreviewPane
        title="Architecture Overview"
        labels={['architecture', 'postgres']}
        sanitizedHtml="<p>Each tenant runs in a dedicated PostgreSQL schema.</p>"
      />
    </div>
  ),
};
