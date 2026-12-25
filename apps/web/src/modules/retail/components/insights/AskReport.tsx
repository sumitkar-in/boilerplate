import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Button, Input, useToast } from "@boilerplate/ui-common";
import { askReport, type Answer } from "../../api/ai";
import { AnswerTable } from "./AnswerTable";

/** A question in words, answered by the ordinary reports. The dates used are shown with the answer. */
export function AskReport() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<Answer>();
  const [busy, setBusy] = useState(false);
  const ask = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setAnswer(undefined);
    try {
      setAnswer(
        await askReport(question, new Date().toLocaleDateString("en-CA")),
      );
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : t("retail.failed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-semibold">{t("retail.insights.askTitle")}</h2>
      <p className="text-sm opacity-70">{t("retail.insights.askNote")}</p>
      <form className="flex items-end gap-2 [&_.ui-field]:mb-0" onSubmit={ask}>
        <Input
          label={t("retail.insights.question")}
          value={question}
          minLength={5}
          maxLength={500}
          required
          onChange={(e) => setQuestion(e.target.value)}
        />
        <Button type="submit" disabled={busy}>
          {t("retail.insights.ask")}
        </Button>
      </form>
      {answer && <AnswerTable answer={answer} />}
    </section>
  );
}
