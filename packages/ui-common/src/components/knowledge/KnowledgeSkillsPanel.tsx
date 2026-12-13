import { Bot, Plus, Sparkles, Trash2 } from 'lucide-react';
import { Button } from '../Button';
import { Input, Textarea } from '../FormControls';
import { Badge } from '../StatusIndicators';

export interface KnowledgeSkillItem {
  id: string;
  name: string;
  enabled: boolean;
}

export interface KnowledgeSkillsPanelProps<T extends KnowledgeSkillItem = KnowledgeSkillItem> {
  skills: T[];
  skillName: string;
  skillInstruction: string;
  onSkillNameChange: (value: string) => void;
  onSkillInstructionChange: (value: string) => void;
  onSaveSkill: () => void;
  onDeleteSkill: (skill: T) => void;
}

export function KnowledgeSkillsPanel<T extends KnowledgeSkillItem>({
  skills,
  skillName,
  skillInstruction,
  onSkillNameChange,
  onSkillInstructionChange,
  onSaveSkill,
  onDeleteSkill,
}: KnowledgeSkillsPanelProps<T>) {
  return (
    <section className="flex flex-col gap-3 text-[var(--text)]">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-h)]">
        <Sparkles size={16} aria-hidden="true" /> Skills
      </h2>
      <Input
        label="Name"
        value={skillName}
        onChange={(e) => onSkillNameChange(e.target.value)}
        placeholder="Answer policy questions"
      />
      <Textarea
        label="Instruction"
        value={skillInstruction}
        rows={4}
        onChange={(e) => onSkillInstructionChange(e.target.value)}
      />
      <div>
        <Button variant="outline" size="sm" onClick={onSaveSkill}>
          <Plus size={16} aria-hidden="true" /> Add skill
        </Button>
      </div>
      <div className="flex flex-col divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--surface)]">
        {skills.map((skill) => (
          <div key={skill.id} className="flex items-center gap-2 px-3 py-2 text-sm">
            <Bot size={14} className="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            <span className="flex-1 font-medium text-[var(--text-h)] truncate">{skill.name}</span>
            <Badge tone={skill.enabled ? 'success' : 'neutral'}>
              {skill.enabled ? 'enabled' : 'disabled'}
            </Badge>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onDeleteSkill(skill)}
              aria-label={`Delete ${skill.name}`}
            >
              <Trash2 size={14} aria-hidden="true" />
            </Button>
          </div>
        ))}
      </div>
    </section>
  );
}
