import {
  articleDetailSchema,
  articlePath,
  articlesPath,
  itemsPath,
  progressPath,
  progressSummarySchema,
  reviewQueuePath,
  reviewQueueSchema,
  reviewsPath,
} from "@parlot/contracts";
import {
  apiErrorRateLimited,
  articleCreateText,
  articleIdParque,
  articleList,
  enrollmentListSpanishB1,
} from "@parlot/contracts/fixtures";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setMockEnrollments } from "@/mocks/learn-store";
import { analysisUnavailableMarker } from "@/mocks/handlers/library";
import { setMockArticles, type MockArticle } from "@/mocks/library-store";
import { setMockSession } from "@/mocks/session-store";
import { markSignedIn, markSignedOut } from "@/lib/unauthenticated";
import { articleDetail } from "@parlot/contracts/fixtures";
import { server } from "@/mocks/server";
import { renderApp } from "@/test/render-app";

// The retry cooldown after a rate limit is covered in error-states.test.tsx; here it would only slow each retry.
vi.mock("@/features/learn/error-copy", async (original) => ({
  ...(await original<typeof import("@/features/learn/error-copy")>()),
  rateLimitCooldownMs: 0,
}));

const spanish = enrollmentListSpanishB1.enrollments[0];
const libraryPath = "/learn/es-ES/library";
const articlesUrl = articlesPath("es-ES");

function enroll(): void {
  setMockEnrollments("learner", [spanish]);
}

async function openDialog() {
  await userEvent.click(
    await screen.findByRole("button", { name: "Add text" }),
  );
  return screen.findByRole("dialog");
}

/** Pastes rather than types, so a long text does not take a keystroke each. */
async function pasteText(dialog: HTMLElement, text: string) {
  await userEvent.click(within(dialog).getByLabelText("Text"));
  await userEvent.paste(text);
}

const longText = articleCreateText.text;

const jsonHeaders = { "Content-Type": "application/json" };

afterEach(() => {
  toast.dismiss();
});

describe("Library list", () => {
  it("shows each article as one link with its source, known share and counts", async () => {
    enroll();
    renderApp(libraryPath);
    const card = await screen.findByRole("link", {
      name: "Un día en el parque",
    });
    expect(card).toHaveAttribute(
      "href",
      `/learn/es-ES/read/${articleIdParque}`,
    );
    expect(
      within(card).getByRole("img", { name: "Pasted text" }),
    ).toBeVisible();
    expect(within(card).getByText("63% known")).toBeVisible();
    expect(within(card).getByText("2 new words")).toBeVisible();
    expect(within(card).getByText("9 words")).toBeVisible();
    expect(articleList.articles).toHaveLength(1);
  });

  it("lists the newest article first", async () => {
    enroll();
    renderApp(libraryPath);
    await screen.findByRole("link", { name: "Un día en el parque" });
    await userEvent.click(
      await screen.findByRole("button", { name: "Add text" }),
    );
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(
      within(dialog).getByLabelText("Title (optional)"),
      "Más nuevo",
    );
    await pasteText(dialog, longText);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add to library" }),
    );
    await screen.findByRole("link", { name: "Más nuevo" });
    const titles = screen
      .getAllByRole("link")
      .map((link) => link.getAttribute("aria-label"))
      .filter(
        (label) => label === "Más nuevo" || label === "Un día en el parque",
      );
    expect(titles).toEqual(["Más nuevo", "Un día en el parque"]);
  });

  it("invites the learner to add text when the library is empty", async () => {
    enroll();
    setMockArticles("learner", []);
    renderApp(libraryPath);
    expect(await screen.findByText("Your library is empty.")).toBeVisible();
    const buttons = screen.getAllByRole("button", { name: "Add text" });
    expect(buttons).toHaveLength(2);
    await userEvent.click(buttons[1] as HTMLElement);
    expect(await screen.findByRole("dialog")).toBeVisible();
  });

  it("is a not-found page for a language the learner is not enrolled in", async () => {
    renderApp(libraryPath);
    expect(
      await screen.findByRole("heading", { name: "Page not found" }),
    ).toBeVisible();
  });

  it("opens the active language's library from the navigation", async () => {
    enroll();
    const { router } = renderApp("/");
    await userEvent.click(
      (
        await screen.findAllByRole("link", { name: "Library" })
      )[0] as HTMLElement,
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(libraryPath);
    });
  });

  it("sends a learner with no enrollment from /library back to Home", async () => {
    const { router } = renderApp("/library");
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
  });

  it("shows a loading state, then an error with a retry", async () => {
    enroll();
    let calls = 0;
    server.use(
      http.get(articlesUrl, async () => {
        calls += 1;
        await delay(50);
        return calls === 1
          ? HttpResponse.json(apiErrorRateLimited, { status: 429 })
          : HttpResponse.json(articleList);
      }),
    );
    renderApp(libraryPath);
    expect(
      await screen.findByRole("status", { name: "Loading your library" }),
    ).toBeVisible();
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText(/a lot of requests/)).toBeVisible();
    await userEvent.click(
      within(alert).getByRole("button", { name: "Try again" }),
    );
    expect(
      await screen.findByRole("link", { name: "Un día en el parque" }),
    ).toBeVisible();
  });

  it("explains a network failure", async () => {
    enroll();
    server.use(http.get(articlesUrl, () => HttpResponse.error()));
    renderApp(libraryPath);
    expect(
      await screen.findByText(/We can't reach Parlot right now/),
    ).toBeVisible();
  });
});

