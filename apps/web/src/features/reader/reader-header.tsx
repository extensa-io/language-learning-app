import { ArrowLeft, CircleHelp, Ellipsis } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { knownLabel } from "@/features/library/known-label";
import { wordClass } from "./word-styles";

function Legend() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="How words are marked"
          className="size-11"
        >
          <CircleHelp aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        aria-label="How words are marked"
        collisionPadding={8}
        className="max-w-[calc(100vw-1rem)] space-y-3"
      >
        <ul className="space-y-2 font-serif text-lg">
          <li>
            <span className={wordClass.unknown}>palabra</span>{" "}
            <span className="font-sans text-sm text-muted-foreground">
              New to you
            </span>
          </li>
          <li>
            <span className={wordClass.learning}>palabra</span>{" "}
            <span className="font-sans text-sm text-muted-foreground">
              In your reviews
            </span>
          </li>
          <li>
            <span>palabra</span>{" "}
            <span className="font-sans text-sm text-muted-foreground">
              You know it
            </span>
          </li>
        </ul>
        <p className="hidden text-sm text-muted-foreground [@media(hover:hover)]:block">
          Keyboard: Tab into the text, then use the arrow keys to move between
          new words. Enter opens a word, Escape closes it.
        </p>
      </PopoverContent>
    </Popover>
  );
}

/**
 * Stays in view while reading: the way back, the title, how much of the text the learner
 * already knows (the server's number), and the article's actions.
 */
export function ReaderHeader({
  language,
  title,
  knownRatio,
  onDelete,
  actionsRef,
}: {
  language: string;
  title: string;
  knownRatio: number;
  onDelete: () => void;
  actionsRef: React.Ref<HTMLButtonElement>;
}) {
  const percent = Math.round(knownRatio * 100);
  return (
    <header className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-[5] -mx-4 border-b bg-background/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 lg:top-0 lg:-mx-8 lg:px-8">
      <div className="flex items-center gap-1">
        <Button asChild variant="ghost" size="icon" className="size-11">
          <Link to={`/learn/${language}/library`} aria-label="Back to Library">
            <ArrowLeft aria-hidden="true" />
          </Link>
        </Button>
        <h1
          className="min-w-0 flex-1 truncate text-base font-semibold"
          title={title}
        >
          {title}
        </h1>
        <Legend />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              ref={actionsRef}
              variant="ghost"
              size="icon"
              aria-label="Article actions"
              className="size-11"
            >
              <Ellipsis aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onDelete}>
              Delete article
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="flex items-center gap-3 pl-1">
        <Progress
          value={percent}
          aria-label="Known words"
          aria-valuetext={knownLabel(knownRatio)}
          className="h-2 flex-1"
        />
        <span className="w-24 text-right text-sm tabular-nums text-muted-foreground">
          {knownLabel(knownRatio)}
        </span>
      </div>
    </header>
  );
}
