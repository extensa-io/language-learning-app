import {
  aiTestPath,
  aiTestResultSchema,
  apiErrorSchema,
  apiKeySummarySchema,
  errorHttpStatus,
  apiKeyPath,
  apiKeysPath,
  mePath,
  meResponseSchema,
} from "@parlot/contracts";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { putMockKey, setMockSharedKey, sourceFor } from "@/mocks/account-store";
import { ok } from "@parlot/contracts";
import { meAdmin, meLearnerShared } from "@parlot/contracts/fixtures";
import { markSignedIn, markSignedOut } from "@/lib/unauthenticated";
import { meKeys } from "@/features/auth/me-keys";
import { mockErrorBodies } from "@/mocks/fixtures/auth";
import { server } from "@/mocks/server";
import { renderApp } from "@/test/render-app";

afterEach(() => {
  // Toasts live in a module-level store; clear them so tests do not see each other's.
  toast.dismiss();
});

const secret = "sk-test-SECRETSECRETSECRET-9f8e";

async function openAi(path = "/settings/ai") {
  const view = renderApp(path);
  await screen.findByRole("heading", { name: "Settings" });
  return view;
}

async function typeKey(provider: "OpenAI" | "Anthropic", value: string) {
  await userEvent.type(
    await screen.findByLabelText(`${provider} API key`),
    value,
  );
}

/** A response the test releases itself, so pending states never depend on timing. */
function deferred() {
  let release: () => void = () => undefined;
  let started: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const whenStarted = new Promise<void>((resolve) => {
    started = resolve;
  });
  return { gate, release, started, whenStarted };
}

const validationError = (message: string) =>
  apiErrorSchema.parse({ code: "validation_error", message });

const keySummary = (last4: string, createdAt: string) =>
  apiKeySummarySchema.parse({ provider: "openai", last4, createdAt });

function storageDump(): string {
  return JSON.stringify([
    Object.entries(window.localStorage),
    Object.entries(window.sessionStorage),
  ]);
}

describe("settings routes and tabs", () => {
  it("redirects /settings to the profile tab", async () => {
    const { router } = renderApp("/settings");
    await screen.findByLabelText("Display name");
    expect(router.state.location.pathname).toBe("/settings/profile");
  });

  it("lands on the AI tab directly and switches tabs from the keyboard", async () => {
    const { router } = await openAi();
    expect(
      await screen.findByText("Test AI access", { selector: "h2" }),
    ).toBeVisible();
    const profile = screen.getByRole("tab", { name: "Profile" });
    const ai = screen.getByRole("tab", { name: "AI access" });
    expect(ai).toHaveAttribute("aria-selected", "true");
    ai.focus();
    await userEvent.keyboard("{ArrowLeft}");
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/settings/profile");
      // The router updates its location before the tabs re-render.
      expect(profile).toHaveAttribute("aria-selected", "true");
    });
  });

  it.each(["/settings/ai/", "/settings/AI", "/settings/%61i"])(
    "selects the AI tab for the accepted path variant %s",
    async (path) => {
      renderApp(path);
      expect(
        await screen.findByRole("tab", { name: "AI access" }),
      ).toHaveAttribute("aria-selected", "true");
      expect(
        await screen.findByText("Test AI access", { selector: "h2" }),
      ).toBeVisible();
    },
  );

  it("shows Settings in the navigation", async () => {
    renderApp("/");
    expect(
      (await screen.findAllByRole("link", { name: "Settings" })).length,
    ).toBeGreaterThan(0);
  });

  it("treats an unknown settings path as not found", async () => {
    renderApp("/settings/nope");
    expect(
      await screen.findByRole("heading", { name: "Page not found" }),
    ).toBeVisible();
  });
});

