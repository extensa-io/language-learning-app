import { z } from "zod";

export const mockConditionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("default") }).readonly(),
  z.object({ kind: z.literal("network") }).readonly(),
  z
    .object({
      kind: z.literal("http"),
      status: z.number().int().min(400).max(599),
    })
    .readonly(),
  z.object({ kind: z.literal("named"), name: z.string().min(1) }).readonly(),
]);

/** Simulated condition selected with `?mock=` on the request URL or, in the browser, the page URL. */
export type MockCondition = z.infer<typeof mockConditionSchema>;

/**
 * The `?mock=` selector. Missing or empty selects the default; `network` and
 * `http:<400-599>` are special; any other value, including an out-of-range
 * `http:` status, falls back to a handler-specific named condition.
 */
export const mockSelectorSchema = z.union([
  z
    .union([z.null(), z.literal("")])
    .transform((): MockCondition => ({ kind: "default" })),
  z.literal("network").transform((): MockCondition => ({ kind: "network" })),
  z
    .string()
    .regex(/^http:\d+$/)
    .transform((value) => Number(value.slice("http:".length)))
    .pipe(z.number().int().min(400).max(599))
    .transform((status): MockCondition => ({ kind: "http", status })),
  z.string().transform((name): MockCondition => ({ kind: "named", name })),
]);

export function readMockCondition(request: Request): MockCondition {
  return mockSelectorSchema.parse(
    new URL(request.url).searchParams.get("mock") ??
      pageSearchParams().get("mock"),
  );
}

function pageSearchParams(): URLSearchParams {
  return new URLSearchParams(
    typeof location === "undefined" ? "" : location.search,
  );
}
