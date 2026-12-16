import { closeClients, getClient } from "@parlot/db";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { buildApp, createAiDeps, createLearnDeps } from "./app.ts";
import { envErrorMessage, parseEnv } from "./env.ts";
import { createShutdown } from "./shutdown.ts";

export const localPort = 3001;

const env = parseEnv(process.env);
if (!env.ok) {
  console.error(envErrorMessage(env.error));
  process.exit(1);
}

const serverPackage = z
  .object({ version: z.string().min(1) })
  .parse(
    JSON.parse(
      readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    ),
  );

const db = getClient(env.value.MONGODB_URI).db(env.value.MONGODB_DB);
const app = buildApp({
  db,
  version: serverPackage.version,
  logLevel: env.value.LOG_LEVEL,
  accounts: {
    sessionSecret: env.value.SESSION_SECRET,
    appOrigin: env.value.APP_ORIGIN,
    ai: createAiDeps(env.value, db),
    learn: createLearnDeps(env.value),
  },
});

const shutdown = createShutdown({
  closeServer: () => app.close(),
  closeDatabase: closeClients,
});

// Handlers stay installed so a repeated signal joins the pending shutdown instead of
// falling through to the default handler and killing cleanup midway.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    void shutdown().then((clean) => process.exit(clean ? 0 : 1));
  });
}

await app.listen({ port: localPort });
