import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Progress } from "./progress";

function indicatorTransform(): string {
  const indicator = document.querySelector<HTMLElement>(
    '[data-slot="progress-indicator"]',
  );
  return indicator?.style.transform ?? "";
}

describe("Progress", () => {
  it("exposes the value on the default 0-100 scale", () => {
    render(<Progress value={50} aria-label="Lesson" />);
    const bar = screen.getByRole("progressbar", { name: "Lesson" });
    expect(bar).toHaveAttribute("aria-valuenow", "50");
    expect(bar).toHaveAttribute("aria-valuemax", "100");
    expect(indicatorTransform()).toBe("translateX(-50%)");
  });

  it("normalizes the indicator against a custom max", () => {
    render(<Progress value={5} max={10} aria-label="Lesson" />);
    const bar = screen.getByRole("progressbar", { name: "Lesson" });
    expect(bar).toHaveAttribute("aria-valuenow", "5");
    expect(bar).toHaveAttribute("aria-valuemax", "10");
    expect(indicatorTransform()).toBe("translateX(-50%)");
  });

  it("shows an empty bar without a value", () => {
    render(<Progress aria-label="Lesson" />);
    expect(
      screen.getByRole("progressbar", { name: "Lesson" }),
    ).not.toHaveAttribute("aria-valuenow");
    expect(indicatorTransform()).toBe("translateX(-100%)");
  });
});
