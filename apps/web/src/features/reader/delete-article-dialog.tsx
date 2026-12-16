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

/** Confirms before deleting. Focus starts on Cancel; a failure keeps the dialog open. */
export function DeleteArticleDialog({
  open,
  onOpenChange,
  language,
  articleId,
  title,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  language: string;
  articleId: string;
  title: string;
}) {
  const { remove, pending } = useDeleteArticle(language);
  const navigate = useNavigate();
  const [failure, setFailure] = useState<string | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);

  const confirm = async (): Promise<void> => {
    setFailure(null);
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
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        if (!next) setFailure(null);
        onOpenChange(next);
      }}
    >
      <DialogContent
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          cancel.current?.focus();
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
              onOpenChange(false);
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
