import { describe, expect, it } from "vitest";
import { apply, type GitFacts } from "../src/engine.js";
import { CODE_RABBIT, requiresHumanReview } from "../src/review-policy.js";
import { ledgerSchema, reviewSchema } from "../src/schema.js";

const sha = "a".repeat(40);
const at = "2026-12-10T00:00:00.000Z";
const approval = {
  risk: "low",
  checksPassed: true,
  blockingFindingsResolved: true,
  approvalUrl: "https://github.com/example/repo/pull/1#review",
};
function ledger(handoffReviewer: string = CODE_RABBIT) {
  return ledgerSchema.parse({
    config: {
      schemaVersion: 1,
      toolVersion: "1.1.0",
      phase: 0,
      integrationBranch: "phase/0",
      developers: ["alice", "bob"],
      coordinator: "alice",
      privateRemoteConfirmedBy: "alice",
      activationApprovedBy: "alice",
    },
    history: [],
    entries: [
      {
        definition: {
          id: "P0-001",
          phase: 0,
          revision: "a".repeat(64),
          sourcePath: "tickets/P0-001.md",
          specPath: "phase.md",
          kind: "implementation",
          priority: 1,
          dependsOn: [],
          contractBaseline: null,
          resources: [{ kind: "directory", path: "apps/web" }],
          approvedBy: "alice",
          approvalEvidence: "Approved",
          scope: "UI",
          exclusions: "Other",
          acceptance: ["check"],
        },
        status: "ready for review",
        blocker: null,
        merge: null,
        claim: {
          owner: "alice",
          session: "session",
          claimId: "claim",
          branch: "phase/0-p0-001-ui",
          base: sha,
          head: sha,
          claimedAt: at,
          resources: [{ kind: "directory", path: "apps/web" }],
        },
        handoff: {
          head: sha,
          base: sha,
          pr: "https://github.com/example/repo/pull/1",
          reviewer: handoffReviewer,
          checks: ["passed"],
          evidence: "PR exists",
        },
      },
    ],
  });
}
async function reconcile(
  paths: string[],
  automatedApproval: unknown,
  handoffReviewer: string = CODE_RABBIT,
) {
  const facts: GitFacts = {
    integrationHead: sha,
    ancestor: () => Promise.resolve(true),
    branchHead: () => Promise.resolve(sha),
    definitionVerified: () => Promise.resolve(true),
    changedPaths: () => Promise.resolve(paths),
    mergeParents: () => Promise.resolve([sha, sha]),
  };
  return apply(
    ledger(handoffReviewer),
    {
      command: "reconcile",
      operationId: "merge",
      actor: "alice",
      ticket: "P0-001",
      session: "session",
      claimId: "claim",
      expectedStatus: "ready for review",
      mergeCommit: sha,
      review: {
        reviewer: CODE_RABBIT,
        author: "alice",
        head: sha,
        pr: "https://github.com/example/repo/pull/1",
        reviewedAt: at,
        evidence: "Actual bot review",
        ...(automatedApproval ? { automatedApproval } : {}),
      },
    },
    facts,
    at,
  );
}
describe("automated review policy", () => {
  it("blocks sensitive paths and permits ordinary UI/docs/tests", () => {
    for (const path of [
      "AGENTS.md",
      ".coderabbit.yaml",
      ".github/workflows/check.yml",
      "vercel.json",
      "api/index.ts",
      "scripts/coordination/src/cli.ts",
      ".assets/phase-build/SKILL.md",
      "apps/server/src/auth/session.ts",
      "apps/server/src/auth/session.test.ts",
      "apps/server/src/admin/routes.ts",
      "apps/server/src/admin/admin.test.ts",
      "apps/server/src/env.ts",
      "apps/server/src/env.test.ts",
      "apps/server/src/me/api-keys.ts",
      "apps/server/src/me/api-keys.test.ts",
      "apps/server/src/lib/safe-fetch.ts",
      "packages/ai/src/resolve.ts",
      "packages/ai/src/providers.ts",
      "packages/db/src/indexes.ts",
      "packages/db/src/indexes.test.ts",
      "packages/db/src/migrate.ts",
      "packages/db/src/encryption.ts",
      "packages/db/src/repositories/apiKeys.ts",
      "packages/db/src/schemas/apiKeys.ts",
      "apps/web/src/auth/login.ts",
      "apps/server/src/auth.ts",
      "package.json",
      "packages/engine/package.json",
      "pnpm-lock.yaml",
      "apps/web/src/budget.ts",
    ])
      expect(requiresHumanReview(path)).toBe(true);
    for (const path of [
      "apps/web/src/button.tsx",
      "README.md",
      "tests/button.test.ts",
      "apps/server/src/app.ts",
      "apps/server/src/author-names.ts",
      "apps/server/src/learn/routes.ts",
      "apps/server/src/learn/reviews/routes.ts",
      "apps/server/src/learn/reviews/routes.test.ts",
      "apps/server/src/lib/lemmatizer.ts",
      "apps/server/src/me/ai.ts",
      "packages/ai/src/gateway.ts",
      "packages/ai/src/prompts/gloss.ts",
      "packages/db/src/repositories/learnerItems.ts",
      "packages/db/src/repositories/articles.test.ts",
      "packages/db/src/schemas/reviews.ts",
      "packages/engine/src/fsrs.ts",
      "services/lemmatizer/src/lemmatizer/app.py",
    ])
      expect(requiresHumanReview(path)).toBe(false);
  });
  it("requires approval evidence within the risk limit with successful checks and resolved findings", () => {
    const review = {
      reviewer: CODE_RABBIT,
      author: "alice",
      head: sha,
      pr: "https://github.com/example/repo/pull/1",
      reviewedAt: at,
      evidence: "review",
      automatedApproval: approval,
    };
    expect(reviewSchema.safeParse(review).success).toBe(true);
    for (const change of [
      { risk: "critical" },
      { checksPassed: false },
      { blockingFindingsResolved: false },
      { approvalUrl: "not-url" },
    ])
      expect(
        reviewSchema.safeParse({
          ...review,
          automatedApproval: { ...approval, ...change },
        }).success,
      ).toBe(false);
  });
  it("accepts bot reconciliation within the risk limit and rejects missing, sensitive or unassessed evidence", async () => {
    expect((await reconcile(["apps/web/src/button.tsx"], approval)).ok).toBe(
      true,
    );
    expect((await reconcile(["apps/web/src/button.tsx"], null)).ok).toBe(false);
    expect((await reconcile(["apps/server/src/auth.ts"], approval)).ok).toBe(
      false,
    );
    expect((await reconcile([], approval)).ok).toBe(false);
    expect(
      (await reconcile(["apps/web/src/button.tsx"], approval, "bob")).ok,
    ).toBe(false);
  });
  it("accepts only human review for external reconciliation and the handed-off head", async () => {
    const other = "c".repeat(40);
    const external = (
      review: Record<string, unknown>,
      parents: string[] | null = [sha, sha],
      expectedClaimId: string | null = "claim",
    ) =>
      apply(
        ledger(),
        {
          command: "reconcile-external",
          operationId: "external",
          actor: "alice",
          ticket: "P0-001",
          expectedStatus: "ready for review",
          expectedClaimId,
          mergeCommit: "b".repeat(40),
          review: {
            reviewer: "bob",
            author: "alice",
            head: sha,
            pr: "https://github.com/example/repo/pull/1",
            reviewedAt: at,
            evidence: "Actual review",
            ...review,
          },
        },
        {
          integrationHead: sha,
          ancestor: () => Promise.resolve(true),
          branchHead: () => Promise.resolve(sha),
          definitionVerified: () => Promise.resolve(true),
          changedPaths: () => Promise.resolve(["apps/web/src/button.tsx"]),
          mergeParents: () => Promise.resolve(parents),
        },
        at,
      );
    expect((await external({})).ok).toBe(true);
    expect(
      (await external({ reviewer: CODE_RABBIT, automatedApproval: approval }))
        .ok,
    ).toBe(false);
    expect((await external({ automatedApproval: approval })).ok).toBe(false);
    expect((await external({ head: other }, [sha, other])).ok).toBe(false);
    expect((await external({}, [sha, sha], "other-claim")).ok).toBe(false);
    expect((await external({}, [sha, sha], null)).ok).toBe(false);
    expect((await external({}, [sha])).ok).toBe(false);
    expect((await external({}, null)).ok).toBe(false);
  });
});
