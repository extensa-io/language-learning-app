import type { ArticleToken } from "@parlot/contracts";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { PopoverContent } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import type { ApiClientError } from "@/lib/api";
import { loadFailureMessage } from "@/features/learn/api-failure";
import { failureCopy } from "@/features/learn/error-copy";
import { useRetryCooldown } from "@/features/learn/use-retry-cooldown";
import { partOfSpeechLabel } from "@/features/learn/ratings";
import { statusText } from "./word-styles";
import { useWordInfo } from "./use-reader";

/** The meaning of a word, from its lookup: loading, failed, or the gloss or a note that there is none. */
function Meaning({
  language,
  lexemeId,
}: {
  language: string;
  lexemeId: string | null;
}) {
  const { word, isLoading, error, retry } = useWordInfo(language, lexemeId);
  const cooling = useRetryCooldown(error);
  if (lexemeId === null)
    return (
      <p className="text-sm text-muted-foreground">
        This word isn't in our word list yet, so we can't show a meaning or add
        it.
      </p>
    );
  if (isLoading)
    return (
      <div role="status" aria-label="Loading the meaning">
        <Skeleton className="h-5 w-40" />
      </div>
    );
  if (word === undefined)
    return (
      <div role="alert" className="space-y-2">
        <p className="text-sm text-muted-foreground">
          {loadFailureMessage(error)}
        </p>
        <Button variant="outline" size="sm" onClick={retry} disabled={cooling}>
          Try again
        </Button>
      </div>
    );
  if (word.gloss === null)
    return (
      <p className="text-sm text-muted-foreground">
        We don't have a meaning for this one right now.{" "}
        <Link
          to="/settings/ai"
          className="text-primary-text underline underline-offset-4"
        >
          Check your AI access
        </Link>
      </p>
    );
  return <p className="text-base">{word.gloss}</p>;
}

/**
 * What the learner sees when they open a word: the word, how it stands for them, its
 * meaning, and the action that fits its status. The status comes from the page, so an
 * add shows at once.
 */
export function WordPopover({
  language,
  token,
  surface,
  adding,
  failed,
  failure,
  onAdd,
  onCloseAutoFocus,
}: {
  language: string;
  token: ArticleToken;
  surface: string;
  adding: boolean;
  failed: boolean;
  failure?: ApiClientError | undefined;
  onAdd: () => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  const { status } = token;
  const cooling = useRetryCooldown(failed ? failure : undefined);
  return (
    <PopoverContent
      aria-label={`Word: ${token.lemma}`}
      role="dialog"
      collisionPadding={8}
      className="max-w-[calc(100vw-1rem)] space-y-3"
      onCloseAutoFocus={onCloseAutoFocus}
    >
      {status === "unknown" && token.lexemeId !== null && (
        <Button
          className="min-h-11 w-full"
          disabled={adding || cooling}
          onClick={onAdd}
        >
          {failed ? "Try again" : "Add to my reviews"}
        </Button>
      )}
      {status === "learning" && (
        <Button className="min-h-11 w-full" variant="outline" disabled>
          In your reviews
        </Button>
      )}
      {status === "known" && (
        <p className="text-sm font-medium">You know this word</p>
      )}
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          {failure?.code === "rate_limited"
            ? failureCopy(failure)
            : "We couldn't add that word. Please try again."}
        </p>
      )}
      <div>
        <p lang={language} className="font-serif text-2xl leading-tight">
          {token.lemma}
        </p>
        <p className="text-sm text-muted-foreground">
          {partOfSpeechLabel(token.pos)}
          {surface.toLowerCase() !== token.lemma.toLowerCase() && (
            <>
              {" · "}
              <span lang={language}>{surface}</span>
            </>
          )}
          {" · "}
          {statusText[status]}
        </p>
      </div>
      <Meaning language={language} lexemeId={token.lexemeId} />
    </PopoverContent>
  );
}
