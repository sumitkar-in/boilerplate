import { useTranslation } from "react-i18next";
import { Button, Input, Modal } from "@boilerplate/ui-common";

export interface SpaceForm {
  key: string;
  name: string;
  description: string;
}

interface CreateSpaceModalProps {
  isOpen: boolean;
  form: SpaceForm;
  onChange: (form: SpaceForm) => void;
  onClose: () => void;
  onSave: () => void;
}

export function CreateSpaceModal({
  isOpen,
  form,
  onChange,
  onClose,
  onSave,
}: CreateSpaceModalProps) {
  const { t } = useTranslation();
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t("documents.createSpaceTitle")}
      maxWidth="720px"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" onClick={onSave}>
            {t("documents.create")}
          </Button>
        </>
      }
    >
      <Input
        label={t("documents.key")}
        value={form.key}
        onChange={(event) =>
          onChange({ ...form, key: event.target.value.toUpperCase() })
        }
        placeholder="ENG"
      />
      <Input
        label={t("documents.name")}
        value={form.name}
        onChange={(event) => onChange({ ...form, name: event.target.value })}
        placeholder="Engineering"
      />
      <Input
        label={t("documents.description")}
        value={form.description}
        onChange={(event) =>
          onChange({ ...form, description: event.target.value })
        }
      />
    </Modal>
  );
}
