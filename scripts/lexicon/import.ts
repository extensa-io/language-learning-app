import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import {
  closeClients,
  getClient,
  importLexicon,
  languageCodeValueSchema,
  parseDataEnv,
  parseLexiconFile,
} from "../../packages/db/src/index.ts";

// Usage: pnpm lexicon:import [--language es-ES] [--file data/lexicon/es-ES.json]
const { values } = parseArgs({
  options: {
    language: { type: "string", default: "es-ES" },
    file: { type: "string" },
  },
});

const language = languageCodeValueSchema.safeParse(values.language);
if (!language.success) {
  console.error("lexicon:import: --language must be a code such as es-ES");
  process.exit(1);
}

const env = parseDataEnv(process.env);
if (!env.ok) {
  console.error(
    `lexicon:import: missing or invalid environment variables: ${env.error.join(", ")}`,
  );
  process.exit(1);
}

const path = values.file ?? `data/lexicon/${language.data}.json`;
let raw: unknown;
try {
  raw = JSON.parse(await readFile(path, "utf8"));
} catch {
  console.error(
    `lexicon:import: cannot read ${path}; run pnpm lexicon:build first`,
  );
  process.exit(1);
}

// The whole file is validated before anything is written.
const file = parseLexiconFile(raw, language.data);
if (!file.ok) {
  console.error(`lexicon:import: ${path}: ${file.error}; nothing was written`);
  process.exit(1);
}

try {
  const summary = await importLexicon(
    getClient(env.value.MONGODB_URI).db(env.value.MONGODB_DB),
    file.value,
  );
  console.log(
    `lexicon:import: ${language.data}: ${String(summary.entries)} entries, ${String(summary.inserted)} inserted, ${String(summary.updated)} updated`,
  );
} finally {
  await closeClients();
}
