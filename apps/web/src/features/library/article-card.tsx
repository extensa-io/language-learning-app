import type { ArticleListItem, ArticleSource } from "@parlot/contracts";
import { FileText, Link as LinkIcon, Rss, type LucideIcon } from "lucide-react";
import { Link } from "react-router";
import { knownLabel } from "./known-label";

const sources: Readonly<
  Record<ArticleSource, { icon: LucideIcon; label: string }>
> = {
  feed: { icon: Rss, label: "From a feed" },
  link: { icon: LinkIcon, label: "From a link" },
  text: { icon: FileText, label: "Pasted text" },
};

const plural = (count: number, one: string, many: string): string =>
  `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;

/** One article in the library. The whole card is the link to the reader. */
export function ArticleCard({
  article,
  language,
}: {
  article: ArticleListItem;
  language: string;
}) {
  const { icon: Icon, label } = sources[article.source];
  return (
    <li>
      <Link
        to={`/learn/${language}/read/${article.id}`}
        aria-label={article.title}
        className="flex h-full flex-col gap-3 rounded-xl border p-4 outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span className="line-clamp-2 text-lg leading-snug font-semibold">
          {article.title}
        </span>
        <span className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
          <span role="img" aria-label={label} title={label}>
            <Icon aria-hidden="true" className="size-4" />
          </span>
          <span className="rounded-full bg-secondary px-2.5 py-0.5 font-medium text-secondary-foreground">
            {knownLabel(article.knownRatio)}
          </span>
          <span>{plural(article.newLemmaCount, "new word", "new words")}</span>
          <span>{plural(article.wordCount, "word", "words")}</span>
        </span>
      </Link>
    </li>
  );
}
