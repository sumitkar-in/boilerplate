import DOMPurify from "dompurify";
import { DocumentPreviewPane } from "@boilerplate/ui-common";
import type { DocumentDetail } from "../api";
import { markdownToHtml } from "../lib/markdown";

export function DocumentReader({ detail }: { detail: DocumentDetail }) {
  const rawHtml =
    detail.format === "markdown"
      ? markdownToHtml(detail.content)
      : detail.content;

  return (
    <DocumentPreviewPane
      title={detail.title}
      labels={detail.labels}
      sanitizedHtml={DOMPurify.sanitize(rawHtml)}
    />
  );
}