describe("Add text dialog", () => {
  it("names the language and checks the contract's rules before sending", async () => {
    enroll();
    let sent = 0;
    server.events.on("request:start", ({ request }) => {
      if (request.method === "POST") sent += 1;
    });
    renderApp(libraryPath);
    const dialog = await openDialog();
    expect(within(dialog).getByText(/into your Spanish library/)).toBeVisible();

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add to library" }),
    );
    expect(
      await within(dialog).findByText("Paste some text to read."),
    ).toBeVisible();

    await pasteText(dialog, "Muy corto.");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add to library" }),
    );
    expect(
      await within(dialog).findByText(
        /at least 200 characters, and you have 10/,
      ),
    ).toBeVisible();

    await userEvent.clear(within(dialog).getByLabelText("Text"));
    await userEvent.type(
      within(dialog).getByLabelText("Title (optional)"),
      "x".repeat(201),
      { delay: null },
    );
    await pasteText(dialog, longText);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add to library" }),
    );
    expect(
      await within(dialog).findByText(/title to 200 characters/),
    ).toBeVisible();
    expect(sent).toBe(0);
  });

  it("refuses text over the limit", async () => {
    enroll();
    renderApp(libraryPath);
    const dialog = await openDialog();
    await pasteText(dialog, "a".repeat(50_001));
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add to library" }),
    );
    expect(
      await within(dialog).findByText(/Paste up to 50,000 characters/),
    ).toBeVisible();
  });

  it("adds the text, closes, confirms with a toast and returns focus to the button", async () => {
    enroll();
    renderApp(libraryPath);
    const opener = await screen.findByRole("button", { name: "Add text" });
    await userEvent.click(opener);
    const dialog = await screen.findByRole("dialog");
    await pasteText(dialog, longText);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add to library" }),
    );
    expect(
      await screen.findAllByText("Added to your library."),
    ).not.toHaveLength(0);
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(
      await screen.findByRole("link", { name: /^Tuvimos una casa/ }),
    ).toBeVisible();
    expect(opener).toHaveFocus();
  });

  it("closes on Escape and keeps nothing for the next time", async () => {
    enroll();
    renderApp(libraryPath);
    const opener = await screen.findByRole("button", { name: "Add text" });
    await userEvent.click(opener);
    await pasteText(await screen.findByRole("dialog"), longText);
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(opener).toHaveFocus();
    expect(await openDialog()).toBeVisible();
    expect(screen.getByLabelText("Text")).toHaveValue("");
  });

  it("keeps focus inside the dialog", async () => {
    enroll();
    renderApp(libraryPath);
    const dialog = await openDialog();
    for (let press = 0; press < 8; press += 1) {
      await userEvent.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
  });

  it("shows the analysis failure inside the dialog and keeps the input", async () => {
    enroll();
    renderApp(libraryPath);
    const dialog = await openDialog();
    await userEvent.type(
      within(dialog).getByLabelText("Title (optional)"),
      "Mi título",
    );
    await pasteText(dialog, `${longText} ${analysisUnavailableMarker}`);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add to library" }),
    );
    expect(
      await within(dialog).findByText(/couldn't analyze that text right now/),
    ).toBeVisible();
    expect(within(dialog).getByLabelText("Title (optional)")).toHaveValue(
      "Mi título",
    );
    expect(within(dialog).getByLabelText("Text")).toHaveValue(
      `${longText} ${analysisUnavailableMarker}`,
    );
    expect(screen.getByRole("dialog")).toBeVisible();
  });

  it("shows the server's wording for text it refuses", async () => {
    enroll();
    server.use(
      http.post(articlesUrl, () =>
        HttpResponse.json(
          { code: "validation_error", message: "That text can't be used." },
          { status: 400 },
        ),
      ),
    );
    renderApp(libraryPath);
    const dialog = await openDialog();
    await pasteText(dialog, longText);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add to library" }),
    );
    expect(
      await within(dialog).findByText("That text can't be used."),
    ).toBeVisible();
    expect(within(dialog).getByLabelText("Text")).toHaveValue(longText);
  });

  it("explains a rate limit and a lost connection without closing", async () => {
    enroll();
    server.use(
      http.post(articlesUrl, () =>
        HttpResponse.json(apiErrorRateLimited, { status: 429 }),
      ),
    );
    renderApp(libraryPath);
    const dialog = await openDialog();
    await pasteText(dialog, longText);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add to library" }),
    );
    expect(await within(dialog).findByText(/a lot of requests/)).toBeVisible();

    server.use(http.post(articlesUrl, () => HttpResponse.error()));
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add to library" }),
    );
    expect(
      await within(dialog).findByText(/We can't reach Parlot right now/),
    ).toBeVisible();
    expect(within(dialog).getByLabelText("Text")).toHaveValue(longText);
  });

  it("sends one request when the button is pressed twice", async () => {
    enroll();
    let posts = 0;
    server.use(
      http.post(articlesUrl, async () => {
        posts += 1;
        await delay(100);
        return HttpResponse.json(articleList.articles[0], { status: 201 });
      }),
    );
    renderApp(libraryPath);
    const dialog = await openDialog();
    await pasteText(dialog, longText);
    const add = within(dialog).getByRole("button", { name: "Add to library" });
    await userEvent.dblClick(add);
    expect(
      await within(dialog).findByRole("button", { name: "Analyzing…" }),
    ).toBeDisabled();
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(posts).toBe(1);
  });
});

