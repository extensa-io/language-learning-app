import { z } from "zod";

/** Server-issued document id: a MongoDB ObjectId as 24 lowercase hex characters. */
export const objectIdSchema = z.string().regex(/^[0-9a-f]{24}$/);

export type ObjectId = z.infer<typeof objectIdSchema>;

/** UTC timestamp in ISO 8601 form, for example `2026-12-14T09:30:00.000Z`. */
export const timestampSchema = z.iso.datetime();
