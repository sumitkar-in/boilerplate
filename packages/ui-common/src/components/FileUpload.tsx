import React from 'react';
import { FileUp, X } from 'lucide-react';
import { Button } from './Button';

export interface FileUploadProps {
  label?: string;
  accept?: string[];
  maxBytes?: number;
  progress?: number | null;
  error?: string;
  dropLabel?: string;
  selectedFile?: File | null;
  onFileSelect: (file: File | null) => void;
  onValidationError?: (reason: 'type' | 'size') => void;
}

export const FileUpload: React.FC<FileUploadProps> = ({
  label,
  accept,
  maxBytes = 10 * 1024 * 1024,
  progress = null,
  error,
  dropLabel = 'Choose a file',
  selectedFile = null,
  onFileSelect,
  onValidationError,
}) => {
  const inputRef = React.useRef<HTMLInputElement>(null);

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    if (accept && accept.length > 0 && !accept.some((t) => file.type === t || file.name.endsWith(t))) {
      onValidationError?.('type');
      return;
    }
    if (file.size > maxBytes) {
      onValidationError?.('size');
      return;
    }
    onFileSelect(file);
  };

  return (
    <div className="ui-field flex flex-col gap-1.5">
      {label && <span className="ui-field__label">{label}</span>}
      <div className="flex items-center gap-2 p-3 rounded-lg border border-dashed border-[var(--border)]">
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          accept={accept?.join(',')}
          onChange={(e) => handleFiles(e.target.files)}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          icon={<FileUp className="w-4 h-4" />}
          onClick={() => inputRef.current?.click()}
        >
          {dropLabel}
        </Button>
        {selectedFile && (
          <div className="flex items-center gap-1.5 text-xs">
            <span className="truncate max-w-[200px]">{selectedFile.name}</span>
            <button
              type="button"
              aria-label="Clear file"
              onClick={() => onFileSelect(null)}
              className="opacity-60 hover:opacity-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
      {progress !== null && (
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.min(100, Math.max(0, progress))}
          aria-label={label ?? 'Upload progress'}
          className="w-full h-1.5 rounded bg-[var(--border)] overflow-hidden"
        >
          <div
            className="h-full bg-[var(--accent,#0ea5e9)] transition-all"
            style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
          />
        </div>
      )}
      {error && <span role="alert" className="ui-field__error">{error}</span>}
    </div>
  );
};
