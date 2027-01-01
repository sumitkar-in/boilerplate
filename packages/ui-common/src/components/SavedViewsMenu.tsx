import React, { useState } from 'react';
import { BookmarkPlus, Trash2 } from 'lucide-react';
import { Button } from './Button';

export interface SavedViewsMenuProps {
  views: Array<{ id: string; name: string; mine?: boolean }>;
  labels: { pick: string; name: string; save: string; remove: string; share?: string };
  onApply: (id: string) => void;
  onSave: (name: string, shared: boolean) => void;
  onRemove: (id: string) => void;
}

/** Pick a saved view, or name the current one. Holds no data of its own: the app loads and stores views. */
export const SavedViewsMenu: React.FC<SavedViewsMenuProps> = ({ views, labels, onApply, onSave, onRemove }) => {
  const [chosen, setChosen] = useState('');
  const [name, setName] = useState('');
  const [shared, setShared] = useState(false);
  const current = views.find((v) => v.id === chosen);

  return (
    <div className="saved-views flex flex-wrap items-center gap-2">
      <select
        className="saved-views__pick ui-select text-sm"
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
      {current && current.mine !== false && (
        <Button size="sm" variant="ghost" aria-label={labels.remove} onClick={() => onRemove(current.id)}>
          <Trash2 size={14} aria-hidden="true" />
        </Button>
      )}
      <form
        className="saved-views__save flex items-center gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          onSave(name.trim(), shared);
          setName('');
        }}
      >
        <input
          className="saved-views__name ui-input text-sm w-36"
          aria-label={labels.name}
          placeholder={labels.name}
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        {labels.share && (
          <label className="saved-views__share flex items-center gap-1 text-sm">
            <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} />
            {labels.share}
          </label>
        )}
        <Button type="submit" size="sm" variant="outline" disabled={!name.trim()} aria-label={labels.save}>
          <BookmarkPlus size={14} aria-hidden="true" />
        </Button>
      </form>
    </div>
  );
};
