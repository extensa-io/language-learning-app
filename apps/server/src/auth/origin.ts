import type { onRequestAsyncHookHandler } from "fastify";
import { AppError } from "../errors.ts";
import { forbiddenMessage } from "./session.ts";

const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Rejects state-changing requests whose `Origin` is not the app's own. A missing
 * `Origin` is rejected too: browsers send it on every cross-site and same-site POST.
 */
export const originCheck = (appOrigin: string): onRequestAsyncHookHandler => {
  const allowed = new URL(appOrigin).origin;
  return async (request) => {
    if (safeMethods.has(request.method)) return;
    if (request.headers.origin !== allowed)
      throw new AppError("forbidden", forbiddenMessage);
    await Promise.resolve();
  };
};
