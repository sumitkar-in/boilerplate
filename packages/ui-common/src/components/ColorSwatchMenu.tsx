import React from 'react';
import { Palette } from 'lucide-react';

export interface SwatchColorOption {
  key: string;
  label: string;
}

export interface ColorSwatchMenuProps {
  colors: SwatchColorOption[];
  onSelect: (key: string) => void;
  label?: string;
  className?: string;
}

export const ColorSwatchMenu: React.FC<ColorSwatchMenuProps> = ({
  colors,
  onSelect,
  label = 'Color',
  className = '',
}) => (
  <div className={`notes-color-menu ${className}`.trim()}>
    <button type="button" title={label} aria-label={label} aria-haspopup="true">
      <Palette size={12} aria-hidden="true" />
    </button>
    <span>
      {colors.map((color) => (
        <button
          key={color.key}
          type="button"
          title={color.label}
          aria-label={color.label}
          className={`notes-color-swatch notes-color-swatch--${color.key}`}
          onClick={() => onSelect(color.key)}
        />
      ))}
    </span>
  </div>
);
