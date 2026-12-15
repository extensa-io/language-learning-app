import type { Enrollment, LanguageSummary } from "@parlot/contracts";
import { Link } from "react-router";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { LanguageChooser } from "./language-chooser";
import { languageLabel } from "./language-label";
import { LoadError } from "./load-error";
import { useEnrollments, useLanguages } from "./use-enrollments";
import { useProgress } from "./use-progress";

function EnrollmentCard({
  enrollment,
  languages,
}: {
  enrollment: Enrollment;
  languages: readonly LanguageSummary[];
}) {
  const { language, level } = enrollment;
  const { progress } = useProgress(language);
  const name = languageLabel(language, languages);
  return (
    <Card>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{name}</h2>
          <Badge variant="secondary">{level}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          {progress === undefined
            ? " "
            : `${String(progress.dueToday)} due today`}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link
              to={`/learn/${language}/review`}
              aria-label={`Start ${name} review`}
            >
              Start review
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link
              to={`/learn/${language}/progress`}
              aria-label={`${name} progress`}
            >
              Progress
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * What Home shows a signed-in learner: language cards to start learning with no
 * enrollment, otherwise a card per enrolled language.
 */
export function LearnHome() {
  const enrollmentsQuery = useEnrollments();
  const languagesQuery = useLanguages();
  const { enrollments } = enrollmentsQuery;
  const { languages } = languagesQuery;

  if (enrollmentsQuery.isLoading || languagesQuery.isLoading)
    return (
      <div
        role="status"
        aria-label="Loading your languages"
        className="grid gap-3 sm:grid-cols-2"
      >
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
    );
  if (enrollments === undefined)
    return (
      <LoadError
        error={enrollmentsQuery.error}
        retry={enrollmentsQuery.retry}
        title="We couldn't load your languages"
      />
    );
  if (languages === undefined)
    return (
      <LoadError
        error={languagesQuery.error}
        retry={languagesQuery.retry}
        title="We couldn't load the languages"
      />
    );

  const available = languages.filter(
    ({ code }) => !enrollments.some((e) => e.language === code),
  );

  if (enrollments.length === 0)
    return (
      <section className="space-y-4">
        <h2 className="text-xl font-semibold">What would you like to learn?</h2>
        <p className="text-muted-foreground">
          Pick a language to begin. You&apos;ll choose your starting level next.
        </p>
        <LanguageChooser languages={available} />
      </section>
    );

  return (
    <div className="space-y-6">
      <section
        aria-label="Your languages"
        className="grid gap-3 sm:grid-cols-2"
      >
        {enrollments.map((enrollment) => (
          <EnrollmentCard
            key={enrollment.language}
            enrollment={enrollment}
            languages={languages}
          />
        ))}
      </section>
      {available.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Add a language</h2>
          <LanguageChooser languages={available} />
        </section>
      )}
    </div>
  );
}
