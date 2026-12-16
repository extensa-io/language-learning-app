import {
  articleDetailSchema,
  articlePath,
  articlesPath,
  wordLookupSchema,
  wordPath,
  itemsPath,
  progressPath,
  progressSummarySchema,
  reviewQueuePath,
  reviewQueueSchema,
  reviewsPath,
  type ArticleDetail,
  type ArticleToken,
} from "@parlot/contracts";
import {
  apiErrorProviderError,
  apiErrorRateLimited,
  articleDetail,
  articleIdParque,
  articleText,
  enrollmentListSpanishB1,
  lexemeIdCorrer,
  lexemeIdTener,
} from "@parlot/contracts/fixtures";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setMockEnrollments } from "@/mocks/learn-store";
import {
  mockItemRequests,
  setMockArticles,
  type MockArticle,
} from "@/mocks/library-store";
import { server } from "@/mocks/server";
import { markSignedIn, markSignedOut } from "@/lib/unauthenticated";
import { renderApp } from "@/test/render-app";

// The retry cooldown after a rate limit is covered in error-states.test.tsx; here it would only slow each retry.
vi.mock("@/features/learn/error-copy", async (original) => ({
  ...(await original<typeof import("@/features/learn/error-copy")>()),
  rateLimitCooldownMs: 0,
}));

const spanish = enrollmentListSpanishB1.enrollments[0];
const readerPath = `/learn/es-ES/read/${articleIdParque}`;
const articleUrl = articlePath("es-ES", articleIdParque);

afterEach(() => {
  toast.dismiss();
});

function enroll(): void {
  setMockEnrollments("learner", [spanish]);
}

function mockArticle(detail: ArticleDetail): MockArticle {
  return { detail, source: "text", createdAt: "2026-12-15T10:00:00.000Z" };
}

/** Tokens for every word of `text`, all unknown, each lemma with its own lexeme id. */
function unknownTokens(text: string): ArticleToken[] {
  const lexemes = new Map<string, string>();
  return [...text.matchAll(/\p{L}+/gu)].map((match) => {
    const lemma = match[0].toLowerCase();
    if (!lexemes.has(lemma))
      lexemes.set(
        lemma,
        `665f1c2ab3d4e5f6${String(lexemes.size).padStart(8, "0")}`,
      );
    return {
      start: match.index,
      end: match.index + match[0].length,
      lemma,
      pos: "NOUN",
      lexemeId: lexemes.get(lemma) ?? null,
      status: "unknown",
    };
  });
}

function articleWith(text: string, tokens: ArticleToken[]): MockArticle {
  return mockArticle({ ...articleDetail, text, tokens, knownRatio: 0 });
}

/** Tabs until focus is on a word, the way a keyboard user enters the text. */
async function tabIntoText(): Promise<void> {
  for (let press = 0; press < 30; press += 1) {
    await userEvent.tab();
    if (document.activeElement?.closest("[data-token]")) return;
  }
  throw new Error("Tab never reached the text.");
}

function word(name: string): HTMLElement {
  return screen.getByText(name, { selector: "[data-status]" });
}

