import {
  adminUserRoute,
  adminUsersPath,
  userSummarySchema,
} from "@parlot/contracts";
import { apiErrorInternal } from "@parlot/contracts/fixtures";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { listMockUsers, updateMockUser } from "@/mocks/admin-store";
import { server } from "@/mocks/server";
import { adminKeys } from "./admin-keys";
import { installMatchMedia, viewports } from "@/test/match-media";
import { renderApp } from "@/test/render-app";

// The retry cooldown after a rate limit is covered in error-states.test.tsx; here it would only slow each retry.
vi.mock("@/features/learn/error-copy", async (original) => ({
  ...(await original<typeof import("@/features/learn/error-copy")>()),
  rateLimitCooldownMs: 0,
}));

afterEach(() => {
  toast.dismiss();
});

const password = "correct-horse-staple-99";

async function openUsers(width: number = viewports.desktop) {
  installMatchMedia({ width });
  const view = renderApp("/admin/users", { user: "admin" });
  await screen.findByRole("heading", { name: "Users" });
  return view;
}

/** Records the JSON body of each matching request, then lets the real mock answer. */
function spyOnPatch(): unknown[] {
  const bodies: unknown[] = [];
  server.use(
    http.patch(adminUserRoute, async ({ request }) => {
      bodies.push(await request.clone().json());
      return undefined;
    }),
  );
  return bodies;
}

function deferred() {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { gate, release };
}

describe("admin users page access", () => {
  it("shows learners the not-available page", async () => {
    renderApp("/admin/users", { user: "learner" });
    expect(
      await screen.findByRole("heading", { name: "Page not found" }),
    ).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Users" })).toBeNull();
  });

  it("redirects /admin to the users page for admins", async () => {
    installMatchMedia({ width: viewports.desktop });
    const { router } = renderApp("/admin", { user: "admin" });
    await screen.findByRole("heading", { name: "Users" });
    expect(router.state.location.pathname).toBe("/admin/users");
  });

  it("shows the Admin item in the navigation for admins only", async () => {
    installMatchMedia({ width: viewports.desktop });
    renderApp("/", { user: "admin" });
    expect(await screen.findByRole("link", { name: "Admin" })).toHaveAttribute(
      "href",
      "/admin/users",
    );
  });

  it("shows the not-available page when the server answers forbidden", async () => {
    server.use(
      http.get(adminUsersPath, () =>
        HttpResponse.json(
          { code: "forbidden", message: "You do not have access to this." },
          { status: 403 },
        ),
      ),
    );
    installMatchMedia({ width: viewports.desktop });
    renderApp("/admin/users", { user: "admin" });
    expect(
      await screen.findByRole("heading", { name: "Page not found" }),
    ).toBeVisible();
  });
});

describe("users list", () => {
  it("shows every account with its role, status and shared-key switch", async () => {
    await openUsers();
    const table = await screen.findByRole("table");
    for (const header of ["Email", "Name", "Role", "Status", "Shared key"])
      expect(
        within(table).getByRole("columnheader", { name: header }),
      ).toBeVisible();
    const rows = within(table).getAllByRole("row").slice(1);
    // Sorted by email: admin, bruno, cleo, lea.
    expect(
      rows.map((row) => within(row).getAllByRole("cell")[0]?.textContent),
    ).toEqual([
      "admin@parlot.test",
      "bruno@parlot.test",
      "cleo@parlot.test",
      "lea@parlot.test",
    ]);
    const lea = within(rows[3] as HTMLElement);
    expect(lea.getByText("Léa Learner")).toBeVisible();
    expect(lea.getByText("Learner")).toBeVisible();
    expect(lea.getByText("Active")).toBeVisible();
    expect(
      lea.getByRole("switch", { name: "Shared key for lea@parlot.test" }),
    ).toBeChecked();
    const cleo = within(rows[2] as HTMLElement);
    expect(cleo.getByText("Disabled")).toBeVisible();
    expect(
      cleo.getByRole("switch", { name: "Shared key for cleo@parlot.test" }),
    ).not.toBeChecked();
  });

  it("shows cards with the same fields on a narrow screen", async () => {
    await openUsers(viewports.phone);
    await screen.findByText("lea@parlot.test");
    const cards = screen
      .getAllByRole("listitem")
      .filter((item) => within(item).queryByText(/@parlot\.test$/));
    expect(cards).toHaveLength(4);
    expect(screen.queryByRole("table")).toBeNull();
    const lea = within(
      cards.find((card) =>
        within(card).queryByText("lea@parlot.test"),
      ) as HTMLElement,
    );
    expect(lea.getByText("Léa Learner")).toBeVisible();
    expect(lea.getByText("Role")).toBeVisible();
    expect(lea.getByText("Active")).toBeVisible();
    expect(
      lea.getByRole("switch", { name: "Shared key for lea@parlot.test" }),
    ).toBeChecked();
    expect(
      lea.getByRole("button", { name: "Disable lea@parlot.test" }),
    ).toBeVisible();
  });

  it("shows loading rows, then an error with a working retry", async () => {
    server.use(
      http.get(adminUsersPath, () => new HttpResponse(null, { status: 500 })),
    );
    installMatchMedia({ width: viewports.desktop });
    renderApp("/admin/users", { user: "admin" });
    expect(
      await screen.findByRole("status", { name: "Loading users" }),
    ).toBeVisible();
    expect(await screen.findByText("We couldn't load the users")).toBeVisible();
    server.resetHandlers();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("cell", { name: "lea@parlot.test" }),
    ).toBeVisible();
  });
});

