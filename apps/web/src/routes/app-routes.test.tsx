import type { RouteObject } from "react-router";
import { describe, expect, it } from "vitest";
import { appRoutes } from "./app-routes";

function collectLazy(routes: RouteObject[]): RouteObject[] {
  return routes.flatMap((route) => [
    ...(route.lazy ? [route] : []),
    ...collectLazy(route.children ?? []),
  ]);
}

describe("lazy route table", () => {
  const lazyRoutes = collectLazy(appRoutes);

  it("splits every page route except the settings tabs", () => {
    expect(lazyRoutes.map((route) => route.path)).toEqual([
      "login",
      "review",
      "progress",
      "library",
      "read/:id",
      "users",
    ]);
  });

  it.each(lazyRoutes.map((route) => [route.path, route] as const))(
    "%s resolves to a component",
    async (_path, route) => {
      if (typeof route.lazy !== "function") throw new Error("not lazy");
      const loaded = await route.lazy();
      expect(typeof loaded.Component).toBe("function");
    },
  );
});
