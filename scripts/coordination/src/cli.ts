import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { CoordinationClient } from "./git.js";
import {
  configSchema,
  ledgerSchema,
  operationSchema,
  transportSchema,
} from "./schema.js";
import { failure } from "./engine.js";

export const argsSchema = z.union([
  z.tuple([z.literal("inspect"), z.string().min(1)]),
  z.tuple([z.literal("run"), z.string().min(1), z.string().min(1)]),
  z.tuple([z.literal("validate-operation"), z.string().min(1)]),
  z.tuple([z.literal("prepare-init"), z.string().min(1), z.string().min(1)]),
]);
async function json(path: string): Promise<unknown> {
  return JSON.parse(await readFile(path, "utf8"));
}
export async function main(args: string[]): Promise<number> {
  const parsed = argsSchema.safeParse(args);
  if (!parsed.success) {
    console.error(
      "Usage: coord inspect <transport.json> | run <transport.json> <operation.json> | validate-operation <operation.json> | prepare-init <config.json> <new-ledger.json>",
    );
    return 1;
  }
  try {
    const command = parsed.data;
    if (command[0] === "prepare-init") {
      const config = configSchema.parse(await json(command[1]));
      const ledger = ledgerSchema.parse({ config, entries: [], history: [] });
      await writeFile(command[2], `${JSON.stringify(ledger, null, 2)}\n`, {
        flag: "wx",
        mode: 0o600,
      });
      console.log(
        "Validated ledger prepared locally. No Git branch was created or pushed. A human must review identities, privacy, thresholds, permissions and activation, then follow README initialization.",
      );
      return 0;
    }
    if (command[0] === "validate-operation") {
      operationSchema.parse(await json(command[1]));
      console.log("Valid operation boundary");
      return 0;
    }
    const transport = transportSchema.parse(await json(command[1]));
    const client = new CoordinationClient(process.cwd(), transport);
    const result =
      command[0] === "inspect"
        ? await client.inspect()
        : await client.execute(await json(command[2]));
    console.log(JSON.stringify(result, null, 2));
    return result.ok ? 0 : 1;
  } catch {
    console.log(
      JSON.stringify(
        failure(
          "validation",
          "Invalid or unavailable input; no successful shared operation is established",
        ),
      ),
    );
    return 1;
  }
}
const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(resolve(entry)).href)
  process.exitCode = await main(process.argv.slice(2));