describe("create user", () => {
  it("validates with the contract schema before sending anything", async () => {
    const posted = vi.fn();
    server.use(
      http.post(adminUsersPath, () => {
        posted();
        return undefined;
      }),
    );
    await openUsers();
    await userEvent.click(
      await screen.findByRole("button", { name: "Create user" }),
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(
      within(dialog).getByLabelText("Email"),
      "not-an-email",
    );
    await userEvent.type(within(dialog).getByLabelText("Password"), "short");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Create user" }),
    );
    expect(await within(dialog).findByText(/invalid email/i)).toBeVisible();
    expect(within(dialog).getByLabelText("Email")).toHaveAccessibleDescription(
      /invalid email/i,
    );
    expect(within(dialog).getByLabelText("Display name")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(within(dialog).getByLabelText("Password")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(posted).not.toHaveBeenCalled();
  });

  it("creates a user, closes, refreshes the list, and keeps the password nowhere", async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post(adminUsersPath, async ({ request }) => {
        bodies.push(await request.clone().json());
        return undefined;
      }),
    );
    const { queryClient, container } = await openUsers();
    await userEvent.click(
      await screen.findByRole("button", { name: "Create user" }),
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(
      within(dialog).getByLabelText("Email"),
      "  New.Person@Parlot.test ",
    );
    await userEvent.type(
      within(dialog).getByLabelText("Display name"),
      "New Person",
    );
    await userEvent.selectOptions(
      within(dialog).getByLabelText("Role"),
      "admin",
    );
    await userEvent.type(within(dialog).getByLabelText("Password"), password);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Create user" }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(bodies).toEqual([
      {
        email: "new.person@parlot.test",
        displayName: "New Person",
        role: "admin",
        password,
      },
    ]);
    expect(
      await screen.findByRole("cell", { name: "new.person@parlot.test" }),
    ).toBeVisible();

    expect(document.body.innerHTML).not.toContain(password);
    expect(container.innerHTML).not.toContain(password);
    expect(JSON.stringify(Object.entries(window.localStorage))).not.toContain(
      password,
    );
    expect(
      JSON.stringify(
        queryClient
          .getQueryCache()
          .getAll()
          .map((q) => [q.queryKey, q.state.data]),
      ),
    ).not.toContain(password);
    expect(
      JSON.stringify(
        queryClient
          .getMutationCache()
          .getAll()
          .map((m) => m.state),
      ),
    ).not.toContain(password);
    // Reopening starts from an empty form.
    await userEvent.click(screen.getByRole("button", { name: "Create user" }));
    expect(
      within(await screen.findByRole("dialog")).getByLabelText("Password"),
    ).toHaveValue("");
  });

  it("shows a duplicate email beside the email field", async () => {
    await openUsers();
    await userEvent.click(
      await screen.findByRole("button", { name: "Create user" }),
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(
      within(dialog).getByLabelText("Email"),
      "lea@parlot.test",
    );
    await userEvent.type(
      within(dialog).getByLabelText("Display name"),
      "Another Lea",
    );
    await userEvent.type(within(dialog).getByLabelText("Password"), password);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Create user" }),
    );
    expect(
      await within(dialog).findByText("A user with this email already exists."),
    ).toBeVisible();
    expect(within(dialog).getByLabelText("Email")).toHaveAccessibleDescription(
      "A user with this email already exists.",
    );
    expect(screen.getByRole("dialog")).toBeVisible();
  });

  it("is operable from the keyboard", async () => {
    await openUsers();
    const trigger = await screen.findByRole("button", { name: "Create user" });
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Email")).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });
});

describe("enable, disable and role", () => {
  it("asks before disabling, sends nothing on cancel, and disables on confirm", async () => {
    const bodies = spyOnPatch();
    await openUsers();
    await userEvent.click(
      await screen.findByRole("button", { name: "Disable lea@parlot.test" }),
    );
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/signed out immediately/)).toBeVisible();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(bodies).toEqual([]);

    await userEvent.click(
      screen.getByRole("button", { name: "Disable lea@parlot.test" }),
    );
    await userEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Disable account",
      }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(bodies).toEqual([{ status: "disabled" }]);
    expect(
      await screen.findByRole("button", { name: "Enable lea@parlot.test" }),
    ).toBeVisible();
  });

  it("enables a disabled account after confirmation", async () => {
    const bodies = spyOnPatch();
    await openUsers();
    await userEvent.click(
      await screen.findByRole("button", { name: "Enable cleo@parlot.test" }),
    );
    await userEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Enable account",
      }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Disable cleo@parlot.test" }),
      ).toBeVisible();
    });
    expect(bodies).toEqual([{ status: "active" }]);
  });

  it("asks before changing a role and sends the new role", async () => {
    const bodies = spyOnPatch();
    await openUsers();
    await userEvent.click(
      await screen.findByRole("button", {
        name: "Make admin for lea@parlot.test",
      }),
    );
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText(/signed out of every session/),
    ).toBeVisible();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Make admin" }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole("button", {
          name: "Make learner for lea@parlot.test",
        }),
      ).toBeVisible();
    });
    expect(bodies).toEqual([{ role: "admin" }]);
  });

  it("keeps the dialog open and shows the message when the change fails", async () => {
    server.use(
      http.patch(adminUserRoute, () =>
        HttpResponse.json(apiErrorInternal, { status: 500 }),
      ),
    );
    await openUsers();
    await userEvent.click(
      await screen.findByRole("button", { name: "Disable lea@parlot.test" }),
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Disable account" }),
    );
    expect(await within(dialog).findByRole("alert")).toBeVisible();
    expect(screen.getByRole("dialog")).toBeVisible();
    // Nothing changed behind the dialog.
    expect(
      screen.getByRole("button", {
        name: "Disable lea@parlot.test",
        hidden: true,
      }),
    ).toBeInTheDocument();
  });

  it("stops admins disabling or demoting themselves, and explains why", async () => {
    await openUsers();
    const disable = await screen.findByRole("button", {
      name: "Disable admin@parlot.test",
    });
    const demote = screen.getByRole("button", {
      name: "Make learner for admin@parlot.test",
    });
    expect(disable).toBeDisabled();
    expect(demote).toBeDisabled();
    expect(disable).toHaveAccessibleDescription(
      /can't do this to your own account/,
    );
    expect(demote).toHaveAccessibleDescription(
      /can't do this to your own account/,
    );
    // Other accounts are not affected.
    expect(
      screen.getByRole("button", { name: "Disable lea@parlot.test" }),
    ).toBeEnabled();
  });
});

