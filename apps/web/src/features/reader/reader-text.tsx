import type { ArticleToken } from "@parlot/contracts";
import { memo, useMemo } from "react";
import { layoutParagraphs, type ParagraphLayout } from "./reader-layout";
import { wordClass } from "./word-styles";

const labels = {
  unknown: "unknown word",
  learning: "learning word",
} as const;

type ParagraphProps = {
  layout: ParagraphLayout;
  /** Global index of the unknown word that is the reader's one tab stop, if in this paragraph. */
  tabStop: number | null;
};

function sameParagraph(a: ParagraphProps, b: ParagraphProps): boolean {
  return (
    a.tabStop === b.tabStop &&
    a.layout.start === b.layout.start &&
    a.layout.text === b.layout.text &&
    a.layout.tokens.length === b.layout.tokens.length &&
    a.layout.tokens.every((placed, i) => {
      const other = b.layout.tokens[i];
      return (
        other !== undefined &&
        other.index === placed.index &&
        other.token.start === placed.token.start &&
        other.token.end === placed.token.end &&
        other.token.status === placed.token.status
      );
    })
  );
}

/** Re-renders only when its own words change status, so an add touches a few paragraphs. */
const Paragraph = memo(function Paragraph({ layout, tabStop }: ParagraphProps) {
  const parts: React.ReactNode[] = [];
  let cursor = layout.start;
  for (const { index, token } of layout.tokens) {
    if (token.start > cursor)
      parts.push(
        layout.text.slice(cursor - layout.start, token.start - layout.start),
      );
    const surface = layout.text.slice(
      token.start - layout.start,
      token.end - layout.start,
    );
    parts.push(
      <Word
        key={token.start}
        index={index}
        token={token}
        surface={surface}
        tabStop={tabStop === index}
      />,
    );
    cursor = token.end;
  }
  if (cursor < layout.start + layout.text.length)
    parts.push(layout.text.slice(cursor - layout.start));
  return <p className="reading mx-auto mb-5">{parts}</p>;
}, sameParagraph);

function Word({
  index,
  token,
  surface,
  tabStop,
}: {
  index: number;
  token: ArticleToken;
  surface: string;
  tabStop: boolean;
}) {
  const { status } = token;
  if (status === "ignored") return <span data-status="ignored">{surface}</span>;
  if (status === "known")
    return (
      <span data-token={index} data-status="known" className={wordClass.known}>
        {surface}
      </span>
    );
  return (
    <span
      data-token={index}
      data-status={status}
      role="button"
      tabIndex={status === "unknown" && tabStop ? 0 : -1}
      aria-label={`${surface}, ${labels[status]}`}
      className={`${wordClass[status]} scroll-mt-40`}
    >
      {surface}
    </span>
  );
}

/**
 * The article text, paragraph by paragraph, with each word marked by status. Text
 * between words is plain text, so copying gives back the original.
 */
export function ReaderText({
  text,
  tokens,
  tabStop,
}: {
  text: string;
  tokens: readonly ArticleToken[];
  tabStop: number | null;
}) {
  const layouts = useMemo(() => layoutParagraphs(text, tokens), [text, tokens]);
  return (
    <>
      {layouts.map((layout) => {
        const owns =
          tabStop !== null && layout.tokens.some((p) => p.index === tabStop);
        return (
          <Paragraph
            key={layout.start}
            layout={layout}
            tabStop={owns ? tabStop : null}
          />
        );
      })}
    </>
  );
}
