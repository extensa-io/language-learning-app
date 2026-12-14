import { z } from "zod";

const httpStatusSchema = z.coerce.number().int().min(400).max(599);

/** Simulated condition selected with `?mock=` on the request URL or, in the browser, the page URL. */
export type MockCondition =
  | { readonly kind: "default" }
  | { readonly kind: "network" }
  | { readonly kind: "http"; readonly status: number }
  | { readonly kind: "named"; readonly name: string };

export function readMockCondition(request: Request): MockCondition {
  const value =
    new URL(request.url).searchParams.get("mock") ??
    pageSearchParams().get("mock");
  if (value === null || value === "") return { kind: "default" };
  if (value === "network") return { kind: "network" };
  if (value.startsWith("http:")) {
    const status = httpStatusSchema.safeParse(value.slice("http:".length));
    if (status.success) return { kind: "http", status: status.data };
  }
  return { kind: "named", name: value };
}

function pageSearchParams(): URLSearchParams {
  return new URLSearchParams(
    typeof location === "undefined" ? "" : location.search,
  );
}
