import { z } from "zod";
import { AppError } from "@/lib/app-error";

const useMocksSchema = z.enum(["true", "false"]).optional();

export type MockEnv = {
  readonly DEV: boolean;
  readonly VITE_USE_MOCKS?: string | undefined;
};

/**
 * Mocks run only in a development build with `VITE_USE_MOCKS=true`.
 * Any value other than `true`, `false` or unset is a configuration error.
 */
export function shouldStartMocks(env: MockEnv): boolean {
  const flag = useMocksSchema.safeParse(env.VITE_USE_MOCKS);
  if (!flag.success)
    throw new AppError('VITE_USE_MOCKS must be "true" or "false".');
  return env.DEV && flag.data === "true";
}
