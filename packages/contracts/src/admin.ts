import { z } from "zod";
import {
  displayNameSchema,
  emailSchema,
  passwordMaxLength,
  roleSchema,
} from "./auth.ts";
import { objectIdSchema } from "./ids.ts";

export const adminUsersPath = "/api/admin/users";
export const adminUserRoute = "/api/admin/users/:id";
export const adminUserPath = (id: string): string =>
  `/api/admin/users/${encodeURIComponent(id)}`;

export const userStatusSchema = z.enum(["active", "disabled"]);

export type UserStatus = z.infer<typeof userStatusSchema>;

export const passwordMinLength = 12;

/** Account metadata only. Admin responses never carry learning content or secrets. */
export const userSummarySchema = z.object({
  id: objectIdSchema,
  email: emailSchema,
  displayName: displayNameSchema,
  role: roleSchema,
  status: userStatusSchema,
  sharedKeyEnabled: z.boolean(),
});

export type UserSummary = z.infer<typeof userSummarySchema>;

export const userListResponseSchema = z.object({
  users: z.array(userSummarySchema),
});

export type UserListResponse = z.infer<typeof userListResponseSchema>;

export const userCreateSchema = z.object({
  email: emailSchema,
  displayName: displayNameSchema,
  role: roleSchema,
  password: z.string().min(passwordMinLength).max(passwordMaxLength),
});

export type UserCreate = z.infer<typeof userCreateSchema>;

export const userUpdateSchema = z
  .object({
    status: userStatusSchema.optional(),
    role: roleSchema.optional(),
    sharedKeyEnabled: z.boolean().optional(),
  })
  .refine(
    (update) =>
      update.status !== undefined ||
      update.role !== undefined ||
      update.sharedKeyEnabled !== undefined,
    { error: "Provide at least one field to update." },
  );

export type UserUpdate = z.infer<typeof userUpdateSchema>;

export const userIdParamsSchema = z.object({ id: objectIdSchema });

export type UserIdParams = z.infer<typeof userIdParamsSchema>;
