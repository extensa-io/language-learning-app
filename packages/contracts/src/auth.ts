import { z } from "zod";
import { objectIdSchema } from "./ids.ts";

export const loginPath = "/api/auth/login";
export const logoutPath = "/api/auth/logout";
export const mePath = "/api/me";

/** Name of the httpOnly cookie that carries the signed session token. */
export const sessionCookieName = "parlot_session";

/** Emails are trimmed and lowercased before validation, so lookups are case-insensitive. */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email());

export const roleSchema = z.enum(["admin", "learner"]);

export type Role = z.infer<typeof roleSchema>;

export const displayNameSchema = z.string().trim().min(1).max(80);

/** Upper bound keeps password hashing cost bounded for any request. */
export const passwordMaxLength = 256;

export const loginRequestSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(passwordMaxLength),
});

export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const sessionUserSchema = z.object({
  id: objectIdSchema,
  email: emailSchema,
  displayName: displayNameSchema,
  role: roleSchema,
});

export type SessionUser = z.infer<typeof sessionUserSchema>;

/**
 * Where the user's AI calls would go right now: their own key, the shared key
 * the admin enabled for them, or nowhere.
 */
export const aiSourceSchema = z.enum(["byok", "shared", "none"]);

export type AiSource = z.infer<typeof aiSourceSchema>;

export const meResponseSchema = z.object({
  user: sessionUserSchema,
  ai: z.object({ source: aiSourceSchema }),
});

export type MeResponse = z.infer<typeof meResponseSchema>;

export const meUpdateSchema = z.object({
  displayName: displayNameSchema,
});

export type MeUpdate = z.infer<typeof meUpdateSchema>;
