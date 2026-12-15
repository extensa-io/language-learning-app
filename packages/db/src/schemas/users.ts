import { ObjectId } from "mongodb";
import { z } from "zod";

export const usersCollection = "users";

export const userRoleSchema = z.enum(["admin", "learner"]);
export const userStatusValueSchema = z.enum(["active", "disabled"]);

/** A stored account. `email` is always lowercase; `tokenVersion` revokes sessions when bumped. */
export const userDocumentSchema = z.object({
  _id: z.instanceof(ObjectId),
  email: z
    .string()
    .min(3)
    .max(254)
    .refine((email) => email === email.toLowerCase(), {
      error: "email must be lowercase",
    }),
  displayName: z.string().min(1).max(80),
  passwordHash: z.string().min(1),
  role: userRoleSchema,
  status: userStatusValueSchema,
  tokenVersion: z.number().int().nonnegative(),
  sharedKeyEnabled: z.boolean(),
  createdAt: z.date(),
});

export type UserDocument = z.infer<typeof userDocumentSchema>;
