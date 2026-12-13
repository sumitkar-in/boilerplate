import React from 'react';
import { Search } from 'lucide-react';
import { Modal } from "../Modal";

export interface CommandItem {
  id: string;
  label: string;
  group?: string;
  onSelect: () => void;
}

export interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  items: CommandItem[];
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  items,
}) => {
  const [query, setQuery] = React.useState('');
  const [activeIndex, setActiveIndex] = React.useState(0);

  const filtered = items.filter((item) =>
    item.label.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={'Command palette'}
    >
      <div
        className="flex flex-col gap-3"
        onKeyDown={(e) => {
          if (filtered.length === 0) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIndex((i) => (i + 1) % filtered.length);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex((i) => (i - 1 + filtered.length) % filtered.length);
          } else if (e.key === 'Enter' && filtered[activeIndex]) {
            e.preventDefault();
            filtered[activeIndex].onSelect();
            onClose();
          }
        }}
      >
        <div className="flex items-center gap-2 px-2 py-1.5 rounded border border-[var(--border)]">
          <Search className="w-4 h-4 opacity-60" aria-hidden="true" />
          <input
            autoFocus
            role="combobox"
            aria-expanded={true}
            aria-controls="command-palette-list"
            aria-label="Search commands"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder={'Type a command...'}
            className="w-full bg-transparent outline-none text-sm"
          />
        </div>
        <div id="command-palette-list" role="listbox" className="max-h-64 overflow-y-auto flex flex-col gap-1">
          {filtered.length === 0 ? (
            <p className="text-xs opacity-60 py-3 text-center">
              {'No matching commands'}
            </p>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={idx === activeIndex}
                onClick={() => {
                  item.onSelect();
                  onClose();
                }}
                className={`text-start px-2.5 py-2 rounded text-sm flex items-center justify-between ${
                  idx === activeIndex ? 'bg-sky-500/15' : 'hover:bg-sky-500/10'
                }`}
              >
                <span>{item.label}</span>
                {item.group && <span className="text-xs opacity-60">{item.group}</span>}
              </button>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
};
