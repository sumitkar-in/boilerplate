import React from 'react';
import { RotateCcw } from 'lucide-react';
import { Button } from './Button';

export interface NumberInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> {
  label?: string;
  value: number | '';
  onChange: (value: number | '') => void;
  error?: string;
}

export const NumberInput: React.FC<NumberInputProps> = ({
  label,
  value,
  onChange,
  error,
  className = '',
  ...props
}) => {
  const generatedId = React.useId();
  const id = props.id ?? generatedId;
  const errorId = `${id}-error`;
  return (
    <div className="ui-field">
      {label && <label htmlFor={id} className="ui-field__label">{label}</label>}
      <input
        id={id}
        type="number"
        value={value}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
        className={`ui-input tabular-nums text-end ${error ? 'ui-input--error' : ''} ${className}`.trim()}
        {...props}
      />
      {error && <span id={errorId} role="alert" className="ui-field__error">{error}</span>}
    </div>
  );
};

export interface PercentInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}

export const PercentInput: React.FC<PercentInputProps> = ({
  label,
  value,
  onChange,
  error,
  className = '',
  ...props
}) => {
  const generatedId = React.useId();
  const id = props.id ?? generatedId;
  const errorId = `${id}-error`;
  return (
    <div className="ui-field">
      {label && <label htmlFor={id} className="ui-field__label">{label}</label>}
      <div className="flex items-center gap-1.5">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          value={value}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          onChange={(e) => onChange(e.target.value.replace(/[^0-9.-]/g, ''))}
          className={`ui-input flex-1 min-w-0 tabular-nums text-end ${error ? 'ui-input--error' : ''} ${className}`.trim()}
          {...props}
        />
        <span className="text-xs font-medium opacity-70 shrink-0" aria-hidden="true">%</span>
      </div>
      {error && <span id={errorId} role="alert" className="ui-field__error">{error}</span>}
    </div>
  );
};

export interface ColorPickerProps {
  label?: string;
  value: string;
  presets?: string[];
  onChange: (hex: string) => void;
}

const DEFAULT_COLORS = ['#0891b2', '#16a34a', '#ca8a04', '#dc2626', '#7c3aed', '#2563eb'];

export const ColorPicker: React.FC<ColorPickerProps> = ({
  label,
  value,
  presets = DEFAULT_COLORS,
  onChange,
}) => {
  const id = React.useId();
  return (
    <div className="ui-field flex flex-col gap-1.5">
      {label && <label htmlFor={id} className="ui-field__label">{label}</label>}
      <div className="flex flex-wrap items-center gap-2">
        <input
          id={id}
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-8 h-8 rounded border border-[var(--border)] bg-transparent cursor-pointer"
        />
        {presets.map((hex) => (
          <button
            key={hex}
            type="button"
            aria-label={`Select color ${hex}`}
            aria-pressed={value.toLowerCase() === hex.toLowerCase()}
            onClick={() => onChange(hex)}
            className="w-5 h-5 rounded-full border border-[var(--border)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            style={{ backgroundColor: hex }}
          />
        ))}
      </div>
    </div>
  );
};

export interface SignaturePadProps {
  label?: string;
  clearLabel?: string;
  onChange?: (dataUrl: string | null) => void;
}

export const SignaturePad: React.FC<SignaturePadProps> = ({
  label = 'Signature',
  clearLabel = 'Clear',
  onChange,
}) => {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const drawingRef = React.useRef(false);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  return (
    <div className="ui-field flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <span className="ui-field__label">{label}</span>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          icon={<RotateCcw className="w-3.5 h-3.5" />}
          onClick={() => {
            const canvas = canvasRef.current;
            const ctx = canvas?.getContext('2d');
            if (canvas && ctx) {
              ctx.clearRect(0, 0, canvas.width, canvas.height);
              onChange?.(null);
            }
          }}
        >
          {clearLabel}
        </Button>
      </div>
      <canvas
        ref={canvasRef}
        width={320}
        height={100}
        aria-label={label}
        onPointerDown={(e) => {
          const ctx = canvasRef.current?.getContext('2d');
          if (!ctx) return;
          drawingRef.current = true;
          const { x, y } = getPos(e);
          ctx.beginPath();
          ctx.moveTo(x, y);
        }}
        onPointerMove={(e) => {
          if (!drawingRef.current) return;
          const ctx = canvasRef.current?.getContext('2d');
          if (!ctx) return;
          ctx.strokeStyle = 'currentColor';
          ctx.lineWidth = 2;
          const { x, y } = getPos(e);
          ctx.lineTo(x, y);
          ctx.stroke();
        }}
        onPointerUp={() => {
          drawingRef.current = false;
          onChange?.(canvasRef.current?.toDataURL() ?? null);
        }}
        className="w-full max-w-xs h-24 rounded border border-[var(--border)] bg-[var(--surface)] touch-none cursor-crosshair"
      />
    </div>
  );
};
