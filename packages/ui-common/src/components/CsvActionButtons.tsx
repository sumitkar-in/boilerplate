import React, { useRef } from 'react';
import { FileDown, FileUp } from 'lucide-react';
import { Button } from './Button';

export interface CsvActionButtonsProps {
  canImport?: boolean;
  busy?: boolean;
  importLabel?: string;
  exportLabel?: string;
  /** File types the import picker offers. */
  accept?: string;
  onImportFile: (file: File) => void;
  /** Leave out where there is nothing to export. */
  onExport?: () => void;
}

export const CsvActionButtons: React.FC<CsvActionButtonsProps> = ({
  canImport = true,
  busy = false,
  importLabel = 'Import CSV',
  exportLabel = 'Export CSV',
  accept = '.csv,text/csv',
  onImportFile,
  onExport,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <>
      {canImport && (
        <>
          <input
            ref={fileRef}
            type="file"
            accept={accept}
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                onImportFile(file);
                e.target.value = '';
              }
            }}
          />
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
          >
            <FileUp size={14} aria-hidden="true" />
            {importLabel}
          </Button>
        </>
      )}
      {onExport && (
        <Button
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={onExport}
      >
        <FileDown size={14} aria-hidden="true" />
        {exportLabel}
      </Button>
      )}
    </>
  );
};
