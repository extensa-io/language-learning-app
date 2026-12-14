import { z } from "zod";
import { AppError } from "@/lib/app-error";

/** The subset of `import.meta.env` the mock gate reads, as supplied. */
export const mockEnvInputSchema = z.object({
  DEV: z.boolean(),
  VITE_USE_MOCKS: z.string().optional(),
});

export type MockEnv = z.infer<typeof mockEnvInputSchema>;

/** Valid configuration: the flag is `true`, `false` or unset. */
const mockEnvSchema = mockEnvInputSchema.extend({
  VITE_USE_MOCKS: z.enum(["true", "false"]).optional(),
});

/**
 * Mocks run only in a development build with `VITE_USE_MOCKS=true`.
 * Any value other than `true`, `false` or unset is a configuration error.
 */
export function shouldStartMocks(env: MockEnv): boolean {
  const parsed = mockEnvSchema.safeParse(env);
  if (!parsed.success)
    throw new AppError('VITE_USE_MOCKS must be "true" or "false".');
  return parsed.data.DEV && parsed.data.VITE_USE_MOCKS === "true";
}