describe("Library behavior found in review", () => {
  it("makes Library, not Learn, the current navigation item after the redirect", async () => {
    enroll();
    const { router } = renderApp("/");
    const links = await screen.findAllByRole("link", { name: "Library" });
    await userEvent.click(links[0] as HTMLElement);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(libraryPath);
    });
    await screen.findByRole("heading", { name: "Library" });
    for (const link of screen.getAllByRole("link", { name: "Library" }))
      expect(link).toHaveAttribute("aria-current", "page");
    for (const link of screen.getAllByRole("link", { name: "Learn" }))
      expect(link).not.toHaveAttribute("aria-current");

    await router.navigate(`/learn/es-ES/read/${articleIdParque}`);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    for (const link of screen.getAllByRole("link", { name: "Library" }))
      expect(link).toHaveAttribute("aria-current", "page");
    for (const link of screen.getAllByRole("link", { name: "Learn" }))
      expect(link).not.toHaveAttribute("aria-current");

    await router.navigate("/learn/es-ES/progress");
    await screen.findByRole("heading", { name: "Your progress" });
    for (const link of screen.getAllByRole("link", { name: "Learn" }))
      expect(link).toHaveAttribute("aria-current", "page");
  });

  it("does not let the fields change while the text is being added", async () => {
    enroll();
    let received = "";
    server.use(
      http.post(articlesUrl, async ({ request }) => {
        received = ((await request.json()) as { text: string }).text;
        await delay(150);
        return HttpResponse.json(articleList.articles[0], { status: 201 });
      }),
    );
    renderApp(libraryPath);
    const dialog = await openDialog();
    await pasteText(dialog, longText);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add to library" }),
    );
    const text = await within(dialog).findByLabelText("Text");
    await waitFor(() => {
      expect(text).toHaveAttribute("readonly");
    });
    expect(within(dialog).getByLabelText("Title (optional)")).toHaveAttribute(
      "readonly",
    );
    await userEvent.type(text, " más");
    expect(text).toHaveValue(longText);
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(received).toBe(longText);
  });

  it("puts focus on the header button after the first article is added from the empty state", async () => {
    enroll();
    setMockArticles("learner", []);
    renderApp(libraryPath);
    await screen.findByText("Your library is empty.");
    await userEvent.click(
      screen.getAllByRole("button", { name: "Add text" })[1] as HTMLElement,
    );
    await pasteText(await screen.findByRole("dialog"), longText);
    await userEvent.click(
      screen.getByRole("button", { name: "Add to library" }),
    );
    await screen.findByRole("link", { name: /^Tuvimos una casa/ });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(
      screen.queryByText("Your library is empty."),
    ).not.toBeInTheDocument();
    const buttons = screen.getAllByRole("button", { name: "Add text" });
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toHaveFocus();
  });

  it("sends nothing when the session changed after the dialog opened", async () => {
    enroll();
    let posts = 0;
    server.events.on("request:start", ({ request }) => {
      if (request.method === "POST") posts += 1;
    });
    renderApp(libraryPath);
    const dialog = await openDialog();
    await pasteText(dialog, longText);
    // Another tab signed a different learner in.
    markSignedOut();
    markSignedIn();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add to library" }),
    );
    expect(
      await within(dialog).findByText(/Your session changed/),
    ).toBeVisible();
    expect(posts).toBe(0);
    expect(within(dialog).getByLabelText("Text")).toHaveValue(longText);
  });
});

