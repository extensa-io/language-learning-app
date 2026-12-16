import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { APP_NAME } from "@/constants";

const root = join(import.meta.dirname, "..");

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)
      ? [path]
      : [];
  });
}

/** Strips comments, so only code and the strings a learner can read are checked. */
function withoutComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

describe("product copy", () => {
  const files = [
    ...sources(join(root, "features")),
    ...sources(join(root, "components")),
  ];

  it("takes the app name from APP_NAME, never a literal", () => {
    expect(APP_NAME).toBe("Parlot");
    const offenders = files.filter((file) =>
      withoutComments(readFileSync(file, "utf8")).includes(APP_NAME),
    );
    expect(offenders).toEqual([]);
  });

  it("carries no guilt-based wording or internal terms in what learners read", () => {
    const banned =
      /you (lost|broke|failed|forgot|missed) your streak|don't give up|you're falling behind|TODO|lorem ipsum|placeholder text/i;
    const offenders = files.filter((file) =>
      banned.test(withoutComments(readFileSync(file, "utf8"))),
    );
    expect(offenders).toEqual([]);
  });
});
