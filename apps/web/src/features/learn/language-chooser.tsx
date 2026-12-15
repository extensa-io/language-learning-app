import type { CefrLevel, LanguageSummary } from "@parlot/contracts";
import { useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { failureOf } from "./api-failure";
import { LevelDialog } from "./level-dialog";
import { useEnroll } from "./use-enrollments";

/** A card per language; choosing one asks for a level, enrolls, and opens the first review. */
export function LanguageChooser({
  languages,
}: {
  languages: readonly LanguageSummary[];
}) {
  const navigate = useNavigate();
  const enroll = useEnroll();
  const [chosen, setChosen] = useState<LanguageSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setChosen(null);
    setError(null);
    enroll.reset();
  };

  // Completion runs from this promise, not from per-call callbacks: those are dropped
  // when Home re-renders without this chooser (for example once the enrollment list
  // refreshes), which would skip the navigation.
  const confirm = async (language: LanguageSummary, level: CefrLevel) => {
    setError(null);
    try {
      const enrollment = await enroll.mutateAsync({
        language: language.code,
        level,
      });
      void navigate(`/learn/${enrollment.language}/review`);
    } catch (cause) {
      const failure = failureOf(cause);
      const message =
        failure?.code === "conflict"
          ? `You're already learning ${language.name}.`
          : (failure?.message ?? "Something went wrong. Please try again.");
      setError(message);
      toast.error(message);
    }
  };

  return (
    <>
      <ul className="grid gap-3 sm:grid-cols-2">
        {languages.map((language) => (
          <li key={language.code}>
            <Button
              variant="outline"
              className="h-auto w-full flex-col items-start gap-0 p-4 text-left"
              aria-label={`Learn ${language.name}`}
              onClick={() => {
                setChosen(language);
              }}
            >
              <span className="text-lg font-semibold">{language.name}</span>
              <span className="text-sm font-normal text-muted-foreground">
                {language.nativeName}
              </span>
            </Button>
          </li>
        ))}
      </ul>
      {chosen !== null && (
        <LevelDialog
          language={chosen}
          pending={enroll.isPending}
          error={error}
          onConfirm={(level) => {
            void confirm(chosen, level);
          }}
          onClose={close}
        />
      )}
    </>
  );
}