describe("shared key switch", () => {
  it("sends the change at once and keeps it", async () => {
    const bodies = spyOnPatch();
    await openUsers();
    const toggle = await screen.findByRole("switch", {
      name: "Shared key for bruno@parlot.test",
    });
    expect(toggle).not.toBeChecked();
    await userEvent.click(toggle);
    await waitFor(() => {
      expect(bodies).toEqual([{ sharedKeyEnabled: true }]);
    });
    await waitFor(() => {
      expect(
        screen.getByRole("switch", {
          name: "Shared key for bruno@parlot.test",
        }),
      ).toBeChecked();
    });
  });

  it("shows the new state while saving and rolls back when the save fails", async () => {
    const patch = deferred();
    server.use(
      http.patch(adminUserRoute, async () => {
        await patch.gate;
        return HttpResponse.json(apiErrorInternal, { status: 500 });
      }),
    );
    await openUsers();
    const toggle = await screen.findByRole("switch", {
      name: "Shared key for bruno@parlot.test",
    });
    await userEvent.click(toggle);
    await waitFor(() => {
      expect(toggle).toBeChecked();
    });
    expect(toggle).toBeDisabled();
    patch.release();
    await waitFor(() => {
      expect(
        screen.getByRole("switch", {
          name: "Shared key for bruno@parlot.test",
        }),
      ).not.toBeChecked();
    });
    expect(
      (
        await screen.findAllByText(
          "We couldn't save that change. Please try again.",
        )
      )[0],
    ).toBeVisible();
    expect(
      screen.getByRole("switch", { name: "Shared key for bruno@parlot.test" }),
    ).toBeEnabled();
  });

  it("validates what the server returns against the shared schema", () => {
    expect(
      userSummarySchema.safeParse({ id: "x", email: "a", role: "owner" })
        .success,
    ).toBe(false);
  });
});

