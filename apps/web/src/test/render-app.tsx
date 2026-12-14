import { meAdmin, meLearnerShared } from "@parlot/contracts/fixtures";
import { ok } from "@parlot/contracts";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { render, type RenderResult } from "@testing-library/react";
import {
  createMemoryRouter,
  RouterProvider,
  type InitialEntry,
  type RouteObject,
} from "react-router";
import { meKeys } from "@/features/auth/me-keys";
import { createQueryClient } from "@/lib/query-client";
import { setMockSession } from "@/mocks/session-store";
import { markSignedIn } from "@/lib/unauthenticated";
import { appRoutes } from "@/routes/app-routes";
import { ThemeProvider } from "@/theme/theme-provider";

export type RenderAppOptions = {
  /**
   * Who is already signed in. Defaults to the learner, with their session
   * loaded. `null` renders a fresh app that asks the (mock) server.
   */
  readonly user?: "learner" | "admin" | null;
  readonly routes?: RouteObject[];
};

export type RenderAppResult = RenderResult & {
  queryClient: QueryClient;
  router: ReturnType<typeof createMemoryRouter>;
};

/** Renders the real route table and providers at a path. */
export function renderApp(
  path: InitialEntry = "/",
  { user = "learner", routes = appRoutes }: RenderAppOptions = {},
): RenderAppResult {
  const queryClient = createQueryClient();
  if (user !== null) {
    setMockSession(user);
    queryClient.setQueryData(
      meKeys.all,
      ok(user === "admin" ? meAdmin : meLearnerShared),
    );
    markSignedIn();
  }
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const result = render(
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </ThemeProvider>,
  );
  return Object.assign(result, { queryClient, router });
}
