import { enrollmentListSpanishB1 } from "@parlot/contracts/fixtures";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { setMockEnrollments } from "@/mocks/learn-store";
import { renderApp } from "@/test/render-app";
import {
  readActiveLanguage,
  resolveActiveLanguage,
  storeActiveLanguage,
} from "./active-language";

const spanish = enrollmentListSpanishB1.enrollments[0];
const french = { ...spanish, language: "fr-FR" };

describe("active language storage", () => {
  it("round-trips a valid code and ignores invalid values", () => {
    expect(readActiveLanguage()).toBeNull();
    storeActiveLanguage("es-ES");
    expect(readActiveLanguage()).toBe("es-ES");
    window.localStorage.setItem("parlot.activeLanguage", "klingon");
    expect(readActiveLanguage()).toBeNull();
  });

  it("falls back from a language the learner is no longer enrolled in", () => {
    expect(resolveActiveLanguage([spanish, french], "fr-FR")).toBe("fr-FR");
    expect(resolveActiveLanguage([spanish], "fr-FR")).toBe("es-ES");
    expect(resolveActiveLanguage([spanish], null)).toBe("es-ES");
    expect(resolveActiveLanguage([], "es-ES")).toBeNull();
  });
});

describe("Learn navigation and language switcher", () => {
  it("lists Learn in the navigation and opens the active language's review", async () => {
    setMockEnrollments("learner", [spanish]);
    const { router } = renderApp("/");
    await userEvent.click(
      (await screen.findAllByRole("link", { name: "Learn" }))[0] as HTMLElement,
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/learn/es-ES/review");
    });
  });

  it("sends a learner with no enrollment from /learn back to Home", async () => {
    const { router } = renderApp("/learn");
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
  });

  it("redirects /learn to the stored language, or the first one when it is stale", async () => {
    setMockEnrollments("learner", [spanish, french]);
    storeActiveLanguage("fr-FR");
    const first = renderApp("/learn");
    await waitFor(() => {
      expect(first.router.state.location.pathname).toBe("/learn/fr-FR/review");
    });
    first.unmount();
    storeActiveLanguage("it-IT");
    const second = renderApp("/learn");
    await waitFor(() => {
      expect(second.router.state.location.pathname).toBe("/learn/es-ES/review");
    });
  });

  it("shows plain text, not a dropdown, with one enrollment", async () => {
    setMockEnrollments("learner", [spanish]);
    renderApp("/learn/es-ES/progress");
    await screen.findByText("Spanish");
    expect(
      screen.queryByRole("button", { name: /^Language:/ }),
    ).not.toBeInTheDocument();
  });

  it("offers a dropdown with several enrollments and keeps the section on switch", async () => {
    setMockEnrollments("learner", [spanish, french]);
    const { router } = renderApp("/learn/es-ES/progress");
    await userEvent.click(
      await screen.findByRole("button", { name: "Language: Spanish" }),
    );
    const menu = await screen.findByRole("menu");
    expect(
      within(menu).getByRole("menuitemradio", { name: "Spanish" }),
    ).toBeChecked();
    await userEvent.click(
      within(menu).getByRole("menuitemradio", { name: "fr-FR" }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/learn/fr-FR/progress");
    });
    expect(readActiveLanguage()).toBe("fr-FR");
  });

  it("remembers a language opened by a deep link", async () => {
    setMockEnrollments("learner", [spanish, french]);
    renderApp("/learn/fr-FR/review");
    await screen.findByText("casa");
    expect(readActiveLanguage()).toBe("fr-FR");
  });

  it("shows not-found for an unknown language code", async () => {
    setMockEnrollments("learner", [spanish]);
    renderApp("/learn/klingon/review");
    expect(
      await screen.findByRole("heading", { name: "Page not found" }),
    ).toBeInTheDocument();
  });

  it("links the section tabs for the current language", async () => {
    setMockEnrollments("learner", [spanish]);
    renderApp("/learn/es-ES/review");
    const nav = await screen.findByRole("navigation", {
      name: "Learning sections",
    });
    expect(within(nav).getByRole("link", { name: "Progress" })).toHaveAttribute(
      "href",
      "/learn/es-ES/progress",
    );
    expect(within(nav).getByRole("link", { name: "Review" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});