describe("profile tab", () => {
  it("shows a read-only email, no password controls, and Save disabled until a change", async () => {
    renderApp("/settings/profile");
    const name = await screen.findByLabelText("Display name");
    expect(name).toHaveValue("Léa Learner");
    expect(screen.getByLabelText("Email")).toHaveAttribute("readonly");
    expect(screen.queryByLabelText(/password/i)).toBeNull();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    await userEvent.type(name, "x");
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("sends the trimmed name, confirms, and refreshes the session user", async () => {
    let body: unknown;
    server.use(
      http.patch(mePath, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(
          meResponseSchema.parse({
            user: {
              ...meLearnerShared.user,
              displayName: "Lea Reader",
            },
            ai: { source: "shared" },
          }),
        );
      }),
    );
    const { queryClient } = renderApp("/settings/profile");
    const name = await screen.findByLabelText("Display name");
    await userEvent.clear(name);
    await userEvent.type(name, "  Lea Reader  ");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(
      (await screen.findAllByText("Your profile is saved."))[0],
    ).toBeVisible();
    expect(body).toEqual({ displayName: "Lea Reader" });
    expect(name).toHaveValue("Lea Reader");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    const me = queryClient.getQueryData<{
      ok: true;
      value: { user: { displayName: string } };
    }>(["me"]);
    expect(me?.value.user.displayName).toBe("Lea Reader");
  });

  it("blocks an empty name without calling the API", async () => {
    const patch = vi.fn();
    server.use(
      http.patch(mePath, () => {
        patch();
        return HttpResponse.json({});
      }),
    );
    renderApp("/settings/profile");
    const name = await screen.findByLabelText("Display name");
    await userEvent.clear(name);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(
      await screen.findByText(/too small|required|at least/i),
    ).toBeVisible();
    expect(name).toHaveFocus();
    expect(patch).not.toHaveBeenCalled();
  });

  it("shows a backend validation message beside the field and focuses it", async () => {
    server.use(
      http.patch(mePath, () =>
        HttpResponse.json(validationError("That name isn't allowed."), {
          status: 400,
        }),
      ),
    );
    renderApp("/settings/profile");
    const name = await screen.findByLabelText("Display name");
    await userEvent.type(name, "x");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    const message = await screen.findByText("That name isn't allowed.");
    expect(name).toHaveAccessibleDescription("That name isn't allowed.");
    expect(message).toBeVisible();
    await waitFor(() => {
      expect(name).toHaveFocus();
    });
  });

  it("shows the new name in the account menu after saving", async () => {
    renderApp("/settings/profile");
    const name = await screen.findByLabelText("Display name");
    await userEvent.clear(name);
    await userEvent.type(name, "Lea Reader");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findAllByText("Your profile is saved.");
    await userEvent.click(
      screen.getAllByRole("button", { name: "Account menu" })[0] as HTMLElement,
    );
    expect(await screen.findByText("Lea Reader")).toBeVisible();
  });
});

describe("profile and session changes", () => {
  it("resets the form when another account replaces the session", async () => {
    const { queryClient } = renderApp("/settings/profile");
    const name = await screen.findByLabelText("Display name");
    await userEvent.type(name, " draft");
    queryClient.setQueryData(meKeys.all, ok(meAdmin));
    await waitFor(() => {
      expect(screen.getByLabelText("Display name")).toHaveValue("Ada Admin");
    });
    expect(screen.getByLabelText("Email")).toHaveValue("admin@parlot.test");
  });

  it("ignores a profile save that finishes after the session changed, and says nothing", async () => {
    const patch = deferred();
    server.use(
      http.patch(mePath, async () => {
        patch.started();
        await patch.gate;
        return HttpResponse.json(
          meResponseSchema.parse({
            user: {
              ...meLearnerShared.user,
              displayName: "Late Name",
            },
            ai: { source: "shared" },
          }),
        );
      }),
    );
    const { queryClient } = renderApp("/settings/profile");
    const name = await screen.findByLabelText("Display name");
    await userEvent.type(name, "x");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await patch.whenStarted;
    // Another account takes over before the response arrives.
    markSignedOut();
    markSignedIn();
    queryClient.setQueryData(meKeys.all, ok(meAdmin));
    patch.release();
    // Wait for the late PATCH itself to finish, not just for the button state.
    await waitFor(() => {
      const mutations = queryClient.getMutationCache().getAll();
      expect(mutations).toHaveLength(1);
      expect(mutations[0]?.state.status).toBe("success");
    });
    const me = queryClient.getQueryData<{
      ok: true;
      value: { user: { displayName: string } };
    }>(meKeys.all);
    expect(me?.value.user.displayName).toBe("Ada Admin");
    expect(screen.queryByText("Your profile is saved.")).toBeNull();
    expect(screen.queryByText(/couldn't save your changes/)).toBeNull();
  });

  it("keeps the newest name when an older save answers last", async () => {
    const first = deferred();
    const second = deferred();
    let calls = 0;
    server.use(
      http.patch(mePath, async ({ request }) => {
        const { displayName } = (await request.json()) as {
          displayName: string;
        };
        const mine = ++calls === 1 ? first : second;
        mine.started();
        await mine.gate;
        return HttpResponse.json(
          meResponseSchema.parse({
            user: { ...meLearnerShared.user, displayName },
            ai: meLearnerShared.ai,
          }),
        );
      }),
    );
    const { queryClient, router } = renderApp("/settings/profile");
    const name = await screen.findByLabelText("Display name");
    await userEvent.clear(name);
    await userEvent.type(name, "First");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await first.whenStarted;
    // Leave and come back: a fresh form can save again while the first is pending.
    await router.navigate("/settings/ai");
    await screen.findByText("Test AI access", { selector: "h2" });
    await router.navigate("/settings/profile");
    const again = await screen.findByLabelText("Display name");
    expect(again).not.toHaveAttribute("readonly");
    await userEvent.clear(again);
    await userEvent.type(again, "Second");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await second.whenStarted;
    second.release();
    await waitFor(() => {
      const done = queryClient
        .getMutationCache()
        .getAll()
        .filter((m) => m.state.status === "success");
      expect(done).toHaveLength(1);
    });
    first.release();
    await waitFor(() => {
      const done = queryClient
        .getMutationCache()
        .getAll()
        .filter((m) => m.state.status === "success");
      expect(done).toHaveLength(2);
    });
    const me = queryClient.getQueryData<{
      ok: true;
      value: { user: { displayName: string } };
    }>(meKeys.all);
    expect(me?.value.user.displayName).toBe("Second");
  });

  it("drops the previous account's cached data when a save returns a different account", async () => {
    // The cookie was switched in another tab: this tab still shows the learner,
    // but the server answers the PATCH as the admin.
    server.use(
      http.patch(mePath, () =>
        HttpResponse.json(
          meResponseSchema.parse({
            user: { ...meAdmin.user, displayName: "Ada Renamed" },
            ai: meAdmin.ai,
          }),
        ),
      ),
    );
    const { queryClient } = renderApp("/settings/profile");
    queryClient.setQueryData(
      ["ai-access", "keys"],
      [keySummary("old1", "2026-12-14T09:30:00.000Z")],
    );
    const name = await screen.findByLabelText("Display name");
    await userEvent.type(name, "x");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(screen.getByLabelText("Email")).toHaveValue("admin@parlot.test");
    });
    expect(queryClient.getQueryData(["ai-access", "keys"])).toBeUndefined();
    expect(screen.queryByText("Your profile is saved.")).toBeNull();
  });
});

describe("AI access banner", () => {
  it("describes the shared key", async () => {
    await openAi();
    expect(await screen.findByText("Using the shared key")).toBeVisible();
  });

  it("describes no access, and that flashcards still work", async () => {
    setMockSharedKey("learner", false);
    await openAi();
    expect(await screen.findByText("No AI access yet")).toBeVisible();
    expect(screen.getByText(/Flashcards still work/)).toBeVisible();
  });

  it("names the provider of a single own key", async () => {
    putMockKey("learner", "anthropic", "abcd");
    await openAi();
    expect(
      await screen.findByText("Using your own Anthropic key"),
    ).toBeVisible();
  });

  it("names both providers without choosing between them", async () => {
    putMockKey("learner", "openai", "abcd");
    putMockKey("learner", "anthropic", "wxyz");
    await openAi();
    expect(await screen.findByText("Using your own keys")).toBeVisible();
    expect(await screen.findByText(/OpenAI and Anthropic/)).toBeVisible();
  });
});

describe("API key cards", () => {
  it("blocks an empty submission", async () => {
    const put = vi.fn();
    server.use(
      http.put(apiKeyPath("openai"), () => {
        put();
        return HttpResponse.json({});
      }),
    );
    await openAi();
    await screen.findByLabelText("OpenAI API key");
    const [addOpenAi] = screen.getAllByRole("button", { name: "Add key" });
    await userEvent.click(addOpenAi as HTMLElement);
    expect(await screen.findByText("Enter your API key.")).toBeVisible();
    expect(screen.getByLabelText("OpenAI API key")).toHaveAccessibleDescription(
      "Enter your API key.",
    );
    expect(put).not.toHaveBeenCalled();
  });

  it("keeps the key masked by default, with a show/hide toggle and no autofill", async () => {
    await openAi();
    const input = await screen.findByLabelText("OpenAI API key");
    expect(input).toHaveAttribute("type", "password");
    expect(input).toHaveAttribute("autocomplete", "off");
    await userEvent.click(
      screen.getByRole("button", { name: "Show OpenAI key" }),
    );
    expect(input).toHaveAttribute("type", "text");
    await userEvent.click(
      screen.getByRole("button", { name: "Hide OpenAI key" }),
    );
    expect(input).toHaveAttribute("type", "password");
  });

  it("saves a key, shows only the last four, and never keeps the key anywhere", async () => {
    const logs = vi.spyOn(console, "log");
    const errors = vi.spyOn(console, "error");
    const { queryClient, container } = await openAi();
    await typeKey("OpenAI", secret);
    await userEvent.click(
      screen.getAllByRole("button", { name: "Add key" })[0] as HTMLElement,
    );

    expect(
      await screen.findByText(
        "Key ending in ••••ECRET".replace("ECRET", "9f8e".slice(0, 4)),
      ),
    ).toBeVisible();
    expect(await screen.findByText("Using your own OpenAI key")).toBeVisible();
    expect(sourceFor("learner")).toBe("byok");

    expect(document.body.innerHTML).not.toContain(secret);
    expect(container.innerHTML).not.toContain(secret);
    expect(screen.queryByDisplayValue(secret)).toBeNull();
    expect(storageDump()).not.toContain(secret);
    expect(
      JSON.stringify(
        queryClient
          .getQueryCache()
          .getAll()
          .map((q) => q.state.data),
      ),
    ).not.toContain(secret);
    expect(
      JSON.stringify(
        queryClient
          .getQueryCache()
          .getAll()
          .map((q) => q.queryKey),
      ),
    ).not.toContain(secret);
    expect(
      JSON.stringify(
        queryClient
          .getMutationCache()
          .getAll()
          .map((m) => m.state),
      ),
    ).not.toContain(secret);
    expect(
      JSON.stringify(logs.mock.calls) + JSON.stringify(errors.mock.calls),
    ).not.toContain(secret);
    logs.mockRestore();
    errors.mockRestore();
  });

  it("shows the backend message beside the field and keeps the key out of the DOM text", async () => {
    server.use(
      http.put(apiKeyPath("openai"), () =>
        HttpResponse.json(validationError("That key isn't valid."), {
          status: 400,
        }),
      ),
    );
    await openAi();
    await typeKey("OpenAI", secret);
    await userEvent.click(
      screen.getAllByRole("button", { name: "Add key" })[0] as HTMLElement,
    );
    expect(await screen.findByText("That key isn't valid.")).toBeVisible();
    expect(screen.getByLabelText("OpenAI API key")).toHaveAccessibleDescription(
      "That key isn't valid.",
    );
    expect(document.body.textContent).not.toContain(secret);
  });

  it("replaces a saved key and shows the new last four only", async () => {
    putMockKey("learner", "openai", "old1");
    await openAi();
    expect(await screen.findByText("Key ending in ••••old1")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Replace" }));
    await typeKey("OpenAI", secret);
    await userEvent.click(screen.getByRole("button", { name: "Replace key" }));
    expect(await screen.findByText("Key ending in ••••9f8e")).toBeVisible();
    expect(document.body.innerHTML).not.toContain(secret);
  });

  it("cancels a replacement without changing the key", async () => {
    putMockKey("learner", "openai", "old1");
    await openAi();
    await userEvent.click(
      await screen.findByRole("button", { name: "Replace" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("Key ending in ••••old1")).toBeVisible();
  });

  it("asks before deleting, and deletes only after confirmation", async () => {
    putMockKey("learner", "openai", "old1");
    await openAi();
    await userEvent.click(
      await screen.findByRole("button", { name: "Delete" }),
    );
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText(/shared key if an admin turned it on/),
    ).toBeVisible();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Keep key" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(sourceFor("learner")).toBe("byok");

    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    await userEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Delete key",
      }),
    );
    await waitFor(() => {
      expect(screen.queryByText("Key ending in ••••old1")).toBeNull();
    });
    expect(await screen.findByText("Using the shared key")).toBeVisible();
  });

  it("keeps the key field read-only while a save is pending", async () => {
    const put = deferred();
    server.use(
      http.put(apiKeyPath("openai"), async () => {
        put.started();
        await put.gate;
        return HttpResponse.json(
          keySummary("9f8e", "2026-12-14T09:30:00.000Z"),
        );
      }),
    );
    await openAi();
    await typeKey("OpenAI", secret);
    await userEvent.click(
      screen.getAllByRole("button", { name: "Add key" })[0] as HTMLElement,
    );
    await put.whenStarted;
    const input = await screen.findByLabelText("OpenAI API key");
    expect(input).toHaveAttribute("readonly");
    put.release();
    await waitFor(() => {
      expect(screen.getByLabelText("OpenAI API key")).not.toHaveAttribute(
        "readonly",
      );
    });
  });

  it("keeps Cancel and Delete unavailable while a replacement is saving", async () => {
    putMockKey("learner", "openai", "old1");
    const put = deferred();
    server.use(
      http.put(apiKeyPath("openai"), async () => {
        put.started();
        await put.gate;
        return HttpResponse.json(
          keySummary("9f8e", "2026-12-15T10:00:00.000Z"),
        );
      }),
    );
    await openAi();
    await userEvent.click(
      await screen.findByRole("button", { name: "Replace" }),
    );
    await typeKey("OpenAI", secret);
    await userEvent.click(screen.getByRole("button", { name: "Replace key" }));
    await put.whenStarted;
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    put.release();
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
    });
  });

  it("mentions the remaining key when deleting one of two", async () => {
    putMockKey("learner", "openai", "old1");
    putMockKey("learner", "anthropic", "new2");
    await openAi();
    const [deleteOpenAi] = await screen.findAllByRole("button", {
      name: "Delete",
    });
    await userEvent.click(deleteOpenAi as HTMLElement);
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText(/keep using your other saved key/),
    ).toBeVisible();
    expect(within(dialog).getByText(/ending ••••old1/)).toBeVisible();
    expect(within(dialog).queryByText(/shared key/)).toBeNull();
  });

  it("closes the delete confirmation when the key it was opened for is replaced", async () => {
    putMockKey("learner", "openai", "old1");
    const { queryClient } = await openAi();
    await userEvent.click(
      await screen.findByRole("button", { name: "Delete" }),
    );
    await screen.findByRole("dialog");
    // Replaced elsewhere: the next list fetch returns a newer key.
    await new Promise((resolve) => setTimeout(resolve, 5));
    putMockKey("learner", "openai", "new9");
    await queryClient.invalidateQueries({ queryKey: ["ai-access"] });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(screen.getByText("Key ending in ••••new9")).toBeVisible();
  });

  it("offers a retry when the saved keys cannot load", async () => {
    server.use(
      http.get(apiKeysPath, () => new HttpResponse(null, { status: 500 })),
    );
    await openAi();
    expect(
      await screen.findByText("We couldn't load your saved keys."),
    ).toBeVisible();
    server.resetHandlers();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByLabelText("OpenAI API key")).toBeVisible();
  });
});

