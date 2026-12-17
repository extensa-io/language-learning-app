import { BookPlus } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { BookOpen } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { currentSessionGeneration } from "@/lib/unauthenticated";
import { useLearnLanguage } from "@/features/learn/learn-context";
import { languageLabel } from "@/features/learn/language-label";
import { LoadError } from "@/features/learn/load-error";
import { useLanguages } from "@/features/learn/use-enrollments";
import { AddTextDialog } from "./add-text-dialog";
import { ArticleCard } from "./article-card";
import { useArticles } from "./use-articles";

/** `/learn/:lang/library`: the learner's articles, newest first, and a way to add text. */
export function LibraryPage() {
  const language = useLearnLanguage();
  const { languages } = useLanguages();
  const { articles, isLoading, error, retry } = useArticles(language);
  const [adding, setAdding] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const headerButton = useRef<HTMLButtonElement>(null);
  const [openedIn, setOpenedIn] = useState(currentSessionGeneration);

  const openDialog = (): void => {
    // Both Add buttons restore focus to the one in the header: the empty-state button
    // goes away once the first article is added.
    opener.current = headerButton.current;
    setOpenedIn(currentSessionGeneration());
    setAdding(true);
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Library</h1>
        <Button ref={headerButton} onClick={openDialog}>
          <BookPlus aria-hidden="true" />
          Add text
        </Button>
      </div>
      <Articles
        language={language}
        articles={articles}
        isLoading={isLoading}
        error={error}
        retry={retry}
        onAdd={openDialog}
      />
      <AddTextDialog
        open={adding}
        onOpenChange={setAdding}
        language={language}
        languageName={languageLabel(language, languages)}
        returnFocusTo={opener}
        openedIn={openedIn}
      />
    </section>
  );
}

function Articles({
  language,
  articles,
  isLoading,
  error,
  retry,
  onAdd,
}: {
  language: string;
  articles: ReturnType<typeof useArticles>["articles"];
  isLoading: boolean;
  error: ReturnType<typeof useArticles>["error"];
  retry: () => void;
  onAdd: () => void;
}) {
  if (isLoading)
    return (
      <div
        role="status"
        aria-label="Loading your library"
        className="grid gap-3 md:grid-cols-2"
      >
        {[0, 1, 2].map((card) => (
          <Skeleton key={card} className="h-28" />
        ))}
      </div>
    );
  if (articles === undefined)
    return (
      <LoadError
        error={error}
        retry={retry}
        title="We couldn't load your library"
      />
    );
  if (articles.length === 0)
    return (
      <EmptyState
        icon={BookOpen}
        title="Your library is empty."
        action={<Button onClick={onAdd}>Add text</Button>}
      >
        Paste something you'd enjoy reading, like an article or a message from a
        friend. We'll mark the words you don't know yet.
      </EmptyState>
    );
  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {articles.map((article) => (
        <ArticleCard key={article.id} article={article} language={language} />
      ))}
    </ul>
  );
}
