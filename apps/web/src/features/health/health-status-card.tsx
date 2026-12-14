import {
  CircleAlert,
  CircleCheck,
  CircleX,
  LoaderCircle,
  TriangleAlert,
} from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { toHealthState, type HealthState } from "./health-state";
import { useHealth } from "./use-health";

type Presentation = {
  readonly badge: ReactNode;
  readonly summary: string;
  readonly detail: string;
  readonly retry: boolean;
};

function present(state: HealthState): Presentation {
  switch (state.kind) {
    case "loading":
      return {
        badge: (
          <Badge variant="neutral">
            <LoaderCircle className="animate-spin" aria-hidden />
            Checking
          </Badge>
        ),
        summary: "Checking the API…",
        detail: "This only takes a moment.",
        retry: false,
      };
    case "ok":
      return {
        badge: (
          <Badge variant="success">
            <CircleCheck aria-hidden />
            Online
          </Badge>
        ),
        summary: "API and database are online.",
        detail: `Version ${state.version}`,
        retry: false,
      };
    case "db-down":
      return {
        badge: (
          <Badge variant="warning">
            <TriangleAlert aria-hidden />
            Degraded
          </Badge>
        ),
        summary: "The API is up, but the database is unreachable.",
        detail: `Version ${state.version}`,
        retry: true,
      };
    case "unreachable":
      return {
        badge: (
          <Badge variant="destructive">
            <CircleX aria-hidden />
            Offline
          </Badge>
        ),
        summary: "The API could not be reached.",
        detail: "Check that the API is running, then try again.",
        retry: true,
      };
    case "invalid-response":
      return {
        badge: (
          <Badge variant="destructive">
            <CircleAlert aria-hidden />
            Unexpected
          </Badge>
        ),
        summary: "The API sent a response the app could not read.",
        detail: "The app and API versions may be out of sync.",
        retry: true,
      };
  }
}

export function HealthStatusCard() {
  const query = useHealth();
  const state = toHealthState(query.data);
  const { badge, summary, detail, retry } = present(state);
  return (
    <Card
      role="region"
      aria-labelledby="health-status-title"
      aria-busy={query.isFetching}
      data-state={state.kind}
      className="max-w-md"
    >
      <CardHeader className="grid-cols-[1fr_auto] items-center">
        <CardTitle id="health-status-title" role="heading" aria-level={2}>
          API status
        </CardTitle>
        {badge}
      </CardHeader>
      <CardContent className="space-y-3">
        <div role="status" aria-live="polite" className="space-y-1">
          <p className="font-medium">{summary}</p>
          <CardDescription>{detail}</CardDescription>
        </div>
        {retry && (
          <Button
            variant="outline"
            size="sm"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            Try again
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
