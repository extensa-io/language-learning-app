export const CODE_RABBIT = "coderabbitai[bot]";

// Paths whose changes need human non-author review regardless of CodeRabbit's
// risk assessment. Everything else may be approved automatically up to the
// configured merge-risk limit. Keep this list in sync with the
// `auto_approvals.overrides` paths in `.coderabbit.yaml`.

// Review policy, coordination tooling, CI and deployment.
const policyFiles = new Set(["AGENTS.md", ".coderabbit.yaml", "vercel.json"]);
const policyPrefixes = [
  ".github/",
  ".assets/phase-build/",
  "scripts/coordination/",
  "api/",
];

// Files that hold secrets, key handling, spending controls and authorization
// outside an `auth/` directory.
const sensitiveFiles = new Set([
  "apps/server/src/env.ts",
  "apps/server/src/me/api-keys.ts",
  "apps/server/src/lib/safe-fetch.ts",
  "packages/ai/src/resolve.ts",
  "packages/ai/src/providers.ts",
  "packages/db/src/indexes.ts",
  "packages/db/src/repositories/apiKeys.ts",
  "packages/db/src/schemas/apiKeys.ts",
]);
const sensitivePrefixes = ["apps/server/src/admin/"];

// Test files beside a sensitive file are part of it (`x.ts` covers `x.test.ts`).
const withoutTestSuffix = (path: string): string =>
  path.replace(/\.test(\.[cm]?[jt]sx?)$/, "$1");

// Fail closed for sensitive implementation and review-policy paths.
export function requiresHumanReview(path: string): boolean {
  const source = withoutTestSuffix(path);
  return (
    policyFiles.has(path) ||
    policyPrefixes.some((prefix) => path.startsWith(prefix)) ||
    sensitiveFiles.has(source) ||
    sensitivePrefixes.some((prefix) => path.startsWith(prefix)) ||
    /(^|\/)(package\.json|pnpm-lock\.yaml)$/.test(path) ||
    /(^|\/)auth(\/|\.)/.test(path) ||
    /migrat|secret|encrypt|budget/i.test(path)
  );
}
