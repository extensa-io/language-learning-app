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
function ledger() {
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
          reviewer: CODE_RABBIT,
          checks: ["passed"],
          evidence: "PR exists",
        },
      },
    ],
  });
}
async function reconcile(paths: string[], automatedApproval: unknown) {
  const facts: GitFacts = {
    integrationHead: sha,
    ancestor: () => Promise.resolve(true),
    branchHead: () => Promise.resolve(sha),
    definitionVerified: () => Promise.resolve(true),
    changedPaths: () => Promise.resolve(paths),
    mergeParents: () => Promise.resolve([sha, sha]),
  };
  return apply(
    ledger(),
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
      "apps/server/src/routes.ts",
      "packages/db/src/indexes.ts",
      "packages/ai/src/gateway.ts",
      "scripts/coordination/src/cli.ts",
      "apps/web/src/auth/login.ts",
      "package.json",
      "apps/web/src/budget.ts",
    ])
      expect(requiresHumanReview(path)).toBe(true);
    for (const path of [
      "apps/web/src/button.tsx",
      "README.md",
      "tests/button.test.ts",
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
  });
  it("applies the same bot policy to external reconciliation using the merge diff", async () => {
    const external = (
      paths: string[],
      automatedApproval: unknown,
      parents: string[] | null = [sha, sha],
    ) =>
      apply(
        ledger(),
        {
          command: "reconcile-external",
          operationId: "external",
          actor: "alice",
          ticket: "P0-001",
          expectedStatus: "ready for review",
          mergeCommit: "b".repeat(40),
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
        {
          integrationHead: sha,
          ancestor: () => Promise.resolve(true),
          branchHead: () => Promise.resolve(sha),
          definitionVerified: () => Promise.resolve(true),
          changedPaths: () => Promise.resolve(paths),
          mergeParents: () => Promise.resolve(parents),
        },
        at,
      );
    expect((await external(["apps/web/src/button.tsx"], approval)).ok).toBe(
      true,
    );
    expect((await external(["apps/web/src/button.tsx"], null)).ok).toBe(false);
    expect((await external(["apps/web/package.json"], approval)).ok).toBe(
      false,
    );
    expect((await external(["apps/server/src/app.ts"], approval)).ok).toBe(
      false,
    );
    expect((await external([], approval)).ok).toBe(false);
    expect(
      (await external(["apps/web/src/button.tsx"], approval, [sha])).ok,
    ).toBe(false);
    expect(
      (await external(["apps/web/src/button.tsx"], approval, null)).ok,
    ).toBe(false);
  });
});
