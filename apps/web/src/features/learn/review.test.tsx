import { reviewsRoute } from "@parlot/contracts";
import {
  apiErrorProviderError,
  apiErrorRateLimited,
  enrollmentListSpanishB1,
  itemIdCasa,
  lexemeIdTener,
  reviewQueue,
} from "@parlot/contracts/fixtures";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import {
  mockAnswers,
  setMockEnrollments,
  setMockQueue,
} from "@/mocks/learn-store";
import { resetUnauthenticatedState } from "@/lib/unauthenticated";
import { server } from "@/mocks/server";
import { renderApp } from "@/test/render-app";

// The retry cooldown after a rate limit is covered in error-states.test.tsx; here it would only slow each retry.
vi.mock("@/features/learn/error-copy", async (original) => ({
  ...(await original<typeof import("@/features/learn/error-copy")>()),
  rateLimitCooldownMs: 0,
}));

const path = "/learn/es-ES/review";

function enrolled() {
  setMockEnrollments("learner", [...enrollmentListSpanishB1.enrollments]);
}

async function openSession() {
  enrolled();
  const view = renderApp(path);
  await screen.findByText("casa");
  return view;
}

/** Reveals the card and rates it by clicking. */
async function answer(label: RegExp) {
  await userEvent.click(screen.getByRole("button", { name: "Show answer" }));
  await userEvent.click(await screen.findByRole("button", { name: label }));
}

