import type { CefrLevel, LanguageSummary } from "@parlot/contracts";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { levelOptions } from "./levels";

/** Asks which level the learner starts at, then reports the choice. */
export function LevelDialog({
  language,
  pending,
  error,
  onConfirm,
  onClose,
}: {
  language: LanguageSummary;
  pending: boolean;
  error: string | null;
  onConfirm: (level: CefrLevel) => void;
  onClose: () => void;
}) {
  const [level, setLevel] = useState<CefrLevel | null>(null);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Where are you starting with {language.name}?
          </DialogTitle>
          <DialogDescription>
            Pick the description that fits best. You can always begin with an
            easier level.
          </DialogDescription>
        </DialogHeader>
        <fieldset className="space-y-2" disabled={pending}>
          <legend className="sr-only">Your {language.name} level</legend>
          {levelOptions.map((option) => (
            <label
              key={option.level}
              className={cn(
                "flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border p-3 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50",
                level === option.level && "border-primary bg-accent",
              )}
            >
              <input
                type="radio"
                name="level"
                value={option.level}
                checked={level === option.level}
                onChange={() => {
                  setLevel(option.level);
                }}
                className="mt-1"
              />
              <span>
                <span className="block font-medium">{option.title}</span>
                <span className="block text-sm text-muted-foreground">
                  {option.description}
                </span>
              </span>
            </label>
          ))}
        </fieldset>
        {error !== null && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={level === null || pending}
            onClick={() => {
              if (level !== null) onConfirm(level);
            }}
          >
            {pending ? "Starting…" : "Start learning"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
