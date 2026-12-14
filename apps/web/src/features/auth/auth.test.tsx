import { apiRequest } from "@/lib/api";
import {
  apiErrorRateLimited,
  apiErrorUnauthenticated,
  meAdmin,
  meLearnerShared,
} from "@parlot/contracts/fixtures";
import {
  loginPath,
  logoutPath,
  mePath,
  meResponseSchema,
  ok,
} from "@parlot/contracts";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { jsonResponse } from "@/mocks/json-response";
import { mockPassword } from "@/mocks/fixtures/auth";
import { server } from "@/mocks/server";
import { setMockSession } from "@/mocks/session-store";
import { appRoutes } from "@/routes/app-routes";
import { renderApp } from "@/test/render-app";
import { AdminGuard, AuthGuard } from "./guards";
import { meKeys } from "./me-keys";
import { markSignedIn, markSignedOut } from "@/lib/unauthenticated";
import { clearSession } from "./session";

const learnerEmail = "lea@parlot.test";

async function signInWith(email: string, password: string): Promise<void> {
  await userEvent.type(await screen.findByLabelText("Email"), email);
  await userEvent.type(screen.getByLabelText("Password"), password);
  await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
}

describe("auth guard", () => {
  it("sends a signed-out visitor to login and returns them afterwards", async () => {
    setMockSession(null);
    const { router } = renderApp("/somewhere/deep?x=1", { user: null });
    expect(
      await screen.findByRole("heading", { name: "Sign in" }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/login");

    await signInWith(learnerEmail, mockPassword);
    expect(
      await screen.findByRole("heading", { name: "Page not found" }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/somewhere/deep");
    expect(router.state.location.search).toBe("?x=1");
  });

  it("ignores an unsafe return path", async () => {
    setMockSession(null);
    const { router } = renderApp(
      {
        pathname: "/login",
        state: { from: "https://evil.example/phish" },
      },
      { user: null },
    );
    await signInWith(learnerEmail, mockPassword);
    expect(
      await screen.findByRole("heading", { level: 1, name: "Parlot" }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/");
  });

  it("sends signed-in visitors away from login", async () => {
    const { router } = renderApp("/login");
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
  });

  it.each([
    ["a network error", () => HttpResponse.error()],
    ["an invalid response", () => jsonResponse({ user: "nope" })],
    ["a server error", () => new HttpResponse(null, { status: 500 })],
  ])(
    "shows a retryable error for %s, never login or protected content",
    async (_name, respond) => {
      server.use(http.get(mePath, respond));
      const { router } = renderApp("/", { user: null });
      const retry = await screen.findByRole("button", { name: "Try again" });
      expect(router.state.location.pathname).toBe("/");
      expect(screen.queryByRole("heading", { name: "Parlot" })).toBeNull();

      server.resetHandlers();
      await userEvent.click(retry);
      expect(
        await screen.findByRole("heading", { level: 1, name: "Parlot" }),
      ).toBeInTheDocument();
    },
  );

  it("shows a retryable error when the API is rate limited", async () => {
    server.use(
      http.get(mePath, () =>
        HttpResponse.json(apiErrorRateLimited, { status: 429 }),
      ),
    );
    renderApp("/", { user: null });
    expect(
      await screen.findByRole("button", { name: "Try again" }),
    ).toBeInTheDocument();
  });
});

describe("login form", () => {
  it("validates with the contract schema and focuses the first error", async () => {
    setMockSession(null);
    renderApp("/login", { user: null });
    await userEvent.click(
      await screen.findByRole("button", { name: "Sign in" }),
    );
    const email = screen.getByLabelText("Email");
    expect(email).toHaveAccessibleDescription("Enter a valid email address.");
    expect(screen.getByLabelText("Password")).toHaveAccessibleDescription(
      "Enter your password.",
    );
    expect(email).toHaveFocus();
  });

  it("uses the right autocomplete values", async () => {
    setMockSession(null);
    renderApp("/login", { user: null });
    expect(await screen.findByLabelText("Password")).toHaveAttribute(
      "autocomplete",
      "current-password",
    );
  });

  it("shows one generic message for wrong credentials", async () => {
    setMockSession(null);
    renderApp("/login", { user: null });
    await signInWith(learnerEmail, "wrong-password");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That email and password don't match.",
    );
    await userEvent.clear(screen.getByLabelText("Email"));
    await userEvent.type(screen.getByLabelText("Email"), "nobody@parlot.test");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That email and password don't match.",
    );
  });

  it("shows a rate-limit message", async () => {
    setMockSession(null);
    server.use(
      http.post(loginPath, () =>
        HttpResponse.json(apiErrorRateLimited, { status: 429 }),
      ),
    );
    renderApp("/login", { user: null });
    await signInWith(learnerEmail, mockPassword);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Too many attempts",
    );
  });

  it("shows a network message and an unexpected-error message", async () => {
    setMockSession(null);
    server.use(http.post(loginPath, () => HttpResponse.error()));
    renderApp("/login", { user: null });
    await signInWith(learnerEmail, mockPassword);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "can't reach Parlot",
    );
    server.use(
      http.post(loginPath, () => new HttpResponse(null, { status: 500 })),
    );
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Something went wrong.",
      );
    });
  });

  it("disables submit while signing in", async () => {
    setMockSession(null);
    server.use(
      http.post(loginPath, async () => {
        await delay("infinite");
        return HttpResponse.error();
      }),
    );
    renderApp("/login", { user: null });
    await signInWith(learnerEmail, mockPassword);
    expect(
      await screen.findByRole("button", { name: "Signing in…" }),
    ).toBeDisabled();
  });

  it("toggles password visibility from the keyboard", async () => {
    setMockSession(null);
    renderApp("/login", { user: null });
    const password = await screen.findByLabelText("Password");
    expect(password).toHaveAttribute("type", "password");
    const toggle = screen.getByRole("button", { name: "Show password" });
    toggle.focus();
    await userEvent.keyboard("{Enter}");
    expect(password).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: "Hide password" })).toBeVisible();
    await userEvent.keyboard(" ");
    expect(password).toHaveAttribute("type", "password");
  });

  it("stores no credentials in browser storage or query keys", async () => {
    setMockSession(null);
    const { queryClient } = renderApp("/login", { user: null });
    await signInWith(learnerEmail, mockPassword);
    await screen.findByRole("heading", { level: 1, name: "Parlot" });
    const dump = JSON.stringify([
      Object.entries(window.localStorage),
      Object.entries(window.sessionStorage),
      queryClient
        .getQueryCache()
        .getAll()
        .map((q) => q.queryKey),
    ]);
    expect(dump).not.toContain(mockPassword);
    expect(dump).not.toContain("parlot_session");
  });
});

