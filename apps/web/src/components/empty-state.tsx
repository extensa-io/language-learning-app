import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A calm "nothing here yet": an icon, what it means, and the one thing to do next. */
export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-3 rounded-xl border p-6", className)}>
      <Icon aria-hidden="true" className="size-6 text-muted-foreground" />
      <p className="text-lg font-medium">{title}</p>
      {children !== undefined && (
        <p className="text-muted-foreground">{children}</p>
      )}
      {action}
    </div>
  );
}
