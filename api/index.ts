import type { IncomingMessage, ServerResponse } from "node:http";
// The driver loads this native module through an optional `require` that Vercel's
// file tracing does not follow. A static import makes the traced function ship it;
// the API builds ClientEncryption at startup and fails without it.
import "mongodb-client-encryption";
import { getClient } from "@parlot/db";
import {
  buildApp,
  createAiDeps,
  createLearnDeps,
  envErrorMessage,
  parseEnv,
  toErrorReply,
} from "@parlot/server";

/** Short commit SHA of the deployment when Vercel provides it, otherwise a fixed label. */
const deploymentVersion = (sha: string | undefined): string =>
  sha && sha.length >= 7 ? sha.slice(0, 7) : "vercel";

const createApp = (): ReturnType<typeof buildApp> | null => {
  const env = parseEnv(process.env);
  // `in` narrows even under Vercel's own TypeScript pass, which does not apply
  // strictNullChecks to discriminated `ok` checks.
  if ("error" in env) {
    // Names only; values never reach the log.
    console.error(envErrorMessage(env.error));
    return null;
  }
  const db = getClient(env.value.MONGODB_URI).db(env.value.MONGODB_DB);
  return buildApp({
    db,
    version: deploymentVersion(process.env["VERCEL_GIT_COMMIT_SHA"]),
    logLevel: env.value.LOG_LEVEL,
    accounts: {
      sessionSecret: env.value.SESSION_SECRET,
      appOrigin: env.value.APP_ORIGIN,
      ai: createAiDeps(env.value, db),
      learn: createLearnDeps(env.value),
    },
    // Vercel sets X-Forwarded-For to the client address.
    trustProxy: true,
  });
};

// Built once per function instance and reused across invocations.
const app = createApp();
const ready = app?.ready();

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  if (!app || !ready) {
    // Same safe body the app sends for any unexpected failure.
    const { status, body } = toErrorReply(null);
    res.statusCode = status;
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.end(JSON.stringify(body));
    return;
  }
  await ready;
  app.server.emit("request", req, res);
}
