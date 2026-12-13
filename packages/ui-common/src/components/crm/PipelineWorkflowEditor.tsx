import React from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Button } from "../Button";
import { Card } from "../FeedbackContainers";
import { Input } from "../FormControls";

export interface PipelineStage {
  id: string;
  name: string;
  probability: number;
}

export interface PipelineWorkflowEditorProps {
  stages: PipelineStage[];
  onChange: (stages: PipelineStage[]) => void;
  onSave?: () => void;
}

export const PipelineWorkflowEditor: React.FC<PipelineWorkflowEditorProps> = ({
  stages,
  onChange,
  onSave,
}) => {

  const move = (idx: number, dir: -1 | 1) => {
    const next = [...stages];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    onChange(next);
  };

  const addStage = () =>
    onChange([...stages, { id: `stage-${Date.now()}`, name: '', probability: 50 }]);

  return (
    <Card
      title={'Pipeline stages'}
      actions={
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" icon={<Plus className="w-3.5 h-3.5" />} onClick={addStage}>
            {'Add stage'}
          </Button>
          {onSave && (
            <Button size="sm" onClick={onSave}>
              {'Save'}
            </Button>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-2">
        {stages.map((stage, idx) => (
          <div key={stage.id} className="flex items-center gap-2">
            <Input
              value={stage.name}
              placeholder={'Stage name'}
              onChange={(e) => {
                const next = [...stages];
                next[idx] = { ...stage, name: e.target.value };
                onChange(next);
              }}
            />
            <Input
              type="number"
              min={0}
              max={100}
              value={String(stage.probability)}
              onChange={(e) => {
                const next = [...stages];
                next[idx] = { ...stage, probability: Number(e.target.value) };
                onChange(next);
              }}
              className="w-24"
            />
            <Button size="sm" variant="ghost" onClick={() => move(idx, -1)} disabled={idx === 0}>
              <ArrowUp className="w-3.5 h-3.5" />
            </Button>
            <Button size="sm" variant="ghost" onClick={() => move(idx, 1)} disabled={idx === stages.length - 1}>
              <ArrowDown className="w-3.5 h-3.5" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onChange(stages.filter((s) => s.id !== stage.id))}
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-500" />
            </Button>
          </div>
        ))}
      </div>
    </Card>
  );
};
