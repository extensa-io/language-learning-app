import { articleParamsSchema } from "@parlot/contracts";
import { useCallback, useMemo, useRef, useState } from "react";
import { useParams } from "react-router";
import { Popover, PopoverAnchor } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { useLearnLanguage } from "@/features/learn/learn-context";
import { LoadError } from "@/features/learn/load-error";
import { currentSessionGeneration } from "@/lib/unauthenticated";
import { NotFoundPage } from "@/routes/not-found";
import { DeleteArticleDialog } from "./delete-article-dialog";
import { ReaderHeader } from "./reader-header";
import { layoutParagraphs } from "./reader-layout";
import { navigableWords, stepWord, tabStopWord } from "./reader-nav";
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

type OpenWord = {
  /** Which opening this is, so a slow add cannot close a popover opened later. */
  id: number;
  index: number;
  anchor: HTMLElement;
};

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
  const { add, pendingLexeme, failedLexeme, failure } = useAddWord(
    language,
    id,
  );
  const prefetch = usePrefetchWord(language);
  const container = useRef<HTMLDivElement>(null);
  const actionsButton = useRef<HTMLButtonElement>(null);
  const openings = useRef(0);
  const [openedIn] = useState(currentSessionGeneration);
  const [open, setOpen] = useState<OpenWord | null>(null);
  const [rovingFrom, setRovingFrom] = useState(-1);
  const [message, setMessage] = useState("");
  const [deleting, setDeleting] = useState(false);

  // Rendering, the tab stop and the arrow keys all use the words that were drawn, so a
  // token the layout drops can never be a target.
  const layouts = useMemo(
    () => layoutParagraphs(article?.text ?? "", article?.tokens ?? []),
    [article],
  );
  const words = useMemo(
    () =>
      navigableWords(
        article?.tokens ?? [],
        layouts.flatMap((layout) =>
          layout.tokens.map((placed) => placed.index),
        ),
      ),
    [article, layouts],
  );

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
  if (article === undefined)
    return (
      <LoadError
        error={error}
        retry={retry}
        title="We couldn't open this article"
      />
    );

  const { tokens } = article;
  const tabStop = tabStopWord(words, rovingFrom);
  const hasUnknown = tokens.some((token) => token.status === "unknown");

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
    openings.current += 1;
    setOpen({ id: openings.current, index, anchor: element });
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
    if (!hasUnknown) setMessage("No unknown words left in this article.");
    const target = stepWord(words, index, direction);
    if (target !== null) {
      setRovingFrom(target);
      focusWord(target);
    }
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

  const addOpenWord = async (): Promise<void> => {
    const lexemeId = openToken?.lexemeId;
    if (open === null || lexemeId === undefined || lexemeId === null) return;
    if (openedIn !== currentSessionGeneration()) {
      setMessage(
        "Your session changed, so nothing was added. Reload the page and try again.",
      );
      return;
    }
    const opening = open.id;
    const added = await add(lexemeId);
    if (!added) return;
    // Only close the popover this add came from, not one opened while it was running.
    setOpen((current) => (current?.id === opening ? null : current));
    setMessage("Added to your reviews");
  };

  return (
    <div className="space-y-6">
      <ReaderHeader
        language={language}
        title={article.title}
        knownRatio={article.knownRatio}
        actionsRef={actionsButton}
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
        <ReaderText layouts={layouts} tabStop={tabStop} />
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
            if (!next) setOpen(null);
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
            failure={failure}
            failed={
              openToken.lexemeId !== null && failedLexeme === openToken.lexemeId
            }
            onAdd={() => void addOpenWord()}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              wordAt(open.index)?.focus({ preventScroll: true });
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
        returnFocusTo={actionsButton}
        openedIn={openedIn}
      />
    </div>
  );
}
