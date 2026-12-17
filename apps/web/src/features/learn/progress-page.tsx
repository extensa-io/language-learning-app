import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { BarChart } from "./bar-chart";
import { useLearnLanguage } from "./learn-context";
import { LoadError } from "./load-error";
import { learnKeys } from "./learn-keys";
import { chartBars } from "./progress-chart";
import { useProgress } from "./use-progress";
import { useUtcToday } from "./utc-day";

function Tile({
  label,
  value,
  action,
}: {
  label: string;
  value: number;
  /** A link under the value, in its own `dd` so the list stays valid. */
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border p-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-3xl font-semibold">{value}</dd>
      {action !== undefined && <dd>{action}</dd>}
    </div>
  );
}

/** `/learn/:lang/progress`. */
export function ProgressPage() {
  const language = useLearnLanguage();
  const { progress, isLoading, error, retry } = useProgress(language);
  const queryClient = useQueryClient();
  const refreshForNewDay = useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: learnKeys.progress(language),
    });
  }, [queryClient, language]);
  const today = useUtcToday(refreshForNewDay);

  if (isLoading)
    return (
      <div
        role="status"
        aria-label="Loading your progress"
        className="space-y-4"
      >
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((tile) => (
            <Skeleton key={tile} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-48 w-full max-w-xl" />
      </div>
    );
  if (progress === undefined)
    return (
      <LoadError
        error={error}
        retry={retry}
        title="We couldn't load your progress"
      />
    );

  const reviews = progress.reviewsLast7Days.reduce(
    (sum, { count }) => sum + count,
    0,
  );
  const isEmpty =
    reviews === 0 &&
    progress.counts.learning === 0 &&
    progress.counts.known === 0;

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">Your progress</h1>
      {isEmpty ? (
        <div className="space-y-3 rounded-xl border p-6">
          <p>Your progress will appear here once you start reviewing.</p>
          <Button asChild>
            <Link to={`/learn/${language}/review`}>
              Start your first review
            </Link>
          </Button>
        </div>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile
              label="Estimated known words"
              value={progress.estimatedKnownWords}
            />
            <Tile
              label="Due today"
              value={progress.dueToday}
              action={
                progress.dueToday > 0 ? (
                  <Link
                    to={`/learn/${language}/review`}
                    className="text-sm text-primary-text underline underline-offset-4"
                  >
                    Start review
                  </Link>
                ) : undefined
              }
            />
            <Tile label="Learning" value={progress.counts.learning} />
            <Tile label="Known" value={progress.counts.known} />
          </dl>
          <BarChart
            title="Reviews in the last 7 days"
            summary={`${String(reviews)} ${reviews === 1 ? "review" : "reviews"} in the last 7 days`}
            valueLabel="Reviews"
            bars={chartBars(progress, today)}
          />
        </>
      )}
    </section>
  );
}