describe("Reader text and header", () => {
  it("renders the original characters with every word in place", async () => {
    enroll();
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    const paragraphs = document.querySelectorAll("p.reading");
    expect(paragraphs).toHaveLength(1);
    expect(paragraphs[0]?.textContent).toBe(articleText);
    expect(paragraphs[0]?.closest("[lang]")).toHaveAttribute("lang", "es-ES");
  });

  it("gives each status its own look, and labels only unknown and learning words", async () => {
    enroll();
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    const unknown = word("Tuvimos");
    const learning = word("Corremos");
    const known = word("casa");
    const ignored = word("Marta");
    expect(unknown).toHaveAttribute("data-status", "unknown");
    expect(learning).toHaveAttribute("data-status", "learning");
    expect(known).toHaveAttribute("data-status", "known");
    expect(ignored).toHaveAttribute("data-status", "ignored");

    expect(unknown.className).toContain("decoration-word-unknown");
    expect(unknown.className).toContain("bg-word-unknown-bg");
    expect(learning.className).toContain("decoration-dotted");
    expect(learning.className).not.toContain("bg-word-unknown-bg");
    expect(known.className).not.toContain("underline");
    expect(ignored.className).toBe("");

    expect(unknown).toHaveAccessibleName("Tuvimos, unknown word");
    expect(learning).toHaveAccessibleName("Corremos, learning word");
    expect(known).not.toHaveAttribute("aria-label");
    expect(ignored).not.toHaveAttribute("aria-label");
  });

  it("shows the title, the known share with an accessible value, and the way back", async () => {
    enroll();
    renderApp(readerPath);
    expect(
      await screen.findByRole("heading", { name: "Un día en el parque" }),
    ).toBeVisible();
    const meter = screen.getByRole("progressbar", { name: "Known words" });
    expect(meter).toHaveAttribute("aria-valuenow", "63");
    expect(meter).toHaveAttribute("aria-valuetext", "63% known");
    expect(screen.getAllByText("63% known").length).toBeGreaterThan(0);
    expect(
      screen.getByRole("link", { name: "Back to Library" }),
    ).toHaveAttribute("href", "/learn/es-ES/library");
  });

  it("renders a token with bad offsets as plain text without failing", async () => {
    enroll();
    const text = "Una casa grande. Otra casa.";
    setMockArticles("learner", [
      mockArticle({
        ...articleDetail,
        text,
        knownRatio: 0,
        tokens: [
          {
            ...articleDetail.tokens[0],
            start: 0,
            end: 3,
            lemma: "uno",
            status: "unknown",
          },
          {
            ...articleDetail.tokens[0],
            start: 99,
            end: 120,
            lemma: "fuera",
            status: "unknown",
          },
          {
            ...articleDetail.tokens[0],
            start: 2,
            end: 6,
            lemma: "solapa",
            status: "unknown",
          },
          {
            ...articleDetail.tokens[0],
            start: 17,
            end: 21,
            lemma: "otro",
            status: "unknown",
          },
        ],
      }),
    ]);
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    expect(document.querySelector("p.reading")?.textContent).toBe(text);
    // Only the two well-formed words are marked; the rest stays plain text.
    expect(document.querySelectorAll("[data-token]")).toHaveLength(2);
  });

  it("copies back as the original article", async () => {
    enroll();
    const text = "Primera línea con casa.\nSegunda línea con parque.";
    setMockArticles("learner", [articleWith(text, unknownTokens(text))]);
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    const lines = [...document.querySelectorAll("p.reading")].map(
      (paragraph) => paragraph.textContent,
    );
    expect(lines.join("\n")).toBe(text);
  });

  it("renders a long article within a time budget", async () => {
    enroll();
    const text = Array.from(
      { length: 400 },
      (_, line) =>
        `Palabra${String(line)} uno dos tres cuatro cinco seis siete ocho nueve diez.`,
    ).join("\n");
    const tokens = unknownTokens(text);
    expect(tokens.length).toBeGreaterThan(4000);
    setMockArticles("learner", [articleWith(text, tokens)]);
    const started = performance.now();
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    const elapsed = performance.now() - started;
    expect(document.querySelectorAll("[data-token]")).toHaveLength(
      tokens.length,
    );
    // Measured in jsdom on a developer laptop; the budget leaves room for slower CI.
    expect(elapsed).toBeLessThan(5000);
  });

  it("opens the legend by keyboard", async () => {
    enroll();
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    screen.getByRole("button", { name: "How words are marked" }).focus();
    await userEvent.keyboard("{Enter}");
    const legend = await screen.findByRole("dialog", {
      name: "How words are marked",
    });
    expect(within(legend).getByText("New to you")).toBeVisible();
    expect(within(legend).getByText("In your reviews")).toBeVisible();
  });
});

