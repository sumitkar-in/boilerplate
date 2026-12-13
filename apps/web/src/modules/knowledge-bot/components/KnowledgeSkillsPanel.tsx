import { KnowledgeSkillsPanel as SharedKnowledgeSkillsPanel } from '@boilerplate/ui-common';
import type { KnowledgeSkill } from '../api';

interface KnowledgeSkillsPanelProps {
  skills: KnowledgeSkill[];
  skillName: string;
  skillInstruction: string;
  onSkillNameChange: (value: string) => void;
  onSkillInstructionChange: (value: string) => void;
  onSaveSkill: () => void;
  onDeleteSkill: (skill: KnowledgeSkill) => void;
}

export function KnowledgeSkillsPanel(props: KnowledgeSkillsPanelProps) {
  return <SharedKnowledgeSkillsPanel {...props} />;
}
