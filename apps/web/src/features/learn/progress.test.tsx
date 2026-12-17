import { progressRoute } from "@parlot/contracts";
import {
  apiErrorRateLimited,
  enrollmentListSpanishB1,
  progressSummary,
  progressSummaryEmpty,
} from "@parlot/contracts/fixtures";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { answerMock, setMockEnrollments } from "@/mocks/learn-store";
import { jsonResponse } from "@/mocks/json-response";
import { server } from "@/mocks/server";
import { renderApp } from "@/test/render-app";
import { axisTicks } from "./chart-ticks";
import { chartBars, formatDay } from "./progress-chart";
import { msUntilNextUtcDay } from "./utc-day";

// The retry cooldown after a rate limit is covered in error-states.test.tsx; here it would only slow each retry.
vi.mock("@/features/learn/error-copy", async (original) => ({
  ...(await original<typeof import("@/features/learn/error-copy")>()),
  rateLimitCooldownMs: 0,
}));

const path = "/learn/es-ES/progress";

// The fixture's last day is 2026-12-15, so pin the clock to it. Only `Date` is faked.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-15T10:00:00.000Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

function enrolled() {
  setMockEnrollments("learner", [...enrollmentListSpanishB1.enrollments]);
}

function serve(body: unknown, status = 200) {
  server.use(http.get(progressRoute, () => jsonResponse(body, { status })));
}

describe("progress page", () => {
  it("shows the backend's numbers in tiles", async () => {
    enrolled();
    serve(progressSummary);
    renderApp(path);
    const tile = async (label: string) =>
      (await screen.findByText(label)).parentElement as HTMLElement;
    expect(
      within(await tile("Estimated known words")).getByText("1480"),
    ).toBeInTheDocument();
    expect(within(await tile("Due today")).getByText("6")).toBeInTheDocument();
    expect(within(await tile("Learning")).getByText("14")).toBeInTheDocument();
    expect(within(await tile("Known")).getByText("96")).toBeInTheDocument();
  });

  it("offers Start review only when something is due", async () => {
    enrolled();
    serve(progressSummary);
    const first = renderApp(path);
    expect(
      await screen.findByRole("link", { name: "Start review" }),
    ).toHaveAttribute("href", "/learn/es-ES/review");
    first.unmount();
    serve({ ...progressSummary, dueToday: 0 });
    renderApp(path);
    await screen.findByText("Due today");
    expect(
      screen.queryByRole("link", { name: "Start review" }),
    ).not.toBeInTheDocument();
  });

  it("draws seven bars with a text equivalent that matches", async () => {
    enrolled();
    serve(progressSummary);
    renderApp(path);
    expect(
      await screen.findByText("74 reviews in the last 7 days"),
    ).toBeInTheDocument();
    const table = screen.getByRole("table", {
      name: "Reviews in the last 7 days",
    });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(7);
    expect(
      rows.map((row) => [
        within(row).getByRole("rowheader").textContent,
        within(row).getByRole("cell").textContent,
      ]),
    ).toEqual(
      progressSummary.reviewsLast7Days.map(({ day, count }) => [
        formatDay(day, "long"),
        String(count),
      ]),
    );
    expect(screen.getAllByRole("img", { name: /reviews$/ })).toHaveLength(7);
  });

  it("marks today by more than color and shows empty days as zero", async () => {
    enrolled();
    serve(progressSummary);
    renderApp(path);
    await screen.findByText("74 reviews in the last 7 days");
    expect(screen.getByText("Today")).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Thursday, Dec 10: 0 reviews" }),
    ).toBeInTheDocument();
  });

  it("does not call an older payload's last day Today once the UTC day has changed", async () => {
    enrolled();
    serve(progressSummary);
    vi.setSystemTime(new Date("2026-12-16T00:30:00.000Z"));
    renderApp(path);
    await screen.findByText("74 reviews in the last 7 days");
    expect(screen.queryByText("Today")).not.toBeInTheDocument();
  });

  it("shows each bar's date and count as text that appears on hover or focus", async () => {
    enrolled();
    serve(progressSummary);
    renderApp(path);
    await screen.findByText("74 reviews in the last 7 days");
    expect(
      screen.getByText("Wednesday, Dec 9: 12 reviews"),
    ).toBeInTheDocument();
    expect(screen.getByText("Thursday, Dec 10: 0 reviews")).toBeInTheDocument();
  });

  it("shows an encouraging empty state for a new enrollment", async () => {
    enrolled();
    serve(progressSummaryEmpty);
    renderApp(path);
    expect(
      await screen.findByText(/your progress will appear here/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Start your first review" }),
    ).toHaveAttribute("href", "/learn/es-ES/review");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("reflects a review done in the mock", async () => {
    enrolled();
    answerMock(
      "learner",
      { itemId: "665f1c2ab3d4e5f6a7b8e002", rating: "good", latencyMs: 100 },
      new Date(),
    );
    renderApp(path);
    expect(
      await screen.findByText("1 review in the last 7 days"),
    ).toBeInTheDocument();
  });

  it("shows a skeleton while loading", async () => {
    enrolled();
    server.use(
      http.get(progressRoute, async () => {
        await new Promise<never>(() => undefined);
        return HttpResponse.json(progressSummary);
      }),
    );
    renderApp(path);
    expect(
      await screen.findByRole("status", { name: "Loading your progress" }),
    ).toBeInTheDocument();
  });

  it("shows an error with retry, including for rate limits", async () => {
    enrolled();
    let limited = true;
    server.use(
      http.get(progressRoute, () =>
        limited
          ? HttpResponse.json(apiErrorRateLimited, { status: 429 })
          : HttpResponse.json(progressSummary),
      ),
    );
    renderApp(path);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /wait a moment/i,
    );
    limited = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByText("Estimated known words"),
    ).toBeInTheDocument();
  });

  it("shows not-found for a language the learner has not enrolled in", async () => {
    renderApp(path);
    expect(
      await screen.findByRole("heading", { name: "Page not found" }),
    ).toBeInTheDocument();
  });
});

describe("chart helpers", () => {
  it("formats UTC dates without shifting across midnight or year ends", () => {
    expect(formatDay("2026-12-31", "long")).toBe("Thursday, Dec 31");
    expect(formatDay("2027-01-01", "long")).toBe("Friday, Jan 1");
    expect(formatDay("2026-12-15", "short")).toBe("Tue");
  });

  it("falls back to the raw value for a malformed day", () => {
    expect(formatDay("soon", "short")).toBe("soon");
  });

  it("finds the time to the next UTC midnight", () => {
    expect(msUntilNextUtcDay(new Date("2026-12-15T23:59:00.000Z"))).toBe(
      60_000,
    );
    expect(msUntilNextUtcDay(new Date("2026-12-31T12:00:00.000Z"))).toBe(
      43_200_000,
    );
  });

  it("highlights nothing when today is not in the payload", () => {
    expect(
      chartBars(progressSummary, "2026-12-16").some((bar) => bar.highlight),
    ).toBe(false);
  });

  it("highlights only today's entry", () => {
    const bars = chartBars(progressSummary, "2026-12-15");
    expect(bars.map((bar) => bar.highlight)).toEqual([
      false,
      false,
      false,
      false,
      false,
      false,
      true,
    ]);
  });

  it("uses whole-number ticks", () => {
    expect(axisTicks(0)).toEqual([0, 1]);
    expect(axisTicks(1)).toEqual([0, 1]);
    expect(axisTicks(7)).toEqual([0, 4, 7]);
    for (const tick of axisTicks(13)) expect(Number.isInteger(tick)).toBe(true);
  });
});
