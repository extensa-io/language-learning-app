import { useRef, useState } from "react";
import { useNavigate } from "react-router";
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
import { loadFailureMessage } from "@/features/learn/api-failure";
import { useDeleteArticle } from "@/features/library/use-articles";
import { currentSessionGeneration } from "@/lib/unauthenticated";

/** Confirms before deleting. Focus starts on Cancel; a failure keeps the dialog open. */
export function DeleteArticleDialog({
  open,
  onOpenChange,
  language,
  articleId,
  title,
  returnFocusTo,
  openedIn,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  language: string;
  articleId: string;
  title: string;
  /** The control that opened the dialog, which gets focus back on close. */
  returnFocusTo: React.RefObject<HTMLElement | null>;
  /** The sign-in generation when the article opened; a delete from another one is not sent. */
  openedIn: number;
}) {
  const { remove, pending } = useDeleteArticle(language);
  const navigate = useNavigate();
  const [failure, setFailure] = useState<string | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);

  const close = (next: boolean): void => {
    if (pending) return;
    if (!next) setFailure(null);
    onOpenChange(next);
  };

  const confirm = async (): Promise<void> => {
    setFailure(null);
    if (openedIn !== currentSessionGeneration()) {
      setFailure(
        "Your session changed, so nothing was deleted. Reload the page and try again.",
      );
      return;
    }
    const result = await remove(articleId);
    if (!result.ok) {
      setFailure(loadFailureMessage(result.error));
      return;
    }
    toast.success("Article deleted.");
    onOpenChange(false);
    void navigate(`/learn/${language}/library`);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          cancel.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocusTo.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>Delete this article?</DialogTitle>
          <DialogDescription>
            “{title}” will be removed from your library, and this can't be
            undone. Words you've already added to your reviews stay there.
          </DialogDescription>
        </DialogHeader>
        {failure !== null && (
          <p role="alert" className="text-sm text-destructive">
            {failure}
          </p>
        )}
        <DialogFooter>
          <Button
            ref={cancel}
            variant="outline"
            disabled={pending}
            onClick={() => {
              close(false);
            }}
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() => void confirm()}
          >
            {pending ? "Deleting…" : "Delete"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
