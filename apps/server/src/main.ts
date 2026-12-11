import { closeClients, getClient } from "@parlot/db";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { buildApp } from "./app.ts";
import { envErrorMessage, parseEnv } from "./env.ts";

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

const app = buildApp({
  db: getClient(env.value.MONGODB_URI).db(env.value.MONGODB_DB),
  version: serverPackage.version,
  logLevel: env.value.LOG_LEVEL,
});

const shutdown = async (): Promise<void> => {
  await app.close();
  await closeClients();
};

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    void shutdown().then(() => process.exit(0));
  });
}

await app.listen({ port: localPort });