describe("Reader states", () => {
  it("is not-found for an article that does not exist or is not the learner's", async () => {
    enroll();
    renderApp("/learn/es-ES/read/665f1c2ab3d4e5f6a7b8ffff");
    expect(
      await screen.findByRole("heading", { name: "Page not found" }),
    ).toBeVisible();
  });

  it("is not-found for an id that is not an id, without asking the server", async () => {
    enroll();
    let asked = false;
    server.events.on("request:start", ({ request }) => {
      if (request.url.includes("/articles/")) asked = true;
    });
    renderApp("/learn/es-ES/read/nope");
    expect(
      await screen.findByRole("heading", { name: "Page not found" }),
    ).toBeVisible();
    expect(asked).toBe(false);
  });

  it("shows a skeleton, then an error with a retry", async () => {
    enroll();
    let calls = 0;
    server.use(
      http.get(articleUrl, async () => {
        calls += 1;
        await delay(50);
        return calls === 1
          ? HttpResponse.json(apiErrorRateLimited, { status: 429 })
          : HttpResponse.json(articleDetailSchema.parse(articleDetail));
      }),
    );
    renderApp(readerPath);
    expect(
      await screen.findByRole("status", { name: "Loading the article" }),
    ).toBeVisible();
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText(/a lot of requests/)).toBeVisible();
    await userEvent.click(
      within(alert).getByRole("button", { name: "Try again" }),
    );
    expect(
      await screen.findByRole("heading", { name: "Un día en el parque" }),
    ).toBeVisible();
  });

  it("explains a network failure", async () => {
    enroll();
    server.use(http.get(articleUrl, () => HttpResponse.error()));
    renderApp(readerPath);
    expect(
      await screen.findByText(/We can't reach Parlot right now/),
    ).toBeVisible();
  });
});