describe("review follow-ups", () => {
  it("a create finishing after the dialog was reopened does not close the new form", async () => {
    const post = deferred();
    server.use(
      http.post(adminUsersPath, async () => {
        await post.gate;
        return undefined;
      }),
    );
    await openUsers();
    await userEvent.click(
      await screen.findByRole("button", { name: "Create user" }),
    );
    let dialog = await screen.findByRole("dialog");
    await userEvent.type(
      within(dialog).getByLabelText("Email"),
      "first@parlot.test",
    );
    await userEvent.type(
      within(dialog).getByLabelText("Display name"),
      "First",
    );
    await userEvent.type(within(dialog).getByLabelText("Password"), password);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Create user" }),
    );
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    await userEvent.click(
      await screen.findByRole("button", { name: "Create user" }),
    );
    dialog = await screen.findByRole("dialog");
    await userEvent.type(
      within(dialog).getByLabelText("Email"),
      "second@parlot.test",
    );
    post.release();
    await screen.findByRole("cell", {
      name: "first@parlot.test",
      hidden: true,
    });
    expect(screen.getByRole("dialog")).toBeVisible();
    expect(
      within(screen.getByRole("dialog")).getByLabelText("Email"),
    ).toHaveValue("second@parlot.test");
  });

  it("refreshes the signed-in user after a successful shared-key change", async () => {
    let meRequests = 0;
    server.use(
      http.get("*/api/me", () => {
        meRequests += 1;
        return undefined;
      }),
    );
    await openUsers();
    const before = meRequests;
    await userEvent.click(
      await screen.findByRole("switch", {
        name: "Shared key for bruno@parlot.test",
      }),
    );
    await waitFor(() => {
      expect(meRequests).toBeGreaterThan(before);
    });
  });
});

describe("local review follow-ups", () => {
  it("closes an open confirmation when the account changed underneath it", async () => {
    const bodies = spyOnPatch();
    const { queryClient } = await openUsers();
    await userEvent.click(
      await screen.findByRole("button", { name: "Disable lea@parlot.test" }),
    );
    await screen.findByRole("dialog");
    const lea = listMockUsers().find((u) => u.email === "lea@parlot.test");
    if (!lea) throw new Error("seed user missing");
    updateMockUser(lea.id, { status: "disabled" });
    await queryClient.invalidateQueries({ queryKey: adminKeys.users });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(bodies).toEqual([]);
  });

  it("refreshes the list when a create is rejected, in case the account exists", async () => {
    let lists = 0;
    server.use(
      http.get(adminUsersPath, () => {
        lists += 1;
        return undefined;
      }),
    );
    await openUsers();
    const before = lists;
    await userEvent.click(
      await screen.findByRole("button", { name: "Create user" }),
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(
      within(dialog).getByLabelText("Email"),
      "lea@parlot.test",
    );
    await userEvent.type(within(dialog).getByLabelText("Display name"), "Léa");
    await userEvent.type(within(dialog).getByLabelText("Password"), password);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Create user" }),
    );
    await waitFor(() => {
      expect(lists).toBeGreaterThan(before);
    });
  });

  it("does not let an older response overwrite a later change to the same field", async () => {
    const first = deferred();
    let calls = 0;
    server.use(
      http.patch(adminUserRoute, async ({ request }) => {
        calls += 1;
        if (calls > 1) return undefined;
        await first.gate;
        const lea = listMockUsers().find((u) => u.email === "lea@parlot.test");
        await request.clone().json();
        return HttpResponse.json({ ...lea, status: "disabled" });
      }),
    );
    const { queryClient } = await openUsers();
    await userEvent.click(
      await screen.findByRole("button", { name: "Disable lea@parlot.test" }),
    );
    await userEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Disable account",
      }),
    );
    // Another admin disables her too; the first dialog is retired by the refresh.
    const lea = listMockUsers().find((u) => u.email === "lea@parlot.test");
    if (!lea) throw new Error("seed user missing");
    updateMockUser(lea.id, { status: "disabled" });
    await queryClient.invalidateQueries({ queryKey: adminKeys.users });
    // From here on the list cannot be refetched, so only the patches decide what shows.
    let refetches = 0;
    server.use(
      http.get(adminUsersPath, () => {
        refetches += 1;
        return HttpResponse.error();
      }),
    );
    const statusOf = (client: typeof queryClient) =>
      client
        .getQueryData<{ email: string; status: string }[]>(adminKeys.users)
        ?.find((u) => u.email === "lea@parlot.test")?.status;
    await userEvent.click(
      await screen.findByRole("button", { name: "Enable lea@parlot.test" }),
    );
    await userEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Enable account",
      }),
    );
    await waitFor(() => {
      expect(calls).toBe(2);
    });
    // Let the newer change finish completely before the older response arrives.
    await waitFor(() => {
      expect(statusOf(queryClient)).toBe("active");
    });
    await waitFor(() => {
      expect(refetches).toBe(1);
    });
    first.release();
    // The older request's own refetch is the second one; by then its response was handled.
    await waitFor(() => {
      expect(refetches).toBe(2);
    });
    expect(statusOf(queryClient)).toBe("active");
  });
});
