import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Modal, useToast } from "@boilerplate/ui-common";
import { punchCode } from "../api/attendance";

type Shown = Awaited<ReturnType<typeof punchCode>>;

/** The screen at the door: the current code and its QR, renewed as they expire. */
export function DoorCode() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [shown, setShown] = useState<Shown | null>(null);

  const fetchCode = useCallback(async () => {
    try {
      setShown(await punchCode());
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("attendance.failed"),
        "error",
      );
    }
  }, [showToast, t]);

  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(
      () => void fetchCode(),
      shown.validForSeconds * 1000,
    );
    return () => clearTimeout(timer);
  }, [shown, fetchCode]);

  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => void fetchCode()}>
        {t("attendance.showCode")}
      </Button>
      {shown && (
        <Modal
          isOpen
          title={t("attendance.showCode")}
          onClose={() => setShown(null)}
        >
          {shown.qr && <img src={shown.qr} alt={t("attendance.scanToPunch")} />}
          <p>
            <strong>{shown.code}</strong>
          </p>
        </Modal>
      )}
    </>
  );
}
