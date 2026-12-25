import React, { useState } from 'react';
import { BookmarkPlus, Trash2 } from 'lucide-react';
import { Button } from './Button';

export interface SavedViewsMenuProps {
  views: Array<{ id: string; name: string }>;
  labels: { pick: string; name: string; save: string; remove: string };
  onApply: (id: string) => void;
  onSave: (name: string) => void;
  onRemove: (id: string) => void;
}

/** Pick a saved view, or name the current one. Holds no data of its own: the app loads and stores views. */
export const SavedViewsMenu: React.FC<SavedViewsMenuProps> = ({ views, labels, onApply, onSave, onRemove }) => {
  const [chosen, setChosen] = useState('');
  const [name, setName] = useState('');
  const current = views.find((v) => v.id === chosen);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        className="ui-select text-sm"
        aria-label={labels.pick}
        value={current ? chosen : ''}
        onChange={(e) => {
          setChosen(e.target.value);
          if (e.target.value) onApply(e.target.value);
        }}
      >
        <option value="">{labels.pick}</option>
        {views.map((v) => (
          <option key={v.id} value={v.id}>
            {v.name}
          </option>
        ))}
      </select>
      {current && (
        <Button size="sm" variant="ghost" aria-label={labels.remove} onClick={() => onRemove(current.id)}>
          <Trash2 size={14} aria-hidden="true" />
        </Button>
      )}
      <form
        className="flex items-center gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          onSave(name.trim());
          setName('');
        }}
      >
        <input
          className="ui-input text-sm w-36"
          aria-label={labels.name}
          placeholder={labels.name}
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Button type="submit" size="sm" variant="outline" disabled={!name.trim()} aria-label={labels.save}>
          <BookmarkPlus size={14} aria-hidden="true" />
        </Button>
      </form>
    </div>
  );
};
