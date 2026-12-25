import { useState } from "react";
import { Mail, MessageCircle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, Input, Modal, useToast } from "@boilerplate/ui-common";
import { ShareFileButton } from "./ShareFileButton";

type Props = {
  title: string;
  email?: string;
  phone?: string;
  /** The message a WhatsApp chat opens with. */
  message: string;
  send: (to: string) => Promise<unknown>;
  /** API path of the PDF. */
  pdfPath: string;
  fileName: string;
  onClose: () => void;
};

/**
 * Emails the PDF, hands the file to the device's share sheet (WhatsApp among its targets), or opens a WhatsApp
 * chat with a message. The chat link cannot carry the file.
 */
export function ShareDialog(p: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [to, setTo] = useState(p.email ?? "");
  const [phone, setPhone] = useState(p.phone ?? "");
  const [sending, setSending] = useState(false);
  const digits = phone.replace(/\D/g, "");

  async function email() {
    setSending(true);
    try {
      await p.send(to.trim());
      showToast(t("retail.share.queued"), "success");
      p.onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("retail.failed"), "error");
    } finally {
      setSending(false);
    }
  }
  return (
    <Modal isOpen onClose={p.onClose} title={p.title}>
      <div className="flex flex-col gap-3">
        <Input
          label={t("retail.share.email")}
          type="email"
          value={to}
          onChange={(e) => setTo(e.target.value)}
        />
        <Button
          variant="primary"
          disabled={!to.includes("@") || sending}
          onClick={() => void email()}
        >
          <Mail size={14} aria-hidden="true" />
          {t("retail.share.send")}
        </Button>
        <ShareFileButton
          path={p.pdfPath}
          fileName={p.fileName}
          message={p.message}
        />
        <Input
          label={t("retail.share.phone")}
          inputMode="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
        <Button
          variant="outline"
          disabled={digits.length < 8}
          onClick={() =>
            window.open(
              `https://wa.me/${digits}?text=${encodeURIComponent(p.message)}`,
              "_blank",
              "noopener",
            )
          }
        >
          <MessageCircle size={14} aria-hidden="true" />
          {t("retail.share.whatsapp")}
        </Button>
      </div>
    </Modal>
  );
}