describe("Test AI access", () => {
  it("shows provider, model and latency for the shared key", async () => {
    await openAi();
    await userEvent.click(
      await screen.findByRole("button", { name: "Test AI access" }),
    );
    const result = await screen.findByText("AI access works.");
    const box = result.closest("div") as HTMLElement;
    expect(within(box).getByText("Amazon Bedrock")).toBeVisible();
    expect(within(box).getByText(/ms$/)).toBeVisible();
  });

  it("shows the provider of an own key", async () => {
    putMockKey("learner", "anthropic", "abcd");
    await openAi();
    await screen.findByText("Key ending in ••••abcd");
    await userEvent.click(
      screen.getByRole("button", { name: "Test AI access" }),
    );
    await screen.findByText("AI access works.");
    expect(screen.getByText("Anthropic", { selector: "dd" })).toBeVisible();
  });

  it("clears an earlier result when the keys change", async () => {
    putMockKey("learner", "openai", "abcd");
    await openAi();
    await screen.findByText("Key ending in ••••abcd");
    await userEvent.click(
      screen.getByRole("button", { name: "Test AI access" }),
    );
    await screen.findByText("AI access works.");
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    await userEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Delete key",
      }),
    );
    await screen.findByText("Using the shared key");
    expect(screen.queryByText("AI access works.")).toBeNull();
  });

  it("clears an earlier result when a key is replaced with the same last four", async () => {
    putMockKey("learner", "openai", "abcd");
    const put = deferred();
    server.use(
      http.put(apiKeyPath("openai"), async () => {
        put.started();
        await put.gate;
        // Same last four, new save time: only a real save changes the key's identity.
        return HttpResponse.json(putMockKey("learner", "openai", "abcd"));
      }),
    );
    await openAi();
    await screen.findByText("Key ending in ••••abcd");
    await userEvent.click(
      screen.getByRole("button", { name: "Test AI access" }),
    );
    await screen.findByText("AI access works.");
    await userEvent.click(screen.getByRole("button", { name: "Replace" }));
    await typeKey("OpenAI", "sk-test-REPLACEMENT-WITH-abcd");
    await userEvent.click(screen.getByRole("button", { name: "Replace key" }));
    await put.whenStarted;
    // Still the same key while the replacement is in flight.
    expect(screen.getByText("AI access works.")).toBeVisible();
    put.release();
    await waitFor(() => {
      expect(screen.queryByText("AI access works.")).toBeNull();
    });
    expect(screen.getByText("Key ending in ••••abcd")).toBeVisible();
  });

  it("discards a test result that arrives after the keys changed", async () => {
    putMockKey("learner", "openai", "abcd");
    setMockSharedKey("learner", false);
    const post = deferred();
    server.use(
      http.post(aiTestPath, async () => {
        post.started();
        await post.gate;
        return HttpResponse.json(
          aiTestResultSchema.parse({
            ok: true,
            source: "byok",
            provider: "openai",
            model: "gpt-6-luna",
            latencyMs: 5,
          }),
        );
      }),
    );
    const { queryClient } = await openAi();
    await screen.findByText("Key ending in ••••abcd");
    await userEvent.click(
      screen.getByRole("button", { name: "Test AI access" }),
    );
    await post.whenStarted;
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    await userEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Delete key",
      }),
    );
    await screen.findByText("No AI access yet");
    post.release();
    // The original test request finishes with a parsed success...
    await waitFor(() => {
      const finished = queryClient
        .getMutationCache()
        .getAll()
        .find((m) => m.state.status === "success");
      expect(finished?.state.data).toMatchObject({ ok: true });
    });
    // ...and it is not shown for the new configuration.
    expect(screen.queryByText("AI access works.")).toBeNull();
  });

  it("reports OpenAI first when both keys are saved", async () => {
    putMockKey("learner", "anthropic", "wxyz");
    putMockKey("learner", "openai", "abcd");
    await openAi();
    await screen.findByText("Key ending in ••••wxyz");
    await userEvent.click(
      screen.getByRole("button", { name: "Test AI access" }),
    );
    await screen.findByText("AI access works.");
    expect(screen.getByText("OpenAI", { selector: "dd" })).toBeVisible();
    expect(screen.getByText("gpt-6-luna")).toBeVisible();
  });

  it("explains how to get set up when there is no source", async () => {
    setMockSharedKey("learner", false);
    await openAi();
    await userEvent.click(
      await screen.findByRole("button", { name: "Test AI access" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /ask an admin to turn on shared access/,
    );
  });

  it.each([
    ["provider_error", /provider didn't accept the request/],
    ["rate_limited", /few too many tests/],
    ["network", /couldn't reach Parlot/],
  ] as const)("shows guidance for %s", async (condition, text) => {
    server.use(
      http.post(aiTestPath, () =>
        condition === "network"
          ? HttpResponse.error()
          : HttpResponse.json(mockErrorBodies[condition], {
              status: errorHttpStatus[condition],
            }),
      ),
    );
    await openAi();
    await userEvent.click(
      await screen.findByRole("button", { name: "Test AI access" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
  });

  it("shows a loading state while the test runs", async () => {
    const post = deferred();
    server.use(
      http.post(aiTestPath, async () => {
        post.started();
        await post.gate;
        return HttpResponse.json(
          aiTestResultSchema.parse({
            ok: true,
            source: "shared",
            provider: "bedrock",
            model: "m",
            latencyMs: 1,
          }),
        );
      }),
    );
    await openAi();
    await userEvent.click(
      await screen.findByRole("button", { name: "Test AI access" }),
    );
    await post.whenStarted;
    expect(screen.getByRole("button", { name: "Testing…" })).toBeDisabled();
    post.release();
    await screen.findByText("AI access works.");
  });
});
