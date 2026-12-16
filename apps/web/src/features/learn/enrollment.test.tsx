import { enrollmentsPath } from "@parlot/contracts";
import {
  apiErrorConflict,
  apiErrorInternal,
  apiErrorRateLimited,
  enrollmentListSpanishB1,
} from "@parlot/contracts/fixtures";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import {
  enrollMock,
  listMockEnrollments,
  setMockEnrollments,
} from "@/mocks/learn-store";
import { server } from "@/mocks/server";
import { renderApp } from "@/test/render-app";
import { levelOptions } from "./levels";

// The retry cooldown after a rate limit is covered in error-states.test.tsx; here it would only slow each retry.
vi.mock("@/features/learn/error-copy", async (original) => ({
  ...(await original<typeof import("@/features/learn/error-copy")>()),
  rateLimitCooldownMs: 0,
}));

async function chooseSpanish() {
  await userEvent.click(
    await screen.findByRole("button", { name: "Learn Spanish" }),
  );
  return screen.findByRole("dialog");
}

describe("enrollment on Home", () => {
  it("shows the language cards when the learner has no enrollment", async () => {
    renderApp("/");
    const card = await screen.findByRole("button", { name: "Learn Spanish" });
    expect(within(card).getByText("Español")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "What would you like to learn?" }),
    ).toBeInTheDocument();
  });

  it("describes every level in plain language and needs a choice before enrolling", async () => {
    renderApp("/");
    const dialog = await chooseSpanish();
    for (const option of levelOptions) {
      expect(within(dialog).getByText(option.title)).toBeInTheDocument();
      expect(within(dialog).getByText(option.description)).toBeInTheDocument();
    }
    expect(
      within(dialog).getByRole("button", { name: "Start learning" }),
    ).toBeDisabled();
  });

  it("enrolls with the chosen level and opens the review", async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post(enrollmentsPath, async ({ request }) => {
        bodies.push(await request.clone().json());
        return HttpResponse.json(enrollmentListSpanishB1.enrollments[0], {
          status: 201,
        });
      }),
    );
    const { router } = renderApp("/");
    const dialog = await chooseSpanish();
    await userEvent.click(within(dialog).getByRole("radio", { name: /B1/ }));
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Start learning" }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/learn/es-ES/review");
    });
    expect(bodies).toEqual([{ language: "es-ES", level: "B1" }]);
  });

  it("still opens the review when the enrollment refresh fails", async () => {
    let reads = 0;
    server.use(
      http.get(enrollmentsPath, () => {
        reads += 1;
        return reads === 1
          ? HttpResponse.json({ enrollments: [] })
          : HttpResponse.json(apiErrorInternal, { status: 500 });
      }),
    );
    const { router } = renderApp("/");
    const dialog = await chooseSpanish();
    await userEvent.click(within(dialog).getByRole("radio", { name: /B1/ }));
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Start learning" }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/learn/es-ES/review");
    });
    // The saved enrollment is already in the list, so the page it opens does not say not-found.
    expect(await screen.findByText("Card 1 of 3")).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Page not found" }),
    ).not.toBeInTheDocument();
  });

  it("still opens the review when the list refreshes before the answer arrives", async () => {
    server.use(
      http.post(enrollmentsPath, async () => {
        enrollMock("learner", "es-ES", "B1");
        await delay(120);
        return HttpResponse.json(enrollmentListSpanishB1.enrollments[0], {
          status: 201,
        });
      }),
    );
    const { router, queryClient } = renderApp("/");
    const dialog = await chooseSpanish();
    await userEvent.click(within(dialog).getByRole("radio", { name: /B1/ }));
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Start learning" }),
    );
    // A background refresh sees the enrollment first, so Home drops the language chooser.
    await queryClient.invalidateQueries({ queryKey: ["enrollments"] });
    expect(
      await screen.findByRole("link", { name: "Start Spanish review" }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/learn/es-ES/review");
    });
  });

  it("gives a new learner empty progress", async () => {
    const { router } = renderApp("/");
    const dialog = await chooseSpanish();
    await userEvent.click(within(dialog).getByRole("radio", { name: /B1/ }));
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Start learning" }),
    );
    await screen.findByText("Card 1 of 3");
    await router.navigate("/learn/es-ES/progress");
    expect(
      await screen.findByText(/your progress will appear here/i),
    ).toBeInTheDocument();
  });

  it("stores the enrollment so the review loads for it", async () => {
    renderApp("/");
    const dialog = await chooseSpanish();
    await userEvent.click(within(dialog).getByRole("radio", { name: /A2/ }));
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Start learning" }),
    );
    expect(await screen.findByText("Card 1 of 3")).toBeInTheDocument();
    expect(listMockEnrollments("learner")).toMatchObject([
      { language: "es-ES", level: "A2", path: "beginner" },
    ]);
  });

  it("explains a conflict without leaving the dialog", async () => {
    server.use(
      http.post(enrollmentsPath, () =>
        HttpResponse.json(apiErrorConflict, { status: 409 }),
      ),
    );
    const { router } = renderApp("/");
    const dialog = await chooseSpanish();
    await userEvent.click(within(dialog).getByRole("radio", { name: /B1/ }));
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Start learning" }),
    );
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "You're already learning Spanish.",
    );
    expect(router.state.location.pathname).toBe("/");
  });

  it("shows other failures, such as a rate limit, and allows another attempt", async () => {
    server.use(
      http.post(enrollmentsPath, () =>
        HttpResponse.json(apiErrorRateLimited, { status: 429 }),
      ),
    );
    renderApp("/");
    const dialog = await chooseSpanish();
    await userEvent.click(within(dialog).getByRole("radio", { name: /B1/ }));
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Start learning" }),
    );
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      apiErrorRateLimited.message,
    );
    expect(
      within(dialog).getByRole("button", { name: "Start learning" }),
    ).toBeEnabled();
  });

  it("closes the dialog on cancel without enrolling", async () => {
    renderApp("/");
    const dialog = await chooseSpanish();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(listMockEnrollments("learner")).toEqual([]);
  });
});

describe("Home with an enrollment", () => {
  it("shows a card with the level, due count and links", async () => {
    setMockEnrollments("learner", [...enrollmentListSpanishB1.enrollments]);
    renderApp("/");
    expect(
      await screen.findByRole("heading", { name: "Spanish" }),
    ).toBeInTheDocument();
    expect(screen.getByText("B1")).toBeInTheDocument();
    expect(await screen.findByText("2 due today")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Start Spanish review" }),
    ).toHaveAttribute("href", "/learn/es-ES/review");
    expect(
      screen.getByRole("link", { name: "Spanish progress" }),
    ).toHaveAttribute("href", "/learn/es-ES/progress");
    expect(
      screen.queryByRole("button", { name: "Learn Spanish" }),
    ).not.toBeInTheDocument();
  });

  it("shows an error with retry when enrollments fail to load", async () => {
    let failing = true;
    server.use(
      http.get(enrollmentsPath, () =>
        failing
          ? HttpResponse.json(apiErrorRateLimited, { status: 429 })
          : HttpResponse.json({ enrollments: [] }),
      ),
    );
    renderApp("/");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We couldn't load your languages",
    );
    failing = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("button", { name: "Learn Spanish" }),
    ).toBeInTheDocument();
  });

  it("shows a skeleton while loading", async () => {
    server.use(
      http.get(enrollmentsPath, async () => {
        await new Promise<never>(() => undefined);
        return HttpResponse.json({ enrollments: [] });
      }),
    );
    renderApp("/");
    expect(
      await screen.findByRole("status", { name: "Loading your languages" }),
    ).toBeInTheDocument();
  });
});
