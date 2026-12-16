import { articleParamsSchema, type ArticleToken } from "@parlot/contracts";
import { useCallback, useRef, useState } from "react";
import { useParams } from "react-router";
import { Popover, PopoverAnchor } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { useLearnLanguage } from "@/features/learn/learn-context";
import { LoadError } from "@/features/learn/load-error";
import { NotFoundPage } from "@/routes/not-found";
import { DeleteArticleDialog } from "./delete-article-dialog";
import { ReaderHeader } from "./reader-header";
import { ReaderText } from "./reader-text";
import { useAddWord, useArticle, usePrefetchWord } from "./use-reader";
import { WordPopover } from "./word-popover";

const forward = new Set(["ArrowRight", "ArrowDown"]);
const backward = new Set(["ArrowLeft", "ArrowUp"]);

/** The index of the word under an event, from the nearest word element. */
function wordIndexOf(target: EventTarget): number | null {
  if (!(target instanceof Element)) return null;
  const raw = target.closest<HTMLElement>("[data-token]")?.dataset["token"];
  if (raw === undefined) return null;
  const index = Number(raw);
  return Number.isInteger(index) ? index : null;
}

/** The next (or previous) unknown word after `from`, or `null` at the end. */
function nextUnknown(
  tokens: readonly ArticleToken[],
  from: number,
  direction: 1 | -1,
): number | null {
  for (let i = from + direction; i >= 0 && i < tokens.length; i += direction)
    if (tokens[i]?.status === "unknown") return i;
  return null;
}

/** `/learn/:lang/read/:id`. A malformed id is not-found without asking the server. */
export function ReaderPage() {
  const language = useLearnLanguage();
  const params = articleParamsSchema.safeParse({
    lang: language,
    id: useParams()["id"],
  });
  if (!params.success) return <NotFoundPage />;
  return <Reader language={language} id={params.data.id} />;
}

function Reader({ language, id }: { language: string; id: string }) {
  const { article, isLoading, error, retry } = useArticle(language, id);
  const { add, pendingLexeme, failedLexeme } = useAddWord(language, id);
  const prefetch = usePrefetchWord(language);
  const container = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<{
    index: number;
    anchor: HTMLElement;
  } | null>(null);
  const [rovingFrom, setRovingFrom] = useState(-1);
  const [message, setMessage] = useState("");
  const [deleting, setDeleting] = useState(false);

  const tokens = article?.tokens;
  const wordAt = useCallback(
    (index: number) =>
      container.current?.querySelector<HTMLElement>(
        `[data-token="${String(index)}"]`,
      ) ?? null,
    [],
  );

  if (isLoading)
    return (
      <div role="status" aria-label="Loading the article" className="space-y-3">
        <Skeleton className="h-10 w-full" />
        {[0, 1, 2, 3, 4, 5].map((line) => (
          <Skeleton key={line} className="mx-auto h-5 w-full max-w-[68ch]" />
        ))}
      </div>
    );
  // A 404 is final even when an older copy is cached, so a deleted article never reappears.
  if (error?.code === "not_found") return <NotFoundPage />;
  if (article === undefined || tokens === undefined) {
    return (
      <LoadError
        error={error}
        retry={retry}
        title="We couldn't open this article"
      />
    );
  }

  // The one tab stop: the word last focused if still unknown, else the next unknown, else the first.
  const tabStop =
    tokens[rovingFrom]?.status === "unknown"
      ? rovingFrom
      : (nextUnknown(tokens, rovingFrom, 1) ?? nextUnknown(tokens, -1, 1));

  const focusWord = (index: number): void => {
    const element = wordAt(index);
    if (element === null) return;
    element.focus();
    element.scrollIntoView({ block: "center" });
  };

  const openWord = (index: number, element: HTMLElement): void => {
    const token = tokens[index];
    if (token === undefined || token.status === "ignored") return;
    setMessage("");
    setOpen({ index, anchor: element });
  };

  const onClick = (event: React.MouseEvent): void => {
    const index = wordIndexOf(event.target);
    const element =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>("[data-token]")
        : null;
    if (index !== null && element !== null) openWord(index, element);
  };

  const onKeyDown = (event: React.KeyboardEvent): void => {
    const index = wordIndexOf(event.target);
    if (index === null) return;
    if (event.key === "Enter" || event.key === " ") {
      const element = wordAt(index);
      if (element === null) return;
      event.preventDefault();
      openWord(index, element);
      return;
    }
    const direction = forward.has(event.key)
      ? 1
      : backward.has(event.key)
        ? -1
        : null;
    if (direction === null) return;
    event.preventDefault();
    const target = nextUnknown(tokens, index, direction);
    if (target !== null) {
      setRovingFrom(target);
      focusWord(target);
    } else if (nextUnknown(tokens, -1, 1) === null)
      setMessage("No unknown words left in this article.");
  };

  const warm = (event: React.SyntheticEvent): void => {
    const index = wordIndexOf(event.target);
    const lexemeId = index === null ? null : (tokens[index]?.lexemeId ?? null);
    if (lexemeId !== null) prefetch(lexemeId);
  };

  const openToken = open === null ? undefined : tokens[open.index];
  const surface =
    openToken === undefined
      ? ""
      : article.text.slice(openToken.start, openToken.end);

  const closePopover = (): void => {
    setOpen(null);
  };

  const addOpenWord = async (): Promise<void> => {
    if (open === null || openToken?.lexemeId == null) return;
    const added = await add(openToken.lexemeId);
    if (!added) return;
    setOpen(null);
    setMessage("Added to your reviews");
  };

  return (
    <div className="space-y-6">
      <ReaderHeader
        language={language}
        title={article.title}
        knownRatio={article.knownRatio}
        onDelete={() => {
          setDeleting(true);
        }}
      />
      <div
        ref={container}
        lang={language}
        onClick={onClick}
        onKeyDown={onKeyDown}
        onFocus={(event) => {
          const index = wordIndexOf(event.target);
          if (index !== null) setRovingFrom(index);
          warm(event);
        }}
        onMouseOver={warm}
        className="pb-16"
      >
        <ReaderText text={article.text} tokens={tokens} tabStop={tabStop} />
      </div>
      <p
        role="status"
        className="text-center text-sm text-muted-foreground empty:hidden"
      >
        {message}
      </p>
      {open !== null && openToken !== undefined && (
        <Popover
          open
          onOpenChange={(next) => {
            if (!next) closePopover();
          }}
        >
          <PopoverAnchor virtualRef={{ current: open.anchor }} />
          <WordPopover
            language={language}
            token={openToken}
            surface={surface}
            adding={
              openToken.lexemeId !== null &&
              pendingLexeme === openToken.lexemeId
            }
            failed={
              openToken.lexemeId !== null && failedLexeme === openToken.lexemeId
            }
            onAdd={() => void addOpenWord()}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              const element = wordAt(open.index);
              element?.focus({ preventScroll: true });
            }}
          />
        </Popover>
      )}
      <DeleteArticleDialog
        open={deleting}
        onOpenChange={setDeleting}
        language={language}
        articleId={id}
        title={article.title}
      />
    </div>
  );
}
