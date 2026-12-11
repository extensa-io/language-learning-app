export const CODE_RABBIT = "coderabbitai[bot]";

// Fail closed for sensitive implementation and review-policy paths.
export function requiresHumanReview(path: string): boolean {
  return (
    path === "AGENTS.md" ||
    path === ".coderabbit.yaml" ||
    path === "vercel.json" ||
    [
      ".github/",
      ".assets/phase-build/",
      "scripts/coordination/",
      "api/",
      "packages/db/",
      "packages/ai/",
      "apps/server/",
    ].some((prefix) => path.startsWith(prefix)) ||
    /(^|\/)(package\.json|pnpm-lock\.yaml)$/.test(path) ||
    /(^|\/)auth\//.test(path) ||
    /migrat|secret|encrypt|budget/i.test(path)
  );
}
