import { z } from "zod";

export const healthPath = "/api/health";

export const dbStatusSchema = z.enum(["ok", "down"]);

export type DbStatus = z.infer<typeof dbStatusSchema>;

/** `status: "ok"` means the API process answered; database reachability is in `db`. */
export const healthResponseSchema = z.object({
  status: z.literal("ok"),
  version: z.string().min(1),
  db: dbStatusSchema,
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
