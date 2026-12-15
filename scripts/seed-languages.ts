import {
  closeClients,
  getClient,
  parseDataEnv,
  seedLanguages,
} from "../packages/db/src/index.ts";

const env = parseDataEnv(process.env);
if (!env.ok) {
  console.error(
    `seed:languages: missing or invalid environment variables: ${env.error.join(", ")}`,
  );
  process.exit(1);
}

try {
  const summary = await seedLanguages(
    getClient(env.value.MONGODB_URI).db(env.value.MONGODB_DB),
  );
  console.log(
    `seed:languages: upserted ${String(summary.upserted)} languages (es-ES enabled)`,
  );
} finally {
  await closeClients();
}
