import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { installMatchMedia, viewports } from "@/test/match-media";
import { renderApp } from "@/test/render-app";

describe("app layout", () => {
  it.each([
    ["phone", viewports.phone],
    ["tablet", viewports.tablet],
  ])(
    "shows the bottom tab bar and no sidebar on a %s",
    async (_name, width) => {
      installMatchMedia({ width });
      renderApp();

      const tabs = await screen.findByRole("navigation", { name: "Tabs" });
      expect(screen.queryByRole("navigation", { name: "Main" })).toBeNull();
      expect(
        within(tabs)
          .getAllByRole("link")
          .map((l) => l.textContent),
      ).toEqual(["Home", "Learn", "Library", "Settings"]);
      expect(screen.getByRole("banner")).toHaveTextContent("Parlot");
    },
  );

  it("shows the left sidebar and no tab bar from lg", async () => {
    installMatchMedia({ width: viewports.desktop });
    renderApp();

    const sidebar = await screen.findByRole("navigation", { name: "Main" });
    expect(screen.queryByRole("navigation", { name: "Tabs" })).toBeNull();
    expect(within(sidebar).getByRole("link", { name: "Home" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("renders the Home placeholder at /", async () => {
    renderApp("/");
    expect(
      await screen.findByRole("heading", { level: 1, name: "Parlot" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveAttribute("id", "main");
  });

  it("renders the not-found page for unknown paths", async () => {
    renderApp("/does-not-exist");
    expect(
      await screen.findByRole("heading", { name: "Page not found" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to Home" })).toHaveAttribute(
      "href",
      "/",
    );
  });
});