describe("mock sign-in shortcut", () => {
  it("renders only in mock mode and signs in as the admin", async () => {
    setMockSession(null);
    const { unmount } = renderApp("/login", { user: null });
    await screen.findByRole("heading", { name: "Sign in" });
    expect(
      screen.queryByRole("button", { name: "Sign in as admin" }),
    ).toBeNull();
    unmount();

    vi.stubEnv("VITE_USE_MOCKS", "true");
    try {
      renderApp("/login", { user: null });
      await userEvent.click(
        await screen.findByRole("button", { name: "Sign in as admin" }),
      );
      expect(
        await screen.findByRole("heading", { level: 1, name: "Parlot" }),
      ).toBeInTheDocument();
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("sign out", () => {
  it("clears cached data and lands on login", async () => {
    const { queryClient, router } = renderApp("/");
    queryClient.setQueryData(["private", "thing"], { secret: true });
    await userEvent.click(screen.getByRole("button", { name: "Account menu" }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Sign out" }),
    );
    expect(
      await screen.findByRole("heading", { name: "Sign in" }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/login");
    expect(queryClient.getQueryData(["private", "thing"])).toBeUndefined();
    expect(queryClient.getQueryData(meKeys.all)).not.toMatchObject({
      ok: true,
    });
  });

  it("is not repopulated by a late response from the previous session", async () => {
    let cleared = false;
    server.use(
      http.get(mePath, async () => {
        // Requests started before sign-out are the previous session's.
        if (cleared) return HttpResponse.json(meLearnerShared);
        await delay(50);
        return HttpResponse.json(meAdmin);
      }),
    );
    const { queryClient } = renderApp("/");
    await screen.findByRole("heading", { level: 1, name: "Parlot" });
    const late = queryClient
      .query({
        queryKey: meKeys.all,
        staleTime: 0,
        queryFn: ({ signal }) =>
          apiRequest(mePath, meResponseSchema, { signal }),
      })
      .catch(() => undefined);
    await clearSession(queryClient);
    cleared = true;
    await late;
    await delay(80);
    expect(queryClient.getQueryData(meKeys.all)).not.toMatchObject({
      value: { user: { role: "admin" } },
    });
  });
});

describe("mid-session sign-out", () => {
  it("redirects to login once with a gentle message", async () => {
    const { queryClient, router } = renderApp("/");
    const visited: string[] = [];
    router.subscribe((state) => {
      visited.push(state.location.pathname);
    });
    setMockSession(null);
    await queryClient.invalidateQueries({ queryKey: meKeys.all });
    expect(
      await screen.findByText("Please sign in again."),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/login");
    await delay(50);
    expect(visited.filter((path) => path === "/login")).toHaveLength(1);
  });
});

describe("admin guard", () => {
  const routes = [
    {
      path: "/",
      element: <AuthGuard />,
      children: [
        {
          path: "admin",
          element: <AdminGuard />,
          children: [{ index: true, element: <p>Admin area</p> }],
        },
      ],
    },
  ];

  it("shows learners the not-available page", async () => {
    const { router } = renderApp("/admin", { routes });
    expect(
      await screen.findByRole("heading", { name: "Page not found" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Admin area")).toBeNull();
    expect(router.state.location.pathname).toBe("/admin");
  });

  it("lets an admin in", async () => {
    renderApp("/admin", { user: "admin", routes });
    expect(await screen.findByText("Admin area")).toBeInTheDocument();
  });

  it("is wired into the app route table", async () => {
    renderApp("/admin/users", { user: "learner" });
    expect(
      await screen.findByRole("heading", { name: "Page not found" }),
    ).toBeInTheDocument();
    expect(appRoutes).not.toHaveLength(0);
  });
});

describe("account menu", () => {
  it("names the signed-in user", async () => {
    renderApp("/");
    await userEvent.click(screen.getByRole("button", { name: "Account menu" }));
    const menu = await screen.findByRole("menu");
    expect(within(menu).getByText("Léa Learner")).toBeInTheDocument();
  });
});

describe("session resilience", () => {
  it("keeps the signed-in user through a transient refetch failure", async () => {
    const { queryClient } = renderApp("/");
    server.use(http.get(mePath, () => HttpResponse.error()));
    await queryClient.invalidateQueries({ queryKey: meKeys.all });
    await userEvent.click(screen.getByRole("button", { name: "Account menu" }));
    expect(await screen.findByText("Léa Learner")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("redirects when an unrelated request reports an expired session", async () => {
    server.use(
      http.get("/api/other", () =>
        HttpResponse.json(apiErrorUnauthenticated, { status: 401 }),
      ),
    );
    const { router } = renderApp("/");
    setMockSession(null);
    await apiRequest("/api/other", meResponseSchema);
    expect(
      await screen.findByText("Please sign in again."),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/login");
  });

  it("keeps expiring after a same-session refresh", async () => {
    server.use(
      http.get("/api/other", async () => {
        await delay(30);
        return HttpResponse.json(apiErrorUnauthenticated, { status: 401 });
      }),
    );
    const { router, queryClient } = renderApp("/");
    const pending = apiRequest("/api/other", meResponseSchema);
    await queryClient.invalidateQueries({ queryKey: meKeys.all });
    setMockSession(null);
    await pending;
    expect(
      await screen.findByText("Please sign in again."),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/login");
  });

  it("clears the previous account's data when another account takes over", async () => {
    const { queryClient } = renderApp("/");
    queryClient.setQueryData(["private", "lea"], { secret: true });
    setMockSession("admin");
    await queryClient.invalidateQueries({ queryKey: meKeys.all });
    await waitFor(() => {
      expect(queryClient.getQueryData(meKeys.all)).toMatchObject({
        value: { user: { role: "admin" } },
      });
    });
    expect(queryClient.getQueryData(["private", "lea"])).toBeUndefined();
  });

  it("does not sign out a newer session when an older logout finishes late", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.post(logoutPath, async () => {
        await gate;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { router, queryClient } = renderApp("/");
    await userEvent.click(screen.getByRole("button", { name: "Account menu" }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Sign out" }),
    );
    await clearSession(queryClient);
    queryClient.setQueryData(meKeys.all, ok(meAdmin));
    markSignedIn();
    release();
    await delay(40);
    expect(router.state.location.pathname).toBe("/");
    expect(queryClient.getQueryData(meKeys.all)).toMatchObject({ ok: true });
  });

  it("does not sign a user back in when a login finishes after the session changed", async () => {
    setMockSession(null);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.post(loginPath, async () => {
        await gate;
        return HttpResponse.json(meLearnerShared);
      }),
    );
    const { router, queryClient } = renderApp("/login", { user: null });
    await signInWith(learnerEmail, mockPassword);
    // Someone else's session starts and ends while the login is in flight.
    markSignedIn();
    markSignedOut();
    release();
    await delay(40);
    expect(router.state.location.pathname).toBe("/login");
    expect(queryClient.getQueryData(meKeys.all)).not.toMatchObject({
      ok: true,
    });
  });

  it("ignores a late 401 for the previous account after an account switch", async () => {
    server.use(
      http.get("/api/other", async () => {
        await delay(60);
        return HttpResponse.json(apiErrorUnauthenticated, { status: 401 });
      }),
    );
    const { router, queryClient } = renderApp("/");
    const late = apiRequest("/api/other", meResponseSchema);
    setMockSession("admin");
    await queryClient.invalidateQueries({ queryKey: meKeys.all });
    await late;
    await delay(30);
    expect(router.state.location.pathname).toBe("/");
    expect(screen.queryByText("Please sign in again.")).toBeNull();
  });

  it("ignores a late 401 from a previous session", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get("/api/other", async () => {
        await gate;
        return HttpResponse.json(apiErrorUnauthenticated, { status: 401 });
      }),
    );
    const { router, queryClient } = renderApp("/");
    const stale = apiRequest("/api/other", meResponseSchema);
    await clearSession(queryClient);
    queryClient.setQueryData(meKeys.all, ok(meLearnerShared));
    markSignedIn();
    release();
    await stale;
    await delay(30);
    expect(router.state.location.pathname).toBe("/");
    expect(screen.queryByText("Please sign in again.")).toBeNull();
  });

  it("stays signed in and says so when logout cannot reach the server", async () => {
    server.use(http.post(logoutPath, () => HttpResponse.error()));
    const { router, queryClient } = renderApp("/");
    await userEvent.click(screen.getByRole("button", { name: "Account menu" }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Sign out" }),
    );
    await waitFor(() => {
      expect(queryClient.isFetching()).toBe(0);
    });
    await delay(30);
    expect(router.state.location.pathname).toBe("/");
    expect(queryClient.getQueryData(meKeys.all)).toMatchObject({ ok: true });
  });
});
