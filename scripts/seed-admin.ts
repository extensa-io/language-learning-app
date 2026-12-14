import { closeClients, getClient } from "../packages/db/src/index.ts";
import {
  canShowPassword,
  parseSeedEnv,
  seedAdmin,
} from "../apps/server/src/auth/seed.ts";

const env = parseSeedEnv(process.env);
if (!env.ok) {
  console.error(
    `seed:admin: missing or invalid environment variables: ${env.error.join(", ")}`,
  );
  process.exit(1);
}

// Checked before anything is written, so a refused run creates nothing.
if (!canShowPassword(process.stdout)) {
  console.error(
    "seed:admin: run this in an interactive terminal; the admin password is printed once and must not go to a pipe, file or log",
  );
  process.exit(1);
}

try {
  const result = await seedAdmin(
    getClient(env.value.MONGODB_URI).db(env.value.MONGODB_DB),
    env.value.BOOTSTRAP_ADMIN_EMAIL,
  );
  if (result.status === "exists") {
    console.log(`seed:admin: ${result.email} already exists; nothing changed`);
  } else {
    // Printed once, to the operator's terminal only; it is never stored or logged.
    console.log(`seed:admin: created admin ${result.email}`);
    console.log(`seed:admin: password (shown once): ${result.password}`);
  }
} finally {
  await closeClients();
}
