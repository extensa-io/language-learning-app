import {
  articleIdParque,
  enrollmentListSpanishB1,
} from "@parlot/contracts/fixtures";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, describe, expect, it } from "vitest";
import { putMockKey } from "@/mocks/account-store";
import { setMockEnrollments } from "@/mocks/learn-store";
import { setMockSession } from "@/mocks/session-store";
import { axeViolations } from "@/test/axe";
import { renderApp } from "@/test/render-app";

/** axe on every screen that exists, with its dialogs open where it has them. */

afterEach(() => {
  toast.dismiss();
});

function enroll(): void {
  setMockEnrollments("learner", [...enrollmentListSpanishB1.enrollments]);
}

async function expectNoViolations(): Promise<void> {
  expect(await axeViolations()).toStrictEqual([]);
}

describe("axe: enrollment", () => {
  it("has no violations on the language choice", async () => {
    renderApp("/");
    await screen.findByRole("button", { name: "Learn Spanish" });
    await expectNoViolations();
  });

  it("has no violations with the level dialog open", async () => {
    renderApp("/");
    await userEvent.click(
      await screen.findByRole("button", { name: "Learn Spanish" }),
    );
    await screen.findByRole("dialog");
    await expectNoViolations();
  });
});

describe("axe: review session", () => {
  it("has no violations on the card and after revealing the answer", async () => {
    enroll();
    renderApp("/learn/es-ES/review");
    await screen.findByText("casa");
    await expectNoViolations();
    await userEvent.click(screen.getByRole("button", { name: "Show answer" }));
    await screen.findByRole("button", { name: /Good/ });
    await expectNoViolations();
  });
});

describe("axe: progress", () => {
  it("has no violations", async () => {
    enroll();
    renderApp("/learn/es-ES/progress");
    await screen.findByRole("heading", { name: "Your progress" });
    await expectNoViolations();
  });
});

describe("axe: library", () => {
  it("has no violations on the list", async () => {
    enroll();
    renderApp("/learn/es-ES/library");
    await screen.findByRole("link", { name: "Un día en el parque" });
    await expectNoViolations();
  });

  it("has no violations with the add-text dialog open", async () => {
    enroll();
    renderApp("/learn/es-ES/library");
    await userEvent.click(
      await screen.findByRole("button", { name: "Add text" }),
    );
    await screen.findByRole("dialog");
    await expectNoViolations();
  });
});

describe("axe: reader", () => {
  const readerPath = `/learn/es-ES/read/${articleIdParque}`;

  it("has no violations on the text", async () => {
    enroll();
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    await expectNoViolations();
  });

  it("has no violations with the word popover open", async () => {
    enroll();
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    await userEvent.click(
      screen.getByText("Tuvimos", { selector: "[data-status]" }),
    );
    await screen.findByRole("dialog", { name: "Word: tener" });
    await expectNoViolations();
  });

  it("has no violations with the delete dialog open", async () => {
    enroll();
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    await userEvent.click(
      screen.getByRole("button", { name: "Article actions" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Delete article" }),
    );
    await screen.findByRole("dialog", { name: "Delete this article?" });
    await expectNoViolations();
  });
});

describe("axe: settings", () => {
  it.each(["profile", "ai"])("has no violations on the %s tab", async (tab) => {
    renderApp(`/settings/${tab}`);
    await screen.findByRole("heading", { name: "Settings" });
    await screen.findByRole("tabpanel");
    await expectNoViolations();
  });
});

describe("axe: login", () => {
  it("has no violations", async () => {
    setMockSession(null);
    renderApp("/login", { user: null });
    await screen.findByRole("heading", { name: "Sign in" });
    await expectNoViolations();
  });
});

describe("axe: admin users", () => {
  it("has no violations on the list", async () => {
    renderApp("/admin/users", { user: "admin" });
    await screen.findByRole("heading", { name: "Users" });
    await screen.findByText("lea@parlot.test");
    await expectNoViolations();
  });

  it("has no violations with the create-user dialog open", async () => {
    renderApp("/admin/users", { user: "admin" });
    await userEvent.click(
      await screen.findByRole("button", { name: "Create user" }),
    );
    await screen.findByRole("dialog", { name: "Create user" });
    await expectNoViolations();
  });
});

/**
 * Opens a dialog with `open`, checks focus moved inside it, closes it with
 * Escape and checks focus went back to `opener`.
 */
async function expectFocusRoundTrip(
  opener: HTMLElement,
  open: () => Promise<void>,
  name: string | RegExp,
): Promise<void> {
  await open();
  const dialog = await screen.findByRole("dialog", { name });
  expect(dialog).toContainElement(
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  );
  await userEvent.keyboard("{Escape}");
  expect(screen.queryByRole("dialog", { name })).toBeNull();
  // Dialogs without a trigger restore focus on the next tick.
  await waitFor(() => {
    expect(opener).toHaveFocus();
  });
}

describe("dialog focus", () => {
  it("moves into the level dialog and back to its language card", async () => {
    renderApp("/");
    const card = await screen.findByRole("button", { name: "Learn Spanish" });
    await expectFocusRoundTrip(card, () => userEvent.click(card), /Spanish/);
  });

  it("moves into the add-text dialog and back to its button", async () => {
    enroll();
    renderApp("/learn/es-ES/library");
    const button = await screen.findByRole("button", { name: "Add text" });
    await expectFocusRoundTrip(button, () => userEvent.click(button), /./);
  });

  it("moves into the delete dialog and back to the article menu", async () => {
    enroll();
    renderApp(`/learn/es-ES/read/${articleIdParque}`);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    const menu = screen.getByRole("button", { name: "Article actions" });
    await expectFocusRoundTrip(
      menu,
      async () => {
        await userEvent.click(menu);
        await userEvent.click(
          await screen.findByRole("menuitem", { name: "Delete article" }),
        );
      },
      "Delete this article?",
    );
  });

  it("moves into the delete-key dialog and back to its button", async () => {
    putMockKey("learner", "openai", "abcd");
    renderApp("/settings/ai");
    await screen.findByText(/••••abcd/);
    const button = screen.getByRole("button", { name: "Delete" });
    await expectFocusRoundTrip(
      button,
      () => userEvent.click(button),
      "Delete your OpenAI key?",
    );
  });

  it("moves into the create-user dialog and back to its button", async () => {
    renderApp("/admin/users", { user: "admin" });
    const button = await screen.findByRole("button", { name: "Create user" });
    await expectFocusRoundTrip(
      button,
      () => userEvent.click(button),
      "Create user",
    );
  });

  it("moves into the disable dialog and back to its button", async () => {
    renderApp("/admin/users", { user: "admin" });
    const button = await screen.findByRole("button", {
      name: "Disable lea@parlot.test",
    });
    await expectFocusRoundTrip(
      button,
      () => userEvent.click(button),
      /Disable/,
    );
  });
});
