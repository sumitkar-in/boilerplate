import {
  DIGEST_FREQUENCIES,
  type DigestFrequency,
} from "@boilerplate/contracts";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getDigest, saveDigest } from "./api";

export function DigestChoice({ fail }: { fail: (err: unknown) => void }) {
  const { t } = useTranslation();
  const [frequency, setFrequency] = useState<DigestFrequency>("off");

  useEffect(() => {
    getDigest().then((row) => setFrequency(row.frequency), fail);
  }, [fail]);

  return (
    <label className="card flex items-center gap-3">
      {t("inbox.digest.label")}
      <select
        value={frequency}
        onChange={(event) =>
          void saveDigest(event.target.value as DigestFrequency).then(
            (row) => setFrequency(row.frequency),
            fail,
          )
        }
      >
        {DIGEST_FREQUENCIES.map((value) => (
          <option key={value} value={value}>
            {t(`inbox.digest.${value}`)}
          </option>
        ))}
      </select>
    </label>
  );
}
