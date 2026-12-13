import { Printer } from 'lucide-react';
import { Button } from './Button';
import { useToast } from './Toast';

export interface PdfButtonProps {
  /** Fetches and opens the document. Rejecting shows `failedMessage` (or the error's own message). */
  onOpen: () => Promise<void>;
  label: string;
  /** Shown when the document cannot be made and the error has no message of its own. */
  failedMessage: string;
  size?: 'sm' | 'md';
  variant?: 'primary' | 'outline' | 'ghost' | 'secondary';
}

/** One button for every printable document. The app decides how the PDF is fetched; this only shows the button and the failure. */
export function PdfButton({
  onOpen,
  label,
  failedMessage,
  size = 'sm',
  variant = 'outline',
}: PdfButtonProps) {
  const { showToast } = useToast();
  const open = () =>
    onOpen().catch((e: unknown) =>
      showToast(e instanceof Error && e.message ? e.message : failedMessage, 'error'),
    );
  return (
    <Button variant={variant} size={size} onClick={() => void open()}>
      <Printer size={14} aria-hidden="true" />
      {label}
    </Button>
  );
}