describe("Two learners' libraries", () => {
  const ownerArticle = (
    id: string,
    title: string,
    lexemeId: string,
  ): MockArticle => ({
    detail: {
      ...articleDetail,
      id,
      title,
      tokens: [
        {
          ...articleDetail.tokens[0],
          lexemeId,
          lemma: "propio",
          status: "unknown",
        },
      ],
      text: "Tuvimos",
      knownRatio: 0,
    },
    source: "text",
    createdAt: "2026-12-15T10:00:00.000Z",
  });
  const learnerId = "665f1c2ab3d4e5f6a7b8f0a1";
  const adminId = "665f1c2ab3d4e5f6a7b8f0a2";
  const learnerLexeme = "665f1c2ab3d4e5f6a7b8d0a1";
  const adminLexeme = "665f1c2ab3d4e5f6a7b8d0a2";

  function seed(): void {
    setMockEnrollments("learner", [spanish]);
    setMockEnrollments("admin", [spanish]);
    setMockArticles("learner", [
      ownerArticle(learnerId, "Del aprendiz", learnerLexeme),
    ]);
    setMockArticles("admin", [
      ownerArticle(adminId, "Del administrador", adminLexeme),
    ]);
  }

  it("lists only the signed-in learner's articles", async () => {
    seed();
    const first = renderApp(libraryPath, { user: "learner" });
    expect(
      await screen.findByRole("link", { name: "Del aprendiz" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("link", { name: "Del administrador" }),
    ).not.toBeInTheDocument();
    first.unmount();

    renderApp(libraryPath, { user: "admin" });
    expect(
      await screen.findByRole("link", { name: "Del administrador" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("link", { name: "Del aprendiz" }),
    ).not.toBeInTheDocument();
  });

  it("lets neither read, delete or add words through the other's articles", async () => {
    seed();
    const send = (path: string, init?: RequestInit) =>
      fetch(path, { ...init, credentials: "include" });

    setMockSession("admin");
    expect((await send(articlePath("es-ES", learnerId))).status).toBe(404);
    expect((await send(articlePath("es-ES", adminId))).status).toBe(200);
    expect(
      (await send(articlePath("es-ES", learnerId), { method: "DELETE" }))
        .status,
    ).toBe(404);
    expect(
      (
        await send(itemsPath("es-ES"), {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({ lexemeId: learnerLexeme }),
        })
      ).status,
    ).toBe(404);

    setMockSession("learner");
    expect((await send(articlePath("es-ES", adminId))).status).toBe(404);
    expect(
      (await send(articlePath("es-ES", adminId), { method: "DELETE" })).status,
    ).toBe(404);
    // The learner's own article survived the admin's attempt to delete it.
    const own = await send(articlePath("es-ES", learnerId));
    expect(own.status).toBe(200);
    expect(articleDetailSchema.parse(await own.json()).title).toBe(
      "Del aprendiz",
    );
    expect(
      (
        await send(itemsPath("es-ES"), {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({ lexemeId: learnerLexeme }),
        })
      ).status,
    ).toBe(201);

    // The learner's added word is not the admin's.
    setMockSession("admin");
    const progress = progressSummarySchema.parse(
      await (await send(progressPath("es-ES"))).json(),
    );
    const adminQueue = reviewQueueSchema.parse(
      await (await send(reviewQueuePath("es-ES"))).json(),
    );
    expect(progress.counts.learning).toBe(14);
    expect(
      adminQueue.cards.some((card) => card.lexemeId === learnerLexeme),
    ).toBe(false);
    expect(
      (
        await send(reviewsPath("es-ES"), {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({
            lexemeId: learnerLexeme,
            rating: "good",
            latencyMs: 900,
          }),
        })
      ).status,
    ).toBe(404);
  });

  it("keeps a long run of letters out of the tokens, so the article still opens", async () => {
    setMockEnrollments("learner", [spanish]);
    const text = "a".repeat(250);
    const created = await fetch(articlesPath("es-ES"), {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ kind: "text", text }),
    });
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: string };
    const detail = articleDetailSchema.safeParse(
      await (await fetch(articlePath("es-ES", id))).json(),
    );
    expect(detail.success).toBe(true);
    expect(detail.data?.text).toBe(text);
    expect(detail.data?.tokens).toEqual([]);
  });
});
