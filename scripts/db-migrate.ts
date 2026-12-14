import { parseMigrateEnv, runMigration } from "../packages/db/src/index.ts";

const env = parseMigrateEnv(process.env);
if (!env.ok) {
  console.error(
    `db:migrate: missing or invalid environment variables: ${env.error.join(", ")}`,
  );
  process.exit(1);
}

const summary = await runMigration(env.value);
console.log(
  `db:migrate: applied ${String(summary.indexes)} indexes across ${String(summary.collections)} collections`,
);
