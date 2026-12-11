import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { installMatchMedia, viewports } from "@/test/match-media";
import { renderApp } from "@/test/render-app";
import { THEME_STORAGE_KEY } from "./theme";

async function openMenu() {
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: "Account menu" }));
  return user;
}

async function chooseTheme(label: "System" | "Light" | "Dark") {
  const user = await openMenu();
  await user.click(await screen.findByRole("menuitemradio", { name: label }));
}

describe("theme toggle", () => {
  it("switches between light and dark and persists the choice", async () => {
    renderApp();

    await chooseTheme("Dark");
    expect(document.documentElement).toHaveClass("dark");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");

    await chooseTheme("Light");
    expect(document.documentElement).not.toHaveClass("dark");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
  });

  it("follows the OS scheme when set to system", async () => {
    installMatchMedia({ width: viewports.phone, prefersDark: true });
    window.localStorage.setItem(THEME_STORAGE_KEY, "light");
    renderApp();
    expect(document.documentElement).not.toHaveClass("dark");

    await chooseTheme("System");
    expect(document.documentElement).toHaveClass("dark");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("system");
  });

  it("restores the persisted choice on the next load", async () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
    const { unmount } = renderApp();
    await screen.findByRole("button", { name: "Account menu" });
    expect(document.documentElement).toHaveClass("dark");
    unmount();

    document.documentElement.className = "";
    renderApp();
    await openMenu();
    expect(
      await screen.findByRole("menuitemradio", { name: "Dark" }),
    ).toHaveAttribute("aria-checked", "true");
    expect(document.documentElement).toHaveClass("dark");
  });

  describe("when the browser blocks localStorage", () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("falls back to system and still switches themes", async () => {
      vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
        throw new DOMException("Access denied", "SecurityError");
      });
      installMatchMedia({ width: viewports.phone, prefersDark: true });
      renderApp();
      await screen.findByRole("button", { name: "Account menu" });
      expect(document.documentElement).toHaveClass("dark");

      await chooseTheme("Light");
      expect(document.documentElement).not.toHaveClass("dark");
    });
  });
});
