import {
  articleCreateSchema,
  articleTextMaxLength,
  articleTextMinLength,
  articleTitleMaxLength,
  type ArticleCreate,
} from "@parlot/contracts";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ApiClientError } from "@/lib/api";
import { currentSessionGeneration } from "@/lib/unauthenticated";
import { useAddArticle } from "./use-articles";

type FormValues = { title: string; text: string };

/** The contract's own rules for each field. */
const { text: textRule, title: titleRule } =
  articleCreateSchema.options[0].shape;

const count = (value: number): string => value.toLocaleString("en-US");

/** What the learner sees for a failed add. Never blames them, never shows server detail. */
function failureMessage(error: ApiClientError): string {
  switch (error.code) {
    case "provider_error":
      return "We couldn't analyze that text right now. Your text is still here, so you can try again.";
    case "rate_limited":
      return "That was a lot of requests. Wait a moment and try again.";
    case "network_error":
      return error.message;
    case "validation_error":
      return error.message;
    default:
      return "We couldn't add that text. Please try again.";
  }
}

/**
 * Paste text into the library. The contract's rules run before sending; the server's
 * typed errors show inside the dialog and the input stays as it was.
 */
export function AddTextDialog({
  open,
  onOpenChange,
  language,
  languageName,
  returnFocusTo,
  openedIn,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  language: string;
  languageName: string;
  /** The control that opened the dialog, which gets focus back on close. */
  returnFocusTo: React.RefObject<HTMLElement | null>;
  /** The sign-in generation when the dialog opened; a write from another one is not sent. */
  openedIn: number;
}) {
  const { add, pending } = useAddArticle(language);
  const [failure, setFailure] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    control,
    formState: { errors },
  } = useForm<FormValues>({ defaultValues: { title: "", text: "" } });
  const length = useWatch({ control, name: "text" }).trim().length;

  const close = (next: boolean): void => {
    if (!next && pending) return;
    onOpenChange(next);
    if (!next) {
      reset();
      setFailure(null);
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    const title = values.title.trim();
    const body: ArticleCreate = {
      kind: "text",
      text: values.text.trim(),
      ...(title === "" ? {} : { title }),
    };
    setFailure(null);
    if (openedIn !== currentSessionGeneration()) {
      setFailure(
        "Your session changed, so nothing was added. Reload the page and try again.",
      );
      return;
    }
    const result = await add(body);
    if (result.ok) {
      toast.success("Added to your library.");
      onOpenChange(false);
      reset();
      return;
    }
    if (result.error.code === "validation_error")
      setError(
        "text",
        { message: failureMessage(result.error) },
        { shouldFocus: true },
      );
    else setFailure(failureMessage(result.error));
  });

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocusTo.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>Add text</DialogTitle>
          <DialogDescription>
            Paste something you'd like to read. It goes into your {languageName}{" "}
            library.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => void onSubmit(event)}
          noValidate
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor="add-text-title">Title (optional)</Label>
            <Input
              id="add-text-title"
              autoComplete="off"
              readOnly={pending}
              aria-invalid={errors.title ? true : undefined}
              aria-describedby={
                errors.title ? "add-text-title-error" : undefined
              }
              {...register("title", {
                validate: (value) => {
                  const result = titleRule.safeParse(
                    value.trim() === "" ? undefined : value.trim(),
                  );
                  return (
                    result.success ||
                    `Keep the title to ${count(articleTitleMaxLength)} characters or fewer.`
                  );
                },
              })}
            />
            {errors.title && (
              <p
                id="add-text-title-error"
                role="alert"
                className="text-sm text-destructive"
              >
                {errors.title.message}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="add-text-body">Text</Label>
            <Textarea
              id="add-text-body"
              lang={language}
              rows={8}
              spellCheck={false}
              readOnly={pending}
              aria-invalid={errors.text ? true : undefined}
              aria-describedby="add-text-count add-text-error"
              {...register("text", {
                validate: (value) => {
                  const trimmed = value.trim();
                  if (trimmed === "") return "Paste some text to read.";
                  const result = textRule.safeParse(trimmed);
                  if (result.success) return true;
                  return trimmed.length > articleTextMaxLength
                    ? `That's a little long. Paste up to ${count(articleTextMaxLength)} characters.`
                    : `Paste a little more: at least ${count(articleTextMinLength)} characters, and you have ${count(trimmed.length)}.`;
                },
              })}
            />
            <p id="add-text-count" className="text-sm text-muted-foreground">
              {count(length)} of {count(articleTextMaxLength)} characters
            </p>
            <p
              id="add-text-error"
              role="alert"
              className="text-sm text-destructive empty:hidden"
            >
              {errors.text?.message}
            </p>
          </div>
          {failure !== null && (
            <p role="alert" className="text-sm text-destructive">
              {failure}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => {
                close(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Analyzing…" : "Add to library"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