describe("Word popover", () => {
  it("opens on click with the lemma, part of speech, status and meaning", async () => {
    enroll();
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    await userEvent.click(word("Tuvimos"));
    const popover = await screen.findByRole("dialog", { name: "Word: tener" });
    expect(within(popover).getByText("tener")).toBeVisible();
    expect(within(popover).getByText(/verb/)).toBeVisible();
    expect(within(popover).getByText(/New word/)).toBeVisible();
    expect(within(popover).getByText("Tuvimos")).toBeVisible();
    expect(await within(popover).findByText("to have")).toBeVisible();
    expect(
      within(popover).getByRole("button", { name: "Add to my reviews" }),
    ).toBeVisible();
  });

  it("opens by keyboard, puts focus on Add first, and Escape returns focus to the word", async () => {
    enroll();
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    await tabIntoText();
    expect(word("Tuvimos")).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    const add = await screen.findByRole("button", {
      name: "Add to my reviews",
    });
    await waitFor(() => {
      expect(add).toHaveFocus();
    });
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(word("Tuvimos")).toHaveFocus();
  });

  it("does not open for an ignored word", async () => {
    enroll();
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    await userEvent.click(word("Marta"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows no action for a known word and a disabled state for a learning one", async () => {
    enroll();
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    await userEvent.click(word("casa"));
    const known = await screen.findByRole("dialog", { name: "Word: casa" });
    expect(within(known).getByText("You know this word")).toBeVisible();
    expect(within(known).queryByRole("button")).not.toBeInTheDocument();
    await userEvent.keyboard("{Escape}");

    await userEvent.click(word("Corremos"));
    const learning = await screen.findByRole("dialog", {
      name: "Word: correr",
    });
    expect(
      within(learning).getByRole("button", { name: "In your reviews" }),
    ).toBeDisabled();
  });

  it("says when there is no meaning, and links to AI access", async () => {
    enroll();
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    await userEvent.click(word("Corremos"));
    const popover = await screen.findByRole("dialog", { name: "Word: correr" });
    expect(
      await within(popover).findByText(/don't have a meaning/),
    ).toBeVisible();
    expect(
      within(popover).getByRole("link", { name: "Check your AI access" }),
    ).toHaveAttribute("href", "/settings/ai");
    expect(lexemeIdCorrer).toBeTruthy();
  });

  it("explains a word that is not in the word list, and offers no add", async () => {
    enroll();
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    await userEvent.click(word("parque"));
    const popover = await screen.findByRole("dialog", { name: "Word: parque" });
    expect(within(popover).getByText(/isn't in our word list/)).toBeVisible();
    expect(within(popover).queryByRole("button")).not.toBeInTheDocument();
  });

  it("explains an AI failure when the meaning cannot be loaded", async () => {
    enroll();
    server.use(
      http.get(`/api/learn/es-ES/words/${lexemeIdTener}`, () =>
        HttpResponse.json(apiErrorProviderError, { status: 502 }),
      ),
    );
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    await userEvent.click(word("Tuvimos"));
    const popover = await screen.findByRole("dialog", { name: "Word: tener" });
    expect(await within(popover).findByRole("alert")).toHaveTextContent(
      /AI service isn't answering/,
    );
  });

  it("shows an error with a retry when the meaning cannot be loaded", async () => {
    enroll();
    let failing = true;
    server.use(
      http.get(`/api/learn/es-ES/words/${lexemeIdTener}`, () => {
        return failing
          ? HttpResponse.json(apiErrorRateLimited, { status: 429 })
          : HttpResponse.json({
              lexemeId: lexemeIdTener,
              lemma: "tener",
              pos: "VERB",
              gloss: "to have",
              status: "unknown",
            });
      }),
    );
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    await userEvent.click(word("Tuvimos"));
    const popover = await screen.findByRole("dialog", { name: "Word: tener" });
    const retry = await within(popover).findByRole("button", {
      name: "Try again",
    });
    failing = false;
    await userEvent.click(retry);
    expect(await within(popover).findByText("to have")).toBeVisible();
  });
});

describe("Adding a word", () => {
  const text = "Tengo casa. Tengo coche. Tengo perro y gato.";

  function setup(): void {
    enroll();
    setMockArticles("learner", [articleWith(text, unknownTokens(text))]);
  }

  it("changes every occurrence at once with one request, and refreshes the meter", async () => {
    setup();
    const articleReads: string[] = [];
    server.events.on("request:start", ({ request }) => {
      if (request.method === "GET" && request.url.endsWith(articleUrl))
        articleReads.push(request.url);
    });
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    const before = articleReads.length;
    const occurrences = screen.getAllByText("Tengo", {
      selector: "[data-status]",
    });
    expect(occurrences).toHaveLength(3);
    await userEvent.click(occurrences[0] as HTMLElement);
    await userEvent.click(
      await screen.findByRole("button", { name: "Add to my reviews" }),
    );
    await waitFor(() => {
      for (const occurrence of occurrences)
        expect(occurrence).toHaveAttribute("data-status", "learning");
    });
    expect(mockItemRequests("learner")).toHaveLength(1);
    expect(await screen.findByText("Added to your reviews")).toBeVisible();
    await waitFor(() => {
      expect(articleReads.length).toBeGreaterThan(before);
    });
    // Focus goes back to the word that was opened.
    await waitFor(() => {
      expect(occurrences[0]).toHaveFocus();
    });
  });

  it("sends one request when Add is pressed twice", async () => {
    setup();
    let posts = 0;
    server.use(
      http.post(itemsPath("es-ES"), async () => {
        posts += 1;
        await delay(100);
        return HttpResponse.json(
          {
            itemId: "665f1c2ab3d4e5f6a7b8e777",
            lexemeId: lexemeIdTener,
            status: "learning",
          },
          { status: 201 },
        );
      }),
    );
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    await userEvent.click(
      screen.getByText("coche", { selector: "[data-status]" }),
    );
    const add = await screen.findByRole("button", {
      name: "Add to my reviews",
    });
    fireEvent.click(add);
    fireEvent.click(add);
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(posts).toBe(1);
  });

  it("puts the words back and offers a retry when the add fails", async () => {
    setup();
    server.use(
      http.post(itemsPath("es-ES"), () =>
        HttpResponse.json(
          { code: "internal_error", message: "Something went wrong." },
          { status: 500 },
        ),
      ),
    );
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    const occurrences = screen.getAllByText("Tengo", {
      selector: "[data-status]",
    });
    await userEvent.click(occurrences[1] as HTMLElement);
    await userEvent.click(
      await screen.findByRole("button", { name: "Add to my reviews" }),
    );
    expect(await screen.findByText(/couldn't add that word/)).toBeVisible();
    for (const occurrence of occurrences)
      expect(occurrence).toHaveAttribute("data-status", "unknown");
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
  });
  it("explains a rate limit when a word cannot be added, and puts the words back", async () => {
    setup();
    server.use(
      http.post(itemsPath("es-ES"), () =>
        HttpResponse.json(apiErrorRateLimited, { status: 429 }),
      ),
    );
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    const occurrences = screen.getAllByText("Tengo", {
      selector: "[data-status]",
    });
    await userEvent.click(occurrences[1] as HTMLElement);
    await userEvent.click(
      await screen.findByRole("button", { name: "Add to my reviews" }),
    );
    expect(await screen.findByText(/wait a moment/i)).toBeVisible();
    for (const occurrence of occurrences)
      expect(occurrence).toHaveAttribute("data-status", "unknown");
  });
});

describe("Moving between unknown words", () => {
  const text = "Uno dos tres cuatro.";

  function setup(statuses: ArticleToken["status"][]): void {
    enroll();
    const tokens = unknownTokens(text).map((token, i) => ({
      ...token,
      status: statuses[i] ?? "unknown",
    }));
    setMockArticles("learner", [articleWith(text, tokens)]);
  }

  it("is one tab stop, and the arrow keys visit unknown words in both directions", async () => {
    setup(["unknown", "known", "unknown", "unknown"]);
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    const stops = [...document.querySelectorAll("[data-token]")].filter(
      (element) => element.getAttribute("tabindex") === "0",
    );
    expect(stops).toHaveLength(1);

    await tabIntoText();
    expect(word("Uno")).toHaveFocus();
    await userEvent.keyboard("{ArrowRight}");
    expect(word("tres")).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    expect(word("cuatro")).toHaveFocus();
    await userEvent.keyboard("{ArrowLeft}");
    expect(word("tres")).toHaveFocus();
    await userEvent.keyboard("{ArrowUp}");
    expect(word("Uno")).toHaveFocus();
    await userEvent.keyboard("{ArrowLeft}");
    expect(word("Uno")).toHaveFocus();
  });

  it("leaves the reader on Tab", async () => {
    setup(["unknown", "unknown", "unknown", "unknown"]);
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    await tabIntoText();
    expect(word("Uno")).toHaveFocus();
    await userEvent.tab();
    expect(document.activeElement?.closest("[data-token]")).toBeNull();
    expect(document.activeElement).not.toBe(document.body);
  });

  it("skips a word that was just added, and says when none are left", async () => {
    setup(["unknown", "learning", "learning", "learning"]);
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    await tabIntoText();
    expect(word("Uno")).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await userEvent.click(
      await screen.findByRole("button", { name: "Add to my reviews" }),
    );
    await waitFor(() => {
      expect(word("Uno")).toHaveFocus();
    });
    await userEvent.keyboard("{ArrowRight}");
    expect(
      await screen.findByText("No unknown words left in this article."),
    ).toBeVisible();
  });
});

describe("Deleting an article", () => {
  async function openDeleteDialog() {
    await screen.findByRole("heading", { name: "Un día en el parque" });
    await userEvent.click(
      screen.getByRole("button", { name: "Article actions" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Delete article" }),
    );
    return screen.findByRole("dialog", { name: "Delete this article?" });
  }

  it("asks first, with focus on Cancel, and does nothing on Cancel", async () => {
    enroll();
    renderApp(readerPath);
    const dialog = await openDeleteDialog();
    expect(
      within(dialog).getByText(/“Un día en el parque” will be removed/),
    ).toBeVisible();
    expect(within(dialog).getByText(/stay there/)).toBeVisible();
    await waitFor(() => {
      expect(
        within(dialog).getByRole("button", { name: "Cancel" }),
      ).toHaveFocus();
    });
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(
      screen.getByRole("heading", { name: "Un día en el parque" }),
    ).toBeVisible();
  });

  it("deletes, goes to the Library without it, and the old address is not-found", async () => {
    enroll();
    const { router } = renderApp(readerPath);
    const dialog = await openDeleteDialog();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Delete" }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/learn/es-ES/library");
    });
    expect(
      (await screen.findAllByText("Article deleted.")).length,
    ).toBeGreaterThan(0);
    expect(await screen.findByText("Your library is empty.")).toBeVisible();

    await router.navigate(readerPath);
    expect(
      await screen.findByRole("heading", { name: "Page not found" }),
    ).toBeVisible();
  });

  it("keeps the dialog open with a message when deleting fails", async () => {
    enroll();
    server.use(
      http.delete(articleUrl, () =>
        HttpResponse.json(apiErrorRateLimited, { status: 429 }),
      ),
    );
    const { router } = renderApp(readerPath);
    const dialog = await openDeleteDialog();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Delete" }),
    );
    expect(await within(dialog).findByText(/a lot of requests/)).toBeVisible();
    expect(router.state.location.pathname).toBe(readerPath);
  });
});

describe("Reader behavior found in review", () => {
  const text = "Tengo casa. Tengo coche.";

  function setup(source = text): void {
    enroll();
    setMockArticles("learner", [articleWith(source, unknownTokens(source))]);
  }

  it("never makes a word the layout dropped a target, and keeps later words reachable", async () => {
    enroll();
    const source = "Uno dos tres";
    const tokens = unknownTokens(source);
    const dropped = { ...(tokens[0] as ArticleToken), start: 99, end: 120 };
    setMockArticles("learner", [
      articleWith(source, [
        tokens[0] as ArticleToken,
        dropped,
        tokens[1] as ArticleToken,
        tokens[2] as ArticleToken,
      ]),
    ]);
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    await tabIntoText();
    expect(word("Uno")).toHaveFocus();
    await userEvent.keyboard("{ArrowRight}");
    expect(word("dos")).toHaveFocus();
    await userEvent.keyboard("{ArrowRight}");
    expect(word("tres")).toHaveFocus();
  });

  it("has a tab stop when the first token in the data is the one that is dropped", async () => {
    enroll();
    const source = "Uno dos";
    const tokens = unknownTokens(source);
    const dropped = { ...(tokens[0] as ArticleToken), start: 99, end: 120 };
    setMockArticles("learner", [
      articleWith(source, [
        dropped,
        tokens[0] as ArticleToken,
        tokens[1] as ArticleToken,
      ]),
    ]);
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    const stops = [...document.querySelectorAll("[data-token]")].filter(
      (element) => element.getAttribute("tabindex") === "0",
    );
    expect(stops).toHaveLength(1);
    expect(stops[0]).toHaveTextContent("Uno");
  });

  it("reaches learning and known words by keyboard when no unknown word is left", async () => {
    enroll();
    const source = "Uno dos tres";
    const tokens = unknownTokens(source).map((token, i) => ({
      ...token,
      status: i === 1 ? ("known" as const) : ("learning" as const),
    }));
    setMockArticles("learner", [articleWith(source, tokens)]);
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    await tabIntoText();
    expect(word("Uno")).toHaveFocus();
    await userEvent.keyboard("{ArrowRight}");
    expect(word("dos")).toHaveFocus();
    expect(
      await screen.findByText("No unknown words left in this article."),
    ).toBeVisible();
    await userEvent.keyboard("{Enter}");
    expect(
      await screen.findByRole("dialog", { name: "Word: dos" }),
    ).toBeVisible();
    expect(screen.getByText("You know this word")).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await userEvent.keyboard("{ArrowRight}");
    expect(word("tres")).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(
      await screen.findByRole("button", { name: "In your reviews" }),
    ).toBeDisabled();
  });

  it("does not close a popover opened while an earlier add was still running", async () => {
    setup();
    server.use(
      http.post(itemsPath("es-ES"), async () => {
        await delay(150);
        return HttpResponse.json(
          {
            itemId: "665f1c2ab3d4e5f6a7b8e777",
            lexemeId: lexemeIdTener,
            status: "learning",
          },
          { status: 201 },
        );
      }),
    );
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    await userEvent.click(
      screen.getAllByText("Tengo", {
        selector: "[data-status]",
      })[0] as HTMLElement,
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Add to my reviews" }),
    );
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    await userEvent.click(
      screen.getByText("coche", { selector: "[data-status]" }),
    );
    expect(
      await screen.findByRole("dialog", { name: "Word: coche" }),
    ).toBeVisible();
    await screen.findByText("Added to your reviews");
    expect(screen.getByRole("dialog", { name: "Word: coche" })).toBeVisible();
  });

  it("keeps an added word as learning when a read that started before the add comes back late", async () => {
    setup();
    let reads = 0;
    const stale = articleDetailSchema.parse({
      ...articleDetail,
      text,
      tokens: unknownTokens(text),
      knownRatio: 0,
    });
    server.use(
      // The add is slower than the late read, so the read lands in between.
      http.post(itemsPath("es-ES"), async () => {
        await delay(250);
        return HttpResponse.json(
          {
            itemId: "665f1c2ab3d4e5f6a7b8e778",
            lexemeId: lexemeIdTener,
            status: "learning",
          },
          { status: 201 },
        );
      }),
      http.get(articleUrl, async () => {
        reads += 1;
        if (reads === 1) return HttpResponse.json(stale);
        await delay(100);
        // The read that started before the add answers late, still with the old status.
        if (reads === 2) return HttpResponse.json(stale);
        // The read after the add fails: the page must not fall back to the old status.
        return HttpResponse.json(
          { code: "internal_error", message: "Something went wrong." },
          { status: 500 },
        );
      }),
    );
    const { queryClient } = renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    const occurrences = screen.getAllByText("Tengo", {
      selector: "[data-status]",
    });
    await userEvent.click(occurrences[0] as HTMLElement);
    const add = await screen.findByRole("button", {
      name: "Add to my reviews",
    });
    void queryClient.invalidateQueries({
      queryKey: ["library", "es-ES", "article", articleIdParque],
    });
    await userEvent.click(add);
    await screen.findByText("Added to your reviews");
    await delay(250);
    for (const occurrence of occurrences)
      expect(occurrence).toHaveAttribute("data-status", "learning");
  });

  it("sends nothing when the session changed after the article opened", async () => {
    setup();
    let posts = 0;
    server.events.on("request:start", ({ request }) => {
      if (request.method === "POST") posts += 1;
    });
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    await userEvent.click(
      screen.getAllByText("Tengo", {
        selector: "[data-status]",
      })[0] as HTMLElement,
    );
    const add = await screen.findByRole("button", {
      name: "Add to my reviews",
    });
    markSignedOut();
    markSignedIn();
    await userEvent.click(add);
    expect(await screen.findByText(/Your session changed/)).toBeVisible();
    expect(posts).toBe(0);
    expect(
      screen.getAllByText("Tengo", { selector: "[data-status]" })[0],
    ).toHaveAttribute("data-status", "unknown");
  });

  it("adds the word to the learner's review state, once", async () => {
    setup();
    const read = async <T,>(
      path: string,
      parse: (value: unknown) => T,
    ): Promise<T> => parse(await (await fetch(path)).json());
    const learningBefore = (
      await read(progressPath("es-ES"), (v) => progressSummarySchema.parse(v))
    ).counts.learning;
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    await userEvent.click(
      screen.getAllByText("Tengo", {
        selector: "[data-status]",
      })[0] as HTMLElement,
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Add to my reviews" }),
    );
    await screen.findByText("Added to your reviews");

    const progress = await read(progressPath("es-ES"), (v) =>
      progressSummarySchema.parse(v),
    );
    expect(progress.counts.learning).toBe(learningBefore + 1);
    const queue = await read(reviewQueuePath("es-ES"), (v) =>
      reviewQueueSchema.parse(v),
    );
    const card = queue.cards.find((entry) => entry.lemma === "tengo");
    expect(card).toBeDefined();
    expect(card?.isNew).toBe(false);

    // Adding the same word again returns the same item and changes no count.
    const lexemeId = card?.lexemeId ?? "";
    const again = await fetch(itemsPath("es-ES"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lexemeId }),
    });
    expect(again.status).toBe(200);
    expect(((await again.json()) as { itemId: string }).itemId).toBe(
      card?.itemId,
    );
    expect(
      (await read(progressPath("es-ES"), (v) => progressSummarySchema.parse(v)))
        .counts.learning,
    ).toBe(learningBefore + 1);

    // The item can be reviewed.
    const answered = await fetch(reviewsPath("es-ES"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        itemId: card?.itemId,
        rating: "good",
        latencyMs: 800,
      }),
    });
    expect(answered.status).toBe(200);
  });

  it("shows a word as known everywhere once it was rated Easy in review", async () => {
    setup();
    const get = async (path: string): Promise<unknown> =>
      (await fetch(path)).json();
    const first = renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    const occurrences = screen.getAllByText("Tengo", {
      selector: "[data-status]",
    });
    await userEvent.click(occurrences[0] as HTMLElement);
    await userEvent.click(
      await screen.findByRole("button", { name: "Add to my reviews" }),
    );
    await screen.findByText("Added to your reviews");

    const queue = reviewQueueSchema.parse(await get(reviewQueuePath("es-ES")));
    const card = queue.cards.find((entry) => entry.lemma === "tengo");
    const rated = await fetch(reviewsPath("es-ES"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        itemId: card?.itemId,
        rating: "easy",
        latencyMs: 700,
      }),
    });
    expect(rated.status).toBe(200);

    const detail = articleDetailSchema.parse(
      await get(articlePath("es-ES", articleIdParque)),
    );
    const statuses = detail.tokens
      .filter((token) => token.lemma === "tengo")
      .map((t) => t.status);
    expect(statuses).toEqual(["known", "known"]);
    // Known tokens count toward the meter: 2 of the 4 words in the text.
    expect(detail.knownRatio).toBe(0.5);

    const listed = (await get(articlesPath("es-ES"))) as {
      articles: { id: string; knownRatio: number }[];
    };
    expect(
      listed.articles.find((a) => a.id === articleIdParque)?.knownRatio,
    ).toBe(0.5);
    const lexemeId = card?.lexemeId ?? "";
    expect(
      wordLookupSchema.parse(await get(wordPath("es-ES", lexemeId))).status,
    ).toBe("known");

    // A fresh read of the reader shows the same.
    first.unmount();
    renderApp(readerPath);
    await waitFor(() => {
      for (const element of screen.getAllByText("Tengo", {
        selector: "[data-status]",
      }))
        expect(element).toHaveAttribute("data-status", "known");
    });
  });

  it("returns focus to Article actions when the delete dialog is dismissed, and forgets an old error", async () => {
    enroll();
    server.use(
      http.delete(articleUrl, () =>
        HttpResponse.json(apiErrorRateLimited, { status: 429 }),
      ),
    );
    renderApp(readerPath);
    await screen.findByRole("heading", { name: "Un día en el parque" });
    const actions = screen.getByRole("button", { name: "Article actions" });
    await userEvent.click(actions);
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Delete article" }),
    );
    let dialog = await screen.findByRole("dialog", {
      name: "Delete this article?",
    });
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Delete" }),
    );
    expect(await within(dialog).findByText(/a lot of requests/)).toBeVisible();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(actions).toHaveFocus();

    await userEvent.click(actions);
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Delete article" }),
    );
    dialog = await screen.findByRole("dialog", {
      name: "Delete this article?",
    });
    expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(actions).toHaveFocus();
  });
});
