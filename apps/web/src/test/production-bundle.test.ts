// @vitest-environment node
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { healthOk } from "@parlot/contracts/fixtures";
import { build } from "vite";
import { mockPassword } from "../mocks/fixtures/auth";
import { afterAll, describe, expect, it } from "vitest";

const webRoot = fileURLToPath(new URL("../..", import.meta.url));
const outDirs: string[] = [];

async function listFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

function restoreEnv(name: string, value: string | undefined): void {
  if (value === undefined) Reflect.deleteProperty(process.env, name);
  else process.env[name] = value;
}

async function buildWithFlag(
  flag: "true" | "false",
  nodeEnv: "production" | "development" = "production",
): Promise<string> {
  const outDir = await mkdtemp(join(tmpdir(), "parlot-web-build-"));
  outDirs.push(outDir);
  // Vitest sets NODE_ENV=test, which would make Vite build in development mode.
  const previous = { ...process.env };
  process.env["NODE_ENV"] = nodeEnv;
  process.env["VITE_USE_MOCKS"] = flag;
  try {
    await build({
      root: webRoot,
      configFile: join(webRoot, "vite.config.ts"),
      mode: "production",
      logLevel: "silent",
      build: { outDir, emptyOutDir: true },
    });
  } finally {
    restoreEnv("NODE_ENV", previous["NODE_ENV"]);
    restoreEnv("VITE_USE_MOCKS", previous["VITE_USE_MOCKS"]);
  }
  return outDir;
}

afterAll(async () => {
  await Promise.all(
    outDirs.map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

describe("production bundle", () => {
  it.each(["true", "false"] as const)(
    "contains no mock worker, MSW code or fixtures with VITE_USE_MOCKS=%s",
    async (flag) => {
      const outDir = await buildWithFlag(flag);
      const files = await listFiles(outDir);
      expect(files.some((file) => file.endsWith("index.html"))).toBe(true);
      expect(files.some((file) => file.includes("mockServiceWorker"))).toBe(
        false,
      );

      const texts = await Promise.all(
        files
          .filter((file) => /\.(js|html|webmanifest)$/.test(file))
          .map((file) => readFile(file, "utf8")),
      );
      const bundle = texts.join("\n");
      expect(bundle).not.toContain("mockServiceWorker");
      expect(bundle).not.toContain("MSW");
      expect(bundle).not.toContain(healthOk.version);
      expect(bundle).not.toContain("Sign in as admin");
      expect(bundle).not.toContain(mockPassword);
    },
    120_000,
  );

  it("fails instead of shipping mocks when the build keeps the development branch", async () => {
    await expect(buildWithFlag("true", "development")).rejects.toThrow(
      /virtual:msw/,
    );
  }, 120_000);
});
