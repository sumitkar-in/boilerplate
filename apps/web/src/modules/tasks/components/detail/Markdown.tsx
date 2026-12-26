import {
  parseMarkdown,
  type MarkdownBlock,
  type MarkdownInline,
} from "@boilerplate/contracts";
import { Fragment } from "react";

const inline = (parts: MarkdownInline[]) =>
  parts.map((part, i) => {
    switch (part.type) {
      case "bold":
        return <strong key={i}>{inline(part.children)}</strong>;
      case "italic":
        return <em key={i}>{inline(part.children)}</em>;
      case "code":
        return <code key={i}>{part.text}</code>;
      case "link":
        return (
          <a key={i} href={part.href} target="_blank" rel="noreferrer noopener">
            {part.text}
          </a>
        );
      default:
        return <Fragment key={i}>{part.text}</Fragment>;
    }
  });

const lines = (rows: MarkdownInline[][]) =>
  rows.map((row, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {inline(row)}
    </Fragment>
  ));

function Block({ block }: { block: MarkdownBlock }) {
  switch (block.type) {
    case "heading": {
      // The page's own headings come first.
      const Tag = `h${block.level + 2}` as "h3" | "h4" | "h5";
      return <Tag>{inline(block.children)}</Tag>;
    }
    case "code":
      return (
        <pre className="overflow-x-auto">
          <code>{block.text}</code>
        </pre>
      );
    case "quote":
      return (
        <blockquote className="border-l-2 border-[var(--border)] pl-3">
          {lines(block.lines)}
        </blockquote>
      );
    case "bullets":
    case "numbers": {
      const List = block.type === "bullets" ? "ul" : "ol";
      return (
        <List className={block.type === "bullets" ? "list-disc pl-5" : "list-decimal pl-5"}>
          {block.items.map((item, i) => (
            <li key={i}>{inline(item)}</li>
          ))}
        </List>
      );
    }
    default:
      return <p>{lines(block.lines)}</p>;
  }
}

export function Markdown({ source }: { source: string }) {
  return (
    <div className="flex flex-col gap-2 break-words">
      {parseMarkdown(source).map((block, i) => (
        <Block key={i} block={block} />
      ))}
    </div>
  );
}