describe("review session", () => {
  it("shows the word and part of speech, and hides the answer and ratings", async () => {
    await openSession();
    expect(screen.getByText("noun")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Show answer" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("house, home")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /again/i }),
    ).not.toBeInTheDocument();
  });

  it.each([["{Enter}"], [" "]])(
    "reveals with the keyboard (%j)",
    async (key) => {
      await openSession();
      expect(screen.getByRole("button", { name: "Show answer" })).toHaveFocus();
      await userEvent.keyboard(key);
      expect(await screen.findByText("house, home")).toBeInTheDocument();
      expect(
        screen.getAllByRole("button", { name: /again|hard|good|easy/i }),
      ).toHaveLength(4);
    },
  );

  it("moves focus to the ratings after reveal and to the next card after rating", async () => {
    await openSession();
    await userEvent.click(screen.getByRole("button", { name: "Show answer" }));
    expect(await screen.findByRole("button", { name: /again/i })).toHaveFocus();
    await userEvent.click(screen.getByRole("button", { name: /good/i }));
    await screen.findByText("correr");
    expect(screen.getByRole("button", { name: "Show answer" })).toHaveFocus();
  });

  it("sends the item id and rating for a due card, and shows the next card at once", async () => {
    await openSession();
    await answer(/good/i);
    expect(await screen.findByText("correr")).toBeInTheDocument();
    await waitFor(() => {
      expect(mockAnswers("learner")).toHaveLength(1);
    });
    expect(mockAnswers("learner")[0]).toMatchObject({
      itemId: itemIdCasa,
      rating: "good",
    });
  });

  it.each([
    [/again/i, "again"],
    [/hard/i, "hard"],
    [/good/i, "good"],
    [/easy/i, "easy"],
  ] as const)("each rating button sends %s", async (label, rating) => {
    await openSession();
    await answer(label);
    await waitFor(() => {
      expect(mockAnswers("learner")[0]?.rating).toBe(rating);
    });
  });

  it("answers a new card by lexeme id", async () => {
    enrolled();
    setMockQueue("learner", [reviewQueue.cards[2]]);
    renderApp(path);
    await screen.findByText("tener");
    await answer(/easy/i);
    await waitFor(() => {
      expect(mockAnswers("learner")[0]).toMatchObject({
        lexemeId: lexemeIdTener,
        rating: "easy",
      });
    });
    expect(mockAnswers("learner")[0]).not.toHaveProperty("itemId");
  });

  it("rates with keys 1 to 4 only after reveal", async () => {
    await openSession();
    await userEvent.keyboard("3");
    expect(mockAnswers("learner")).toHaveLength(0);
    expect(screen.getByText("casa")).toBeInTheDocument();

    await userEvent.keyboard("{Enter}");
    await screen.findByText("house, home");
    await userEvent.keyboard("2");
    expect(await screen.findByText("correr")).toBeInTheDocument();
    await waitFor(() => {
      expect(mockAnswers("learner")[0]?.rating).toBe("hard");
    });
  });

  it("does not rate one card twice when a key is pressed repeatedly", async () => {
    await openSession();
    await userEvent.keyboard("{Enter}");
    await screen.findByText("house, home");
    await userEvent.keyboard("333");
    await screen.findByText("correr");
    await waitFor(() => {
      expect(mockAnswers("learner")).toHaveLength(1);
    });
  });

  it("explains an unavailable gloss and links to AI settings", async () => {
    enrolled();
    setMockQueue("learner", [reviewQueue.cards[1]]);
    renderApp(path);
    await screen.findByText("correr");
    await userEvent.click(screen.getByRole("button", { name: "Show answer" }));
    expect(
      await screen.findByText(/no translation available yet/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /set up ai access/i }),
    ).toHaveAttribute("href", "/settings/ai");
  });

  it("advances the progress count through the queue", async () => {
    await openSession();
    expect(screen.getByText("Card 1 of 3")).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", { name: "Review progress" }),
    ).toBeInTheDocument();
    await answer(/good/i);
    expect(await screen.findByText("Card 2 of 3")).toBeInTheDocument();
  });

  it("finishes with a summary of the learner's own ratings", async () => {
    await openSession();
    await answer(/again/i);
    await screen.findByText("correr");
    await answer(/good/i);
    await screen.findByText("tener");
    await answer(/good/i);
    expect(
      await screen.findByRole("heading", { name: "Nice work!" }),
    ).toBeInTheDocument();
    expect(screen.getByText("You reviewed 3 cards.")).toBeInTheDocument();
    const counts = Object.fromEntries(
      ["Again", "Hard", "Good", "Easy"].map((label) => [
        label,
        within(screen.getByText(label).parentElement as HTMLElement).getByText(
          /^\d+$/,
        ).textContent,
      ]),
    );
    expect(counts).toEqual({ Again: "1", Hard: "0", Good: "2", Easy: "0" });
    expect(screen.getByRole("link", { name: "Back home" })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("waits for pending answers before showing the summary", async () => {
    enrolled();
    setMockQueue("learner", [reviewQueue.cards[0]]);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.post(reviewsRoute, async () => {
        await gate;
        return HttpResponse.json({
          itemId: itemIdCasa,
          due: "2026-12-18T09:30:00.000Z",
        });
      }),
    );
    renderApp(path);
    await screen.findByText("casa");
    await answer(/good/i);
    expect(await screen.findByText("Saving your answers…")).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Nice work!" }),
    ).not.toBeInTheDocument();
    release();
    expect(
      await screen.findByRole("heading", { name: "Nice work!" }),
    ).toBeInTheDocument();
  });

  it("does not resend a failed answer on its own, and resends it on request", async () => {
    enrolled();
    setMockQueue("learner", [reviewQueue.cards[0], reviewQueue.cards[1]]);
    let failing = true;
    const received: unknown[] = [];
    server.use(
      http.post(reviewsRoute, async ({ request }) => {
        received.push(await request.clone().json());
        return failing
          ? HttpResponse.error()
          : HttpResponse.json({
              itemId: itemIdCasa,
              due: "2026-12-18T09:30:00.000Z",
            });
      }),
    );
    renderApp(path);
    await screen.findByText("casa");
    await answer(/good/i);
    // The next card is not blocked by the failed send.
    expect(await screen.findByText("correr")).toBeInTheDocument();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "One answer couldn't be saved.",
    );
    // The server may have saved it before the response was lost, so there is no silent retry.
    expect(received).toHaveLength(1);

    failing = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => {
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
    expect(received).toHaveLength(2);
    expect(received[1]).toEqual(received[0]);
  });

  it("does not send answers once the session has changed", async () => {
    enrolled();
    setMockQueue("learner", [reviewQueue.cards[0], reviewQueue.cards[1]]);
    let failing = true;
    const received: unknown[] = [];
    server.use(
      http.post(reviewsRoute, async ({ request }) => {
        received.push(await request.clone().json());
        return failing
          ? HttpResponse.error()
          : HttpResponse.json({
              itemId: itemIdCasa,
              due: "2026-12-18T09:30:00.000Z",
            });
      }),
    );
    renderApp(path);
    await screen.findByText("casa");
    await answer(/good/i);
    await screen.findByText("One answer couldn't be saved.");
    expect(received).toHaveLength(1);

    // Another account replaced the session: this queue must not write for it.
    failing = false;
    resetUnauthenticatedState();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/Your session changed/)).toBeInTheDocument();
    expect(received).toHaveLength(1);
  });

  it("asks before leaving while an answer is unsaved, and keeps the learner on request", async () => {
    enrolled();
    setMockQueue("learner", [reviewQueue.cards[0], reviewQueue.cards[1]]);
    let failing = true;
    server.use(
      http.post(reviewsRoute, () =>
        failing
          ? HttpResponse.error()
          : HttpResponse.json({
              itemId: itemIdCasa,
              due: "2026-12-18T09:30:00.000Z",
            }),
      ),
    );
    const { router } = renderApp(path);
    await screen.findByText("casa");
    await answer(/good/i);
    await screen.findByText("correr");
    await screen.findByText("One answer couldn't be saved.");

    const progressTab = screen.getByRole("link", { name: "Progress" });
    await userEvent.click(progressTab);
    expect(await screen.findByText(/they will be lost/i)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(path);

    await userEvent.click(screen.getByRole("button", { name: "Stay" }));
    expect(screen.queryByText(/they will be lost/i)).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe(path);

    await userEvent.click(screen.getByRole("link", { name: "Exit" }));
    await userEvent.click(
      await screen.findByRole("button", { name: "Leave anyway" }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
    failing = false;
  });

  it("lets the learner leave freely once every answer is saved", async () => {
    const { router } = await openSession();
    await answer(/good/i);
    await screen.findByText("correr");
    await waitFor(() => {
      expect(mockAnswers("learner")).toHaveLength(1);
    });
    await userEvent.click(screen.getByRole("link", { name: "Progress" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/learn/es-ES/progress");
    });
  });

  it("describes the reveal button with the word, so it is known when focus lands there", async () => {
    await openSession();
    expect(
      screen.getByRole("button", { name: "Show answer" }),
    ).toHaveAccessibleDescription(/casa\s*noun/);
  });

  it("shows a caught-up state for an empty queue", async () => {
    enrolled();
    setMockQueue("learner", []);
    renderApp(path);
    expect(
      await screen.findByRole("heading", { name: "You're all caught up" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Show answer" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "See your progress" }),
    ).toHaveAttribute("href", "/learn/es-ES/progress");
  });

  it("shows a skeleton while loading", async () => {
    enrolled();
    server.use(
      http.get("/api/learn/:lang/reviews/queue", async () => {
        await new Promise<never>(() => undefined);
        return HttpResponse.json({ cards: [] });
      }),
    );
    renderApp(path);
    expect(
      await screen.findByRole("status", { name: "Loading your review" }),
    ).toBeInTheDocument();
  });

  it("shows an error with retry, including for rate limits", async () => {
    enrolled();
    let limited = true;
    server.use(
      http.get("/api/learn/:lang/reviews/queue", () =>
        limited
          ? HttpResponse.json(apiErrorRateLimited, { status: 429 })
          : HttpResponse.json({ cards: [reviewQueue.cards[0]] }),
      ),
    );
    renderApp(path);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("We couldn't load your review");
    expect(alert).toHaveTextContent(/wait a moment/i);
    limited = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("casa")).toBeInTheDocument();
  });

  it("shows an error with retry for an AI failure too", async () => {
    enrolled();
    server.use(
      http.get("/api/learn/:lang/reviews/queue", () =>
        HttpResponse.json(apiErrorProviderError, { status: 502 }),
      ),
    );
    renderApp(path);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("We couldn't load your review");
    expect(alert).toHaveTextContent(/AI service isn't answering/);
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
  });

  it("tells the learner when an answer was not saved because of a rate limit", async () => {
    enrolled();
    setMockQueue("learner", [reviewQueue.cards[0], reviewQueue.cards[1]]);
    server.use(
      http.post(reviewsRoute, () =>
        HttpResponse.json(apiErrorRateLimited, { status: 429 }),
      ),
    );
    renderApp(path);
    await screen.findByText("casa");
    await answer(/good/i);
    expect(await screen.findByText("correr")).toBeInTheDocument();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("One answer couldn't be saved.");
    expect(alert).toHaveTextContent(/wait a moment/i);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
    });
  });

  it("shows not-found for a language the learner has not enrolled in", async () => {
    renderApp(path);
    expect(
      await screen.findByRole("heading", { name: "Page not found" }),
    ).toBeInTheDocument();
  });

  it("starts from a fresh queue on every visit", async () => {
    const { router } = await openSession();
    await answer(/good/i);
    await screen.findByText("correr");
    await userEvent.click(screen.getByRole("link", { name: "Exit" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
    await waitFor(() => {
      expect(mockAnswers("learner")).toHaveLength(1);
    });
    await router.navigate(path);
    // The answered card is gone and the session starts at the next one, not at a cached list.
    expect(await screen.findByText("Card 1 of 2")).toBeInTheDocument();
    expect(screen.getByText("correr")).toBeInTheDocument();
  });
});
