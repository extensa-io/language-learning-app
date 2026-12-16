import { describe, expect, it } from "vitest";
import { navigation, visibleNavItems } from "./navigation";

describe("navigation config", () => {
  it("shows only the available screens", () => {
    expect(visibleNavItems(navigation, null).map((i) => i.id)).toEqual([
      "home",
      "learn",
      "library",
      "settings",
    ]);
    expect(visibleNavItems(navigation, "admin").map((i) => i.id)).toEqual([
      "home",
      "learn",
      "library",
      "settings",
      "admin",
    ]);
  });

  it("hides admin-only items from non-admins", () => {
    const items = navigation.map((item) => ({ ...item, available: true }));
    expect(visibleNavItems(items, "learner").map((i) => i.id)).not.toContain(
      "admin",
    );
    expect(visibleNavItems(items, null).map((i) => i.id)).not.toContain(
      "admin",
    );
    expect(visibleNavItems(items, "admin").map((i) => i.id)).toContain("admin");
  });
});
